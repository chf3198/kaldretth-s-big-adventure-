import { json, errorJson } from "../../_lib/http";
import type { Env } from "../../_lib/types";
import { providerStatus } from "../../_lib/ai_router";

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  try {
    const providers = await providerStatus(env);
    const nowIso = new Date().toISOString();
    const c = await env.DB.prepare("SELECT COUNT(*) AS n FROM ai_cache WHERE expires_at > ?1").bind(nowIso).first<{ n: number }>();
    const ready = providers.filter((p) => p.circuit === "closed").length;
    // Vendor lifecycle early-warning: bad key / no credits / retired model (404, 400) shows up here before players notice.
    const needsAttention = providers
      .filter((p) => p.enabled && p.keyConfigured && p.consecutiveFailures >= 1 && /^http_(400|401|402|403|404)$|^invalid_output$|^empty$/.test(p.lastError || ""))
      .map((p) => ({ id: p.id, reason: p.lastError }));
    return json({
      ok: true,
      now: nowIso,
      liveProvidersReady: ready,
      needsAttention,
      offlineFallback: true,
      cache: { entries: c?.n || 0 },
      providers,
    });
  } catch (e) {
    console.error("ai status failed:", String((e as Error)?.message || e).slice(0, 200));
    // Migration not applied or D1 down: the game still works on the offline deck.
    return json({ ok: false, offlineFallback: true, providers: [], cache: { entries: 0 } }, 503);
  }
};
