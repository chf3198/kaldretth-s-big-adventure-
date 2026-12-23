// Config-driven AI provider failover with a D1-backed circuit breaker.
// Provider list, models, endpoints, timeouts and cooldowns all live in D1 (ai_providers / ai_config);
// swap or retire a model with an UPDATE, no redeploy.
import type { Env } from "./types";

export interface ProviderRow {
  id: string; priority: number; enabled: number; kind: string; endpoint: string; model: string;
  secret_env: string; timeout_ms: number; cooldown_sec: number; max_tokens: number; params_json: string | null;
}
interface StateRow {
  provider_id: string; consecutive_failures: number; cooldown_until: string | null; last_error: string | null;
  last_ok_at: string | null; total_ok: number; total_fail: number;
}
export interface ChatMessage { role: "system" | "user"; content: string }
export interface RouteResult {
  ok: boolean;
  providerId?: string;
  text?: string;
  attempts: Array<{ id: string; result: string }>;
}
/** Callback lets the caller reject unusable output so the router can move to the next provider. */
export type Accept<T> = (text: string) => T | null;

const DEFAULTS: Record<string, string> = {
  deadline_ms: "9000", cache_ttl_sec: "2592000", auth_cooldown_sec: "3600", invalid_trip_after: "3",
  window_sec: "600", live_limit_per_window: "40", ask_limit_per_window: "12", max_input_chars: "160",
};

export async function loadConfig(db: D1Database): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(DEFAULTS)) out[k] = Number(v);
  try {
    const rows = await db.prepare("SELECT key, value FROM ai_config").all<{ key: string; value: string }>();
    for (const r of rows.results || []) {
      const n = Number(r.value);
      if (Number.isFinite(n) && r.key in DEFAULTS) out[r.key] = n;
    }
  } catch { /* migration not applied yet: defaults */ }
  return out;
}

export async function loadProviders(db: D1Database): Promise<ProviderRow[]> {
  const rows = await db
    .prepare("SELECT id, priority, enabled, kind, endpoint, model, secret_env, timeout_ms, cooldown_sec, max_tokens, params_json FROM ai_providers WHERE enabled = 1 ORDER BY priority ASC")
    .all<ProviderRow>();
  return rows.results || [];
}

export function secretFor(env: Env, p: ProviderRow): unknown {
  return (env as unknown as Record<string, unknown>)[p.secret_env];
}
export function keyConfigured(env: Env, p: ProviderRow): boolean {
  const s = secretFor(env, p);
  if (p.kind === "workers_ai") return !!s && typeof (s as { run?: unknown }).run === "function";
  return typeof s === "string" && s.length > 8;
}

async function loadState(db: D1Database): Promise<Map<string, StateRow>> {
  const rows = await db.prepare("SELECT provider_id, consecutive_failures, cooldown_until, last_error, last_ok_at, total_ok, total_fail FROM ai_provider_state").all<StateRow>();
  const m = new Map<string, StateRow>();
  for (const r of rows.results || []) m.set(r.provider_id, r);
  return m;
}

async function markOk(db: D1Database, id: string): Promise<void> {
  const now = new Date().toISOString();
  await db
    .prepare("INSERT INTO ai_provider_state (provider_id, consecutive_failures, cooldown_until, last_error, last_ok_at, total_ok, total_fail) VALUES (?1, 0, NULL, NULL, ?2, 1, 0) ON CONFLICT(provider_id) DO UPDATE SET consecutive_failures = 0, cooldown_until = NULL, last_ok_at = ?2, total_ok = total_ok + 1")
    .bind(id, now)
    .run();
}

/** Record a failure; trip the breaker for cooldownSec when cooldownSec > 0. */
async function markFail(db: D1Database, id: string, err: string, cooldownSec: number): Promise<void> {
  const until = cooldownSec > 0 ? new Date(Date.now() + cooldownSec * 1000).toISOString() : null;
  await db
    .prepare("INSERT INTO ai_provider_state (provider_id, consecutive_failures, cooldown_until, last_error, total_ok, total_fail) VALUES (?1, 1, ?2, ?3, 0, 1) ON CONFLICT(provider_id) DO UPDATE SET consecutive_failures = consecutive_failures + 1, cooldown_until = COALESCE(?2, cooldown_until), last_error = ?3, total_fail = total_fail + 1")
    .bind(id, until, err.slice(0, 60))
    .run();
}

class ProviderError extends Error {
  constructor(public cls: string, public cooldownKind: "none" | "normal" | "auth" | "invalid") { super(cls); }
}

function timeoutAfter<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new ProviderError("timeout", "normal")), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}

function extractText(j: unknown): string {
  const o = j as Record<string, unknown> | null;
  if (!o || typeof o !== "object") return "";
  const resp = o.response;
  if (typeof resp === "string") return resp;
  if (resp && typeof resp === "object") return JSON.stringify(resp);
  const r = (o.result as Record<string, unknown> | undefined) || undefined;
  if (r) { const t = extractText(r); if (t) return t; }
  const ch = (o.choices as Array<{ message?: { content?: unknown } }> | undefined)?.[0]?.message?.content;
  if (typeof ch === "string") return ch;
  if (Array.isArray(ch)) return ch.map((x) => (x && typeof x === "object" && typeof (x as { text?: unknown }).text === "string" ? (x as { text: string }).text : "")).join("");
  return "";
}

function classifyHttp(status: number): ProviderError {
  if (status === 401 || status === 402 || status === 403) return new ProviderError("http_" + status, "auth");
  if (status === 429) return new ProviderError("http_429", "normal");
  if (status >= 500) return new ProviderError("http_5xx", "normal");
  if (status === 408) return new ProviderError("http_408", "normal");
  return new ProviderError("http_" + status, "invalid"); // 400/404 etc: bad model/config: soft failure
}

