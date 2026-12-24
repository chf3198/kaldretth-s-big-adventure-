// Config-driven AI provider failover with a D1-backed circuit breaker, daily quota/budget caps and usage accounting.
// Provider list, order, models, endpoints, prices, caps, timeouts and cooldowns all live in D1
// (ai_providers / ai_quota_groups / ai_config); swap, retire or re-cap a model with an UPDATE, no redeploy.
import type { Env } from "./types";

export interface ProviderRow {
  id: string; priority: number; enabled: number; kind: string; endpoint: string; model: string;
  secret_env: string; timeout_ms: number; cooldown_sec: number; max_tokens: number; params_json: string | null;
  tier: string; quota_group: string | null; daily_req_limit: number; cooldown_429_sec: number;
  price_in_per_m: number; price_out_per_m: number; neurons_per_m_in: number; neurons_per_m_out: number;
}
interface StateRow {
  provider_id: string; consecutive_failures: number; cooldown_until: string | null; last_error: string | null;
  last_ok_at: string | null; total_ok: number; total_fail: number;
}
interface GroupRow { id: string; daily_req_limit: number; daily_neuron_limit: number; daily_cost_limit_usd: number }
interface UsageRow {
  provider_id: string; requests: number; ok: number; fail: number; prompt_tokens: number; completion_tokens: number;
  cached_prompt_tokens: number; neurons: number; cost_usd: number;
}
export interface Usage { promptTokens: number; completionTokens: number; cachedPromptTokens: number; neurons: number | null; costUsd: number | null }
export interface ChatMessage { role: "system" | "user"; content: string }
export interface RouteResult {
  ok: boolean;
  providerId?: string;
  tier?: string;
  text?: string;
  attempts: Array<{ id: string; result: string }>;
}
/** Callback lets the caller reject unusable output so the router can move to the next provider. */
export type Accept<T> = (text: string) => T | null;

const DEFAULTS: Record<string, string> = {
  deadline_ms: "9000", cache_ttl_sec: "2592000", auth_cooldown_sec: "3600", invalid_trip_after: "3",
  window_sec: "600", live_limit_per_window: "40", ask_limit_per_window: "12", max_input_chars: "160",
  burst_429_cooldown_sec: "90", daily_reset_grace_sec: "120", paid_fallback_enabled: "1", pool_fallback_enabled: "1",
  max_tokens_bark: "120", max_tokens_boss_taunt: "120", max_tokens_tavern_chat: "170", max_tokens_riddle: "300",
  max_tokens_bounty: "150", max_tokens_relic_lore: "120", max_tokens_named_mob: "110", max_tokens_perception_clue: "110",
  cache_ttl_bark: "86400", cache_ttl_boss_taunt: "86400", cache_ttl_tavern_chat: "259200", cache_ttl_riddle: "604800",
  cache_ttl_bounty: "259200", cache_ttl_relic_lore: "604800", cache_ttl_named_mob: "604800", cache_ttl_perception_clue: "604800",
};

export function utcDay(d = new Date()): string { return d.toISOString().slice(0, 10); }
function secondsToNextUtcReset(graceSec: number): number {
  const now = Date.now();
  const next = Date.UTC(new Date(now).getUTCFullYear(), new Date(now).getUTCMonth(), new Date(now).getUTCDate() + 1);
  return Math.max(60, Math.ceil((next - now) / 1000) + graceSec);
}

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

const PROVIDER_COLS_BASE = "id, priority, enabled, kind, endpoint, model, secret_env, timeout_ms, cooldown_sec, max_tokens, params_json";
const PROVIDER_COLS_EXT = PROVIDER_COLS_BASE + ", tier, quota_group, daily_req_limit, cooldown_429_sec, price_in_per_m, price_out_per_m, neurons_per_m_in, neurons_per_m_out";

function withExtDefaults(r: Partial<ProviderRow>): ProviderRow {
  const row = r as ProviderRow;
  return {
    ...row,
    tier: row.tier || "free", quota_group: row.quota_group ?? null, daily_req_limit: row.daily_req_limit || 0, cooldown_429_sec: row.cooldown_429_sec || 0,
    price_in_per_m: row.price_in_per_m || 0, price_out_per_m: row.price_out_per_m || 0, neurons_per_m_in: row.neurons_per_m_in || 0, neurons_per_m_out: row.neurons_per_m_out || 0,
  };
}

