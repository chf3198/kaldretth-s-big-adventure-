import { json } from "../../_lib/http";
import type { Env } from "../../_lib/types";
import { providerStatus, loadConfig, utcDay } from "../../_lib/ai_router";

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  try {
    const [{ providers, groups }, cfg] = await Promise.all([providerStatus(env), loadConfig(env.DB)]);
    const nowIso = new Date().toISOString();
    const day = utcDay();
    const c = await env.DB.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(hit_count), 0) AS hits FROM ai_cache WHERE expires_at > ?1").bind(nowIso).first<{ n: number; hits: number }>().catch(() => null);
    const s = await env.DB.prepare("SELECT requests, cache_hits, pool_hits, live_ok, offline, provider_calls FROM ai_daily_stats WHERE day = ?1").bind(day)
      .first<{ requests: number; cache_hits: number; pool_hits: number; live_ok: number; offline: number; provider_calls: number }>().catch(() => null);
    const ready = providers.filter((p) => p.circuit === "closed").length;
    // Vendor lifecycle early-warning: bad key / no credits / retired model (404, 400) shows up here before players notice.
    const needsAttention = providers
      .filter((p) => p.enabled && p.keyConfigured && p.consecutiveFailures >= 1 && /^http_(400|401|402|403|404)/.test(p.lastError || "") || (p.enabled && p.keyConfigured && /^invalid_output$|^empty$/.test(p.lastError || "")))
      .map((p) => ({ id: p.id, reason: p.lastError }));
    const chain = providers.filter((p) => p.enabled).map((p, i) => ({ step: i + 1, id: p.id, tier: p.tier, model: p.model, circuit: p.circuit }));
    chain.push({ step: chain.length + 1, id: "offline-deck", tier: "offline", model: "bundled Planescape deck", circuit: "always" });
    const reqs = s?.requests || 0;
    const served = (s?.cache_hits || 0) + (s?.pool_hits || 0);
    return json({
      ok: true,
      now: nowIso,
      day,
      strategy: "free-first -> cheapest-paid safety net -> offline deck",
      paidFallbackEnabled: !!cfg.paid_fallback_enabled,
      chain,
      liveProvidersReady: ready,
      needsAttention,
      offlineFallback: true,
      quotaGroups: groups,
      cooldowns: providers.filter((p) => p.cooldownUntil).map((p) => ({ id: p.id, until: p.cooldownUntil, lastError: p.lastError })),
      today: s ? {
        requests: reqs, cacheHits: s.cache_hits, poolHits: s.pool_hits, liveOk: s.live_ok, offline: s.offline, providerCalls: s.provider_calls,
        cacheHitRate: reqs ? Math.round((served / reqs) * 1000) / 1000 : null,
        savedProviderCalls: served,
      } : { requests: 0 },
      cache: { entries: c?.n || 0, totalHits: c?.hits || 0 },
      providers,
    });
  } catch (e) {
    console.error("ai status failed:", String((e as Error)?.message || e).slice(0, 200));
    // Migration not applied or D1 down: the game still works on the offline deck.
    return json({ ok: false, offlineFallback: true, providers: [], cache: { entries: 0 } }, 503);
  }
};
