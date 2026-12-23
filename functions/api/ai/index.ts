import { json, errorJson, isSameOrigin, getClientIp } from "../../_lib/http";
import { checkRateLimit } from "../../_lib/ratelimit";
import type { Env } from "../../_lib/types";
import { loadConfig, route } from "../../_lib/ai_router";
import { AiKind, KINDS, buildTask, finalizeData, normalizeCtx, offlineFor, parseModelOutput, validateOutput, looksLikeInjection } from "../../_lib/ai_tasks";
import { deflectLine } from "../../_lib/ai_fallback";

const MAX_BODY = 4096;

async function clientKey(request: Request): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("kaldreth-ai|" + getClientIp(request)));
  return [...new Uint8Array(buf)].slice(0, 8).map((b) => b.toString(16).padStart(2, "0")).join("");
}

function offlineReply(kind: AiKind, ctx: ReturnType<typeof normalizeCtx>, extra: Record<string, unknown> = {}) {
  return json({ ok: true, source: "offline", provider: null, data: offlineFor(kind, ctx), ...extra });
}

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
    if (looksLikeInjection(ctx.question)) return json({ ok: true, source: "offline", provider: null, guarded: true, data: deflectLine(ctx) });
  }

  const task = buildTask(kind, ctx);

  // 1) D1 cache: 0 tokens, one indexed read.
  if (task.cacheKey) {
    try {
      const nowIso = new Date().toISOString();
      const hit = await env.DB.prepare("SELECT payload_json, provider_id FROM ai_cache WHERE cache_key = ?1 AND expires_at > ?2")
        .bind(task.cacheKey, nowIso).first<{ payload_json: string; provider_id: string | null }>();
      if (hit) {
        const data = JSON.parse(hit.payload_json) as Record<string, unknown>;
        return json({ ok: true, source: "cache", provider: hit.provider_id, data: finalizeData(kind, data, ctx) });
      }
    } catch { /* cache is best-effort */ }
  }

  // 2) Gentle per-client throttle on anything that would burn free quota.
  try {
    const ck = await clientKey(request);
    const live = await checkRateLimit(env.DB, "ai:live:" + ck, cfg.live_limit_per_window, cfg.window_sec);
    const ask = isAsk ? await checkRateLimit(env.DB, "ai:ask:" + ck, cfg.ask_limit_per_window, cfg.window_sec) : { allowed: true };
    if (!live.allowed || !ask.allowed) return offlineReply(kind, ctx, { throttled: true });
  } catch { /* throttle failure must not block gameplay */ }

  // 3) Live providers in configured order with circuit breakers.
  try {
    const { result, value } = await route<Record<string, unknown>>(
      env, task.messages, task.maxTokens,
      (text) => validateOutput(kind, parseModelOutput(text), ctx), cfg,
    );
    if (result.ok && value) {
      if (task.cacheKey) {
        const expires = new Date(Date.now() + cfg.cache_ttl_sec * 1000).toISOString();
        const now = new Date().toISOString();
        waitUntil(
          env.DB.prepare("INSERT OR REPLACE INTO ai_cache (cache_key, kind, payload_json, provider_id, created_at, expires_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)")
            .bind(task.cacheKey, kind, JSON.stringify(value), result.providerId || null, now, expires).run()
            .then(() => (Math.random() < 0.05 ? env.DB.prepare("DELETE FROM ai_cache WHERE expires_at < ?1").bind(now).run() : null))
            .catch(() => null),
        );
      }
      return json({ ok: true, source: "live", provider: result.providerId, data: finalizeData(kind, value, ctx) });
    }
  } catch { /* fall through to the offline deck */ }
  return offlineReply(kind, ctx);
};

// Any other method: tell the caller plainly (the client treats non-OK as "use the offline deck").
export const onRequest: PagesFunction<Env> = async () => errorJson("Use POST", 405, { Allow: "POST" });