/** Enabled providers in priority order. Falls back to the pre-0005 column set if the migration is not applied. */
export async function loadProviders(db: D1Database, includeDisabled = false): Promise<ProviderRow[]> {
  const where = includeDisabled ? "" : "WHERE enabled = 1 ";
  try {
    const rows = await db.prepare("SELECT " + PROVIDER_COLS_EXT + " FROM ai_providers " + where + "ORDER BY priority ASC").all<ProviderRow>();
    return (rows.results || []).map(withExtDefaults);
  } catch {
    const rows = await db.prepare("SELECT " + PROVIDER_COLS_BASE + " FROM ai_providers " + where + "ORDER BY priority ASC").all<ProviderRow>();
    return (rows.results || []).map(withExtDefaults);
  }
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
async function loadGroups(db: D1Database): Promise<Map<string, GroupRow>> {
  const m = new Map<string, GroupRow>();
  try {
    const rows = await db.prepare("SELECT id, daily_req_limit, daily_neuron_limit, daily_cost_limit_usd FROM ai_quota_groups").all<GroupRow>();
    for (const r of rows.results || []) m.set(r.id, r);
  } catch { /* pre-0005 schema */ }
  return m;
}
async function loadUsage(db: D1Database, day: string): Promise<Map<string, UsageRow>> {
  const m = new Map<string, UsageRow>();
  try {
    const rows = await db.prepare("SELECT provider_id, requests, ok, fail, prompt_tokens, completion_tokens, cached_prompt_tokens, neurons, cost_usd FROM ai_daily_usage WHERE day = ?1")
      .bind(day).all<UsageRow>();
    for (const r of rows.results || []) m.set(r.provider_id, r);
  } catch { /* pre-0005 schema */ }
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

async function recordUsage(db: D1Database, day: string, id: string, ok: boolean, u: Usage | null, p: ProviderRow): Promise<void> {
  const pt = u?.promptTokens || 0, ct = u?.completionTokens || 0, cached = u?.cachedPromptTokens || 0;
  let neurons = u?.neurons ?? 0;
  if (u && u.neurons === null && (p.neurons_per_m_in || p.neurons_per_m_out)) neurons = (pt * p.neurons_per_m_in + ct * p.neurons_per_m_out) / 1e6;
  let cost = u?.costUsd ?? 0;
  if (u && u.costUsd === null) cost = (pt * p.price_in_per_m + ct * p.price_out_per_m) / 1e6;
  if (!u && p.tier === "paid_fallback") {
    // No usage reported (e.g. error after generation): charge a conservative estimate of one full completion.
    cost = ((p.max_tokens || 320) * (p.price_in_per_m + p.price_out_per_m)) / 1e6;
  }
  try {
    await db.prepare(
      "INSERT INTO ai_daily_usage (day, provider_id, requests, ok, fail, prompt_tokens, completion_tokens, cached_prompt_tokens, neurons, cost_usd) VALUES (?1, ?2, 1, ?3, ?4, ?5, ?6, ?7, ?8, ?9) " +
      "ON CONFLICT(day, provider_id) DO UPDATE SET requests = requests + 1, ok = ok + ?3, fail = fail + ?4, prompt_tokens = prompt_tokens + ?5, completion_tokens = completion_tokens + ?6, cached_prompt_tokens = cached_prompt_tokens + ?7, neurons = neurons + ?8, cost_usd = cost_usd + ?9",
    ).bind(day, id, ok ? 1 : 0, ok ? 0 : 1, pt, ct, cached, neurons, cost).run();
  } catch { /* accounting must never break gameplay */ }
}

export type StatField = "requests" | "cache_hits" | "pool_hits" | "live_ok" | "offline" | "provider_calls";
export async function bumpStats(db: D1Database, fields: Partial<Record<StatField, number>>): Promise<void> {
  const day = utcDay();
  const v = (k: StatField) => fields[k] || 0;
  try {
    await db.prepare(
      "INSERT INTO ai_daily_stats (day, requests, cache_hits, pool_hits, live_ok, offline, provider_calls) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7) " +
      "ON CONFLICT(day) DO UPDATE SET requests = requests + ?2, cache_hits = cache_hits + ?3, pool_hits = pool_hits + ?4, live_ok = live_ok + ?5, offline = offline + ?6, provider_calls = provider_calls + ?7",
    ).bind(day, v("requests"), v("cache_hits"), v("pool_hits"), v("live_ok"), v("offline"), v("provider_calls")).run();
  } catch { /* best effort */ }
}

type CooldownKind = "none" | "normal" | "burst" | "daily" | "auth" | "invalid";
class ProviderError extends Error {
  usage: Usage | null = null;
  retryAfterSec = 0;
  constructor(public cls: string, public cooldownKind: CooldownKind) { super(cls); }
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
  const ch = (o.choices as Array<{ message?: { content?: unknown } }> | undefined)?.[0]?.message?.content;
  if (typeof ch === "string" && ch.trim()) return ch;
  if (Array.isArray(ch)) {
    const joined = ch.map((x) => (x && typeof x === "object" && typeof (x as { text?: unknown }).text === "string" ? (x as { text: string }).text : "")).join("");
    if (joined.trim()) return joined;
  }
  const r = (o.result as Record<string, unknown> | undefined) || undefined;
  if (r) { const t = extractText(r); if (t) return t; }
  return "";
}

function num(v: unknown): number | null { const n = typeof v === "number" ? v : Number(v); return Number.isFinite(n) ? n : null; }
function extractUsage(j: unknown): Usage | null {
  const o = j as Record<string, unknown> | null;
  if (!o || typeof o !== "object") return null;
  let u = o.usage as Record<string, unknown> | undefined;
  if (!u && o.result && typeof o.result === "object") u = (o.result as Record<string, unknown>).usage as Record<string, unknown> | undefined;
  if (!u || typeof u !== "object") return null;
  const det = (u.prompt_tokens_details || {}) as Record<string, unknown>;
  return {
    promptTokens: num(u.prompt_tokens) || 0,
    completionTokens: num(u.completion_tokens) || 0,
    cachedPromptTokens: num(det.cached_tokens) || 0,
    neurons: num(u.neurons),
    costUsd: num(u.cost),
  };
}

/** Body text that signals a daily/credit quota rather than a short burst limit. */
const DAILY_RE = /(per[- ]day|daily|free-models-per-day|quota|exhaust|neurons|insufficient|credits?)/i;

function classifyHttp(status: number, body: string, retryAfter: string | null): ProviderError {
  let e: ProviderError;
  if (status === 402) e = new ProviderError("http_402", "daily");
  else if (status === 401 || status === 403) e = new ProviderError("http_" + status, "auth");
  else if (status === 429) e = new ProviderError("http_429", DAILY_RE.test(body) ? "daily" : "burst");
  else if (status >= 500) e = new ProviderError("http_5xx", "normal");
  else if (status === 408) e = new ProviderError("http_408", "normal");
  else e = new ProviderError("http_" + status, "invalid"); // 400/404 etc: bad model/config: soft failure
  const ra = retryAfter ? Number(retryAfter) : NaN;
  if (Number.isFinite(ra) && ra > 0) e.retryAfterSec = Math.min(ra, 86400);
  return e;
}

async function readBody(res: Response): Promise<string> {
  try { return (await res.text()).slice(0, 200000); } catch { return ""; }
}

async function callProvider(env: Env, p: ProviderRow, messages: ChatMessage[], maxTokens: number, timeoutMs: number): Promise<{ text: string; usage: Usage | null }> {
  const extra: Record<string, unknown> = p.params_json ? (JSON.parse(p.params_json) as Record<string, unknown>) : {};
  const tokens = Math.min(p.max_tokens || 400, maxTokens);
  if (p.kind === "workers_ai") {
    const binding = secretFor(env, p) as { run: (model: string, input: unknown) => Promise<unknown> };
    try {
      const out = await timeoutAfter(binding.run(p.model, { messages, max_tokens: tokens, temperature: 0.8, ...extra }), timeoutMs);
      return { text: extractText(out), usage: extractUsage(out) };
    } catch (e) {
      if (e instanceof ProviderError) throw e;
      const msg = String((e as Error)?.message || e);
      if (/daily|neurons|allocation/i.test(msg)) throw new ProviderError("quota_daily", "daily");
      if (/429|quota|limit|capacity/i.test(msg)) throw new ProviderError("quota", "burst");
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
      body: JSON.stringify({ model: p.model, messages, max_tokens: tokens, temperature: 0.8, ...extra }),
      signal: ac.signal,
    });
    const body = await readBody(res);
    if (!res.ok) throw classifyHttp(res.status, body, res.headers.get("Retry-After"));
    let j: unknown = null;
    // Some upstreams pad HTTP 200 bodies (leading whitespace/newlines or SSE keep-alive comment lines): parse leniently.
    const cleaned = body.replace(/^(\s|:[^\n]*\n)+/, "").trim();
    try { j = JSON.parse(cleaned); } catch {
      const a = cleaned.indexOf("{"), b = cleaned.lastIndexOf("}");
      if (a >= 0 && b > a) { try { j = JSON.parse(cleaned.slice(a, b + 1)); } catch { /* fallthrough */ } }
    }
    // Oversized bodies are truncated by readBody.
    if (j === null) {
      // Some providers return HTTP 200 with an error object.
      throw new ProviderError("bad_json", "invalid");
    }
    const errObj = (j as { error?: { code?: unknown } }).error;
    if (errObj) {
      const code = Number(errObj.code);
      throw classifyHttp(Number.isFinite(code) && code >= 400 ? code : 502, body, null);
    }
    return { text: extractText(j), usage: extractUsage(j) };
  } catch (e) {
    if (e instanceof ProviderError) throw e;
    if ((e as Error)?.name === "AbortError") throw new ProviderError("timeout", "normal");
    throw new ProviderError("network", "normal");
  } finally {
    clearTimeout(timer);
  }
}

interface Caps { providers: ProviderRow[]; groups: Map<string, GroupRow>; usage: Map<string, UsageRow> }

/** Why a provider is over its daily cap, or null if it may be called. */
function capReason(p: ProviderRow, c: Caps): string | null {
  const mine = c.usage.get(p.id);
  if (p.daily_req_limit > 0 && (mine?.requests || 0) >= p.daily_req_limit) return "daily_req_cap";
  if (!p.quota_group) return null;
  const g = c.groups.get(p.quota_group);
  if (!g) return null;
  let req = 0, neu = 0, cost = 0;
  for (const q of c.providers) {
    if (q.quota_group !== p.quota_group) continue;
    const u = c.usage.get(q.id);
    if (!u) continue;
    req += u.requests; neu += u.neurons; cost += u.cost_usd;
  }
  if (g.daily_req_limit > 0 && req >= g.daily_req_limit) return "group_req_cap";
  if (g.daily_neuron_limit > 0 && neu >= g.daily_neuron_limit) return "group_neuron_cap";
  if (g.daily_cost_limit_usd > 0 && cost >= g.daily_cost_limit_usd) return "group_cost_cap";
  return null;
}

/** Try providers in priority order (free tiers first, paid safety net last); first output that passes `accept` wins. */
export async function route<T>(
  env: Env, messages: ChatMessage[], maxTokens: number, accept: Accept<T>, cfg: Record<string, number>,
): Promise<{ result: RouteResult; value: T | null }> {
  const attempts: Array<{ id: string; result: string }> = [];
  const started = Date.now();
  const day = utcDay();
  let providers: ProviderRow[] = [];
  let all: ProviderRow[] = [];
  let state = new Map<string, StateRow>();
  const caps: Caps = { providers: [], groups: new Map(), usage: new Map() };
  try {
    [all, state, caps.groups, caps.usage] = await Promise.all([loadProviders(env.DB, true), loadState(env.DB), loadGroups(env.DB), loadUsage(env.DB, day)]);
    caps.providers = all;
    providers = all.filter((p) => p.enabled);
  } catch {
    return { result: { ok: false, attempts: [{ id: "-", result: "config_unavailable" }] }, value: null };
  }
  const nowIso = new Date().toISOString();
  let calls = 0;
  for (const p of providers) {
    const st = state.get(p.id);
    if (p.tier === "paid_fallback" && !cfg.paid_fallback_enabled) { attempts.push({ id: p.id, result: "paid_disabled" }); continue; }
    if (!keyConfigured(env, p)) { attempts.push({ id: p.id, result: "no_key" }); continue; }
    if (st?.cooldown_until && st.cooldown_until > nowIso) { attempts.push({ id: p.id, result: "cooldown" }); continue; }
    const cap = capReason(p, caps);
    if (cap) { attempts.push({ id: p.id, result: cap }); continue; }
    const remaining = cfg.deadline_ms - (Date.now() - started);
    if (remaining < 600) { attempts.push({ id: p.id, result: "deadline" }); break; }
    const timeout = Math.min(p.timeout_ms || 4500, remaining);
    calls++;
    let usage: Usage | null = null;
    try {
      const out = await callProvider(env, p, messages, maxTokens, timeout);
      usage = out.usage;
      if (!out.text || !out.text.trim()) throw new ProviderError("empty", "invalid");
      const value = accept(out.text);
      if (value === null) throw new ProviderError("invalid_output", "invalid");
      await Promise.all([markOk(env.DB, p.id), recordUsage(env.DB, day, p.id, true, usage, p)]);
      attempts.push({ id: p.id, result: "ok" });
      await bumpStats(env.DB, { provider_calls: calls });
      return { result: { ok: true, providerId: p.id, tier: p.tier, text: out.text, attempts }, value };
    } catch (e) {
      const pe = e instanceof ProviderError ? e : new ProviderError("error", "invalid");
      if (!usage) usage = pe.usage;
      let cool = 0;
      if (pe.cooldownKind === "normal") cool = p.cooldown_sec || 600;
      else if (pe.cooldownKind === "burst") cool = Math.max(pe.retryAfterSec, p.cooldown_429_sec || cfg.burst_429_cooldown_sec);
      else if (pe.cooldownKind === "daily") cool = Math.max(pe.retryAfterSec, secondsToNextUtcReset(cfg.daily_reset_grace_sec));
      else if (pe.cooldownKind === "auth") cool = cfg.auth_cooldown_sec;
      else if (pe.cooldownKind === "invalid" && (st?.consecutive_failures || 0) + 1 >= cfg.invalid_trip_after) cool = Math.min(p.cooldown_sec || 600, 300);
      // Timeouts and network errors still count as a request against daily caps.
      const counted = true;
      await Promise.all([
        markFail(env.DB, p.id, pe.cls + (pe.cooldownKind === "daily" ? ":daily" : ""), cool).catch(() => null),
        counted ? recordUsage(env.DB, day, p.id, false, usage, p) : Promise.resolve(),
      ]);
      const u = caps.usage.get(p.id) || { provider_id: p.id, requests: 0, ok: 0, fail: 0, prompt_tokens: 0, completion_tokens: 0, cached_prompt_tokens: 0, neurons: 0, cost_usd: 0 };
      u.requests += 1;
      caps.usage.set(p.id, u);
      attempts.push({ id: p.id, result: pe.cls });
    }
  }
  if (calls) await bumpStats(env.DB, { provider_calls: calls });
  return { result: { ok: false, attempts }, value: null };
}

export async function providerStatus(env: Env) {
  const day = utcDay();
  const [rows, state, groups, usage] = await Promise.all([loadProviders(env.DB, true), loadState(env.DB), loadGroups(env.DB), loadUsage(env.DB, day)]);
  const nowIso = new Date().toISOString();
  const caps: Caps = { providers: rows, groups, usage };
  const notes = new Map<string, string | null>();
  try {
    const n = await env.DB.prepare("SELECT id, note FROM ai_providers").all<{ id: string; note: string | null }>();
    for (const r of n.results || []) notes.set(r.id, r.note);
  } catch { /* pre-0005 */ }
  const providers = rows.map((r) => {
    const st = state.get(r.id);
    const cfgd = keyConfigured(env, r);
    const open = !!(st?.cooldown_until && st.cooldown_until > nowIso);
    const cap = capReason(r, caps);
    const circuit = !r.enabled ? "disabled" : !cfgd ? "no_key" : open ? "open" : cap ? "capped" : "closed";
    const u = usage.get(r.id);
    return {
      id: r.id, priority: r.priority, tier: r.tier, enabled: !!r.enabled, kind: r.kind, model: r.model,
      quotaGroup: r.quota_group, keyConfigured: cfgd, circuit, capReason: cap,
      cooldownUntil: open ? st!.cooldown_until : null,
      consecutiveFailures: st?.consecutive_failures || 0, totalOk: st?.total_ok || 0, totalFail: st?.total_fail || 0,
      lastOkAt: st?.last_ok_at || null, lastError: st?.last_error || null,
      today: {
        requests: u?.requests || 0, ok: u?.ok || 0, fail: u?.fail || 0,
        promptTokens: u?.prompt_tokens || 0, completionTokens: u?.completion_tokens || 0, cachedPromptTokens: u?.cached_prompt_tokens || 0,
        neurons: Math.round((u?.neurons || 0) * 100) / 100, costUsd: Math.round((u?.cost_usd || 0) * 1e6) / 1e6,
        dailyReqLimit: r.daily_req_limit || null,
      },
      note: notes.get(r.id) || null,
    };
  });
  const groupStatus = [...groups.values()].map((g) => {
    let req = 0, neu = 0, cost = 0;
    for (const p of rows) if (p.quota_group === g.id) { const u = usage.get(p.id); if (u) { req += u.requests; neu += u.neurons; cost += u.cost_usd; } }
    return {
      id: g.id, requestsToday: req, dailyReqLimit: g.daily_req_limit || null,
      neuronsToday: Math.round(neu * 100) / 100, dailyNeuronLimit: g.daily_neuron_limit || null,
      costUsdToday: Math.round(cost * 1e6) / 1e6, dailyCostLimitUsd: g.daily_cost_limit_usd || null,
    };
  });
  return { providers, groups: groupStatus };
}