async function callProvider(env: Env, p: ProviderRow, messages: ChatMessage[], maxTokens: number, timeoutMs: number): Promise<string> {
  const extra: Record<string, unknown> = p.params_json ? (JSON.parse(p.params_json) as Record<string, unknown>) : {};
  const tokens = Math.min(p.max_tokens || 400, maxTokens);
  if (p.kind === "workers_ai") {
    const binding = secretFor(env, p) as { run: (model: string, input: unknown) => Promise<unknown> };
    try {
      const out = await timeoutAfter(binding.run(p.model, { messages, max_tokens: tokens, temperature: 0.9, ...extra }), timeoutMs);
      return extractText(out);
    } catch (e) {
      if (e instanceof ProviderError) throw e;
      const msg = String((e as Error)?.message || e);
      if (/429|quota|limit|neurons/i.test(msg)) throw new ProviderError("quota", "normal");
      if (/\b5\d\d\b/.test(msg)) throw new ProviderError("http_5xx", "normal");
      throw new ProviderError("network", "normal");
    }
  }
  const key = secretFor(env, p) as string;
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const res = await fetch(p.endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + key },
      body: JSON.stringify({ model: p.model, messages, max_tokens: tokens, temperature: 0.9, ...extra }),
      signal: ac.signal,
    });
    if (!res.ok) { try { await res.arrayBuffer(); } catch { /* drain */ } throw classifyHttp(res.status); }
    return extractText(await res.json());
  } catch (e) {
    if (e instanceof ProviderError) throw e;
    if ((e as Error)?.name === "AbortError") throw new ProviderError("timeout", "normal");
    throw new ProviderError("network", "normal");
  } finally {
    clearTimeout(timer);
  }
}

/** Try providers in priority order; first one whose output passes `accept` wins. */
export async function route<T>(
  env: Env, messages: ChatMessage[], maxTokens: number, accept: Accept<T>, cfg: Record<string, number>,
): Promise<{ result: RouteResult; value: T | null }> {
  const attempts: Array<{ id: string; result: string }> = [];
  const started = Date.now();
  let providers: ProviderRow[] = [];
  let state = new Map<string, StateRow>();
  try {
    [providers, state] = await Promise.all([loadProviders(env.DB), loadState(env.DB)]);
  } catch {
    return { result: { ok: false, attempts: [{ id: "-", result: "config_unavailable" }] }, value: null };
  }
  const nowIso = new Date().toISOString();
  for (const p of providers) {
    const st = state.get(p.id);
    if (!keyConfigured(env, p)) { attempts.push({ id: p.id, result: "no_key" }); continue; }
    if (st?.cooldown_until && st.cooldown_until > nowIso) { attempts.push({ id: p.id, result: "cooldown" }); continue; }
    const remaining = cfg.deadline_ms - (Date.now() - started);
    if (remaining < 600) { attempts.push({ id: p.id, result: "deadline" }); break; }
    const timeout = Math.min(p.timeout_ms || 4500, remaining);
    try {
      const text = await callProvider(env, p, messages, maxTokens, timeout);
      if (!text || !text.trim()) throw new ProviderError("empty", "invalid");
      const value = accept(text);
      if (value === null) throw new ProviderError("invalid_output", "invalid");
      await markOk(env.DB, p.id);
      attempts.push({ id: p.id, result: "ok" });
      return { result: { ok: true, providerId: p.id, text, attempts }, value };
    } catch (e) {
      const pe = e instanceof ProviderError ? e : new ProviderError("error", "invalid");
      let cool = 0;
      if (pe.cooldownKind === "normal") cool = p.cooldown_sec || 600;
      else if (pe.cooldownKind === "auth") cool = cfg.auth_cooldown_sec;
      else if (pe.cooldownKind === "invalid" && (st?.consecutive_failures || 0) + 1 >= cfg.invalid_trip_after) cool = Math.min(p.cooldown_sec || 600, 300);
      try { await markFail(env.DB, p.id, pe.cls, cool); } catch { /* never let bookkeeping break the request */ }
      attempts.push({ id: p.id, result: pe.cls });
    }
  }
  return { result: { ok: false, attempts }, value: null };
}

export async function providerStatus(env: Env) {
  const rows = await env.DB
    .prepare("SELECT id, priority, enabled, kind, model, secret_env FROM ai_providers ORDER BY priority ASC")
    .all<{ id: string; priority: number; enabled: number; kind: string; model: string; secret_env: string }>();
  const state = await loadState(env.DB);
  const nowIso = new Date().toISOString();
  return (rows.results || []).map((r) => {
    const st = state.get(r.id);
    const cfgd = keyConfigured(env, { ...r, endpoint: "", timeout_ms: 0, cooldown_sec: 0, max_tokens: 0, params_json: null });
    const open = !!(st?.cooldown_until && st.cooldown_until > nowIso);
    const circuit = !r.enabled ? "disabled" : !cfgd ? "no_key" : open ? "open" : "closed";
    return {
      id: r.id, priority: r.priority, enabled: !!r.enabled, kind: r.kind, model: r.model,
      keyConfigured: cfgd, circuit, cooldownUntil: open ? st!.cooldown_until : null,
      consecutiveFailures: st?.consecutive_failures || 0, totalOk: st?.total_ok || 0, totalFail: st?.total_fail || 0,
      lastOkAt: st?.last_ok_at || null, lastError: st?.last_error || null,
    };
  });
}
