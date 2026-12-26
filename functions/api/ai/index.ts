import { json, errorJson, isSameOrigin, getClientIp } from "../../_lib/http";
import { checkRateLimit } from "../../_lib/ratelimit";
import type { Env } from "../../_lib/types";
import { loadConfig, route, bumpStats } from "../../_lib/ai_router";
import { AiKind, KINDS, buildTask, finalizeData, normalizeCtx, normalizeCacheKey, offlineFor, parseModelOutput, validateOutput, looksLikeInjection } from "../../_lib/ai_tasks";
import { deflectLine } from "../../_lib/ai_fallback";

const MAX_BODY = 4096;

async function clientKey(request: Request): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("kaldreth-ai|" + getClientIp(request)));
  return [...new Uint8Array(buf)].slice(0, 8).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function offlineReply(kind: AiKind, ctx: ReturnType<typeof normalizeCtx>, extra: Record<string, unknown> = {}) {
  return json({ ok: true, source: "offline", provider: null, cached: false, data: offlineFor(kind, ctx), ...extra });
}

interface CacheRow { cache_key: string; payload_json: string; provider_id: string | null }

export const onRequestPost: PagesFunction<Env> = async ({ request, env, waitUntil }) => {
  if (!isSameOrigin(request)) return errorJson("Cross-origin request blocked", 403);
  const len = Number(request.headers.get("Content-Length") || "0");
  if (len > MAX_BODY) return errorJson("Request too large", 413);
  let body: Record<string, unknown>;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY) return errorJson("Request too large", 413);
    body = JSON.parse(text) as Record<string, unknown>;
  } catch {
    return errorJson("Invalid JSON", 400);
  }
  const kind = body.kind as AiKind;
  if (!KINDS.includes(kind)) return errorJson("Unknown kind", 400);

  const cfg = await loadConfig(env.DB);
  const ctx = normalizeCtx(body.ctx, { maxInputChars: cfg.max_input_chars });

  // Emergency / test switch and player-input guards: always answer, never error.
  if (body.simulateOffline === true) return offlineReply(kind, ctx, { simulated: true });
  const isAsk = kind === "tavern_chat" && ctx.mode === "ask";
  if (isAsk) {
    if (ctx.question.length < 2) return offlineReply(kind, ctx);
    if (looksLikeInjection(ctx.question)) return json({ ok: true, source: "offline", provider: null, cached: false, guarded: true, data: deflectLine(ctx) });
  }

  const task = buildTask(kind, ctx, cfg);
  const cacheKey = normalizeCacheKey(task.cacheKey);
  const poolKey = normalizeCacheKey(task.poolKey);

  // 1) D1 cache: 0 tokens, one indexed read. Hit counter feeds the hit-rate in /api/ai/status.
  if (cacheKey) {
    try {
      const nowIso = new Date().toISOString();
      const hit = await env.DB.prepare("SELECT cache_key, payload_json, provider_id FROM ai_cache WHERE cache_key = ?1 AND expires_at > ?2")
        .bind(cacheKey, nowIso).first<CacheRow>();
      if (hit) {
        const data = JSON.parse(hit.payload_json) as Record<string, unknown>;
        waitUntil(Promise.all([
          env.DB.prepare("UPDATE ai_cache SET hit_count = hit_count + 1, last_hit_at = ?2 WHERE cache_key = ?1").bind(cacheKey, nowIso).run(),
          bumpStats(env.DB, { requests: 1, cache_hits: 1 }),
        ]).catch(() => null));
        return json({ ok: true, source: "cache", provider: hit.provider_id, cached: true, data: finalizeData(kind, data, ctx) });
      }
    } catch { /* cache is best-effort */ }
  }

  // 2) Gentle per-client throttle on anything that would burn free quota.
  try {
    const ck = await clientKey(request);
    const live = await checkRateLimit(env.DB, "ai:live:" + ck, cfg.live_limit_per_window, cfg.window_sec);
    const ask = isAsk ? await checkRateLimit(env.DB, "ai:ask:" + ck, cfg.ask_limit_per_window, cfg.window_sec) : { allowed: true };
    if (!live.allowed || !ask.allowed) {
      const pooled = await poolFallback(env.DB, kind, poolKey, cfg);
      if (pooled) {
        waitUntil(bumpStats(env.DB, { requests: 1, pool_hits: 1 }));
        return json({ ok: true, source: "cache_pool", provider: pooled.provider_id, cached: true, throttled: true, data: finalizeData(kind, pooled.data, ctx) });
      }
      waitUntil(bumpStats(env.DB, { requests: 1, offline: 1 }));
      return offlineReply(kind, ctx, { throttled: true });
    }
  } catch { /* throttle failure must not block gameplay */ }

  // 3) Live providers in configured order (free first, paid safety net last) with circuit breakers and daily caps.
  let attempts: Array<{ id: string; result: string }> = [];
  try {
    const { result, value } = await route<Record<string, unknown>>(
      env, task.messages, task.maxTokens,
      (text) => validateOutput(kind, parseModelOutput(text), ctx), cfg,
    );
    attempts = result.attempts;
    if (result.ok && value) {
      if (cacheKey) {
        const ttl = cfg["cache_ttl_" + kind] || cfg.cache_ttl_sec;
        const expires = new Date(Date.now() + ttl * 1000).toISOString();
        const now = new Date().toISOString();
        waitUntil(
          env.DB.prepare("INSERT OR REPLACE INTO ai_cache (cache_key, kind, payload_json, provider_id, created_at, expires_at, hit_count, pool_key) VALUES (?1, ?2, ?3, ?4, ?5, ?6, 0, ?7)")
            .bind(cacheKey, kind, JSON.stringify(value), result.providerId || null, now, expires, poolKey).run()
            .then(() => (Math.random() < 0.05 ? env.DB.prepare("DELETE FROM ai_cache WHERE expires_at < ?1").bind(now).run() : null))
            .catch(() => null),
        );
      }
      waitUntil(bumpStats(env.DB, { requests: 1, live_ok: 1 }));
      return json({ ok: true, source: "live", provider: result.providerId, tier: result.tier || "free", cached: false, data: finalizeData(kind, value, ctx) });
    }
  } catch { /* fall through to pool / offline deck */ }

  // 4) Providers exhausted, cooling down or capped: serve a cached sibling from the same pool before the offline deck.
  const pooled = await poolFallback(env.DB, kind, poolKey, cfg);
  if (pooled) {
    waitUntil(bumpStats(env.DB, { requests: 1, pool_hits: 1 }));
    return json({ ok: true, source: "cache_pool", provider: pooled.provider_id, cached: true, data: finalizeData(kind, pooled.data, ctx) });
  }
  waitUntil(bumpStats(env.DB, { requests: 1, offline: 1 }));
  return offlineReply(kind, ctx, attempts.length ? { attempts: attempts.map((a) => a.id + ":" + a.result) } : {});
};

async function poolFallback(db: D1Database, kind: AiKind, poolKey: string | null, cfg: Record<string, number>): Promise<{ data: Record<string, unknown>; provider_id: string | null } | null> {
  if (!poolKey || !cfg.pool_fallback_enabled) return null;
  try {
    const nowIso = new Date().toISOString();
    const row = await db.prepare("SELECT cache_key, payload_json, provider_id FROM ai_cache WHERE pool_key = ?1 AND kind = ?2 AND expires_at > ?3 ORDER BY hit_count DESC, created_at DESC LIMIT 1")
      .bind(poolKey, kind, nowIso).first<CacheRow>();
    if (!row) return null;
    return { data: JSON.parse(row.payload_json) as Record<string, unknown>, provider_id: row.provider_id };
  } catch { return null; }
}

// Any other method: tell the caller plainly (the client treats non-OK as "use the offline deck").
export const onRequest: PagesFunction<Env> = async () => errorJson("Use POST", 405, { Allow: "POST" });
