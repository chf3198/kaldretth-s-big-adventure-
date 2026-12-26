import { getSessionUser } from "../_lib/auth";
import { errorJson, isSameOrigin, json } from "../_lib/http";
import { checkRateLimit } from "../_lib/ratelimit";
import type { Env } from "../_lib/types";
import { validateSaveSnapshot } from "../_lib/validate";

// mod27: cloud autosave slot, stored apart from the manual save (saved_games) so autosaves never overwrite it.
let ensured = false;
async function ensureTable(db: D1Database) {
  if (ensured) return;
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS autosave_games (
         user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
         snapshot_json TEXT NOT NULL,
         saved_at INTEGER NOT NULL,
         updated_at INTEGER NOT NULL
       )`,
    )
    .run();
  ensured = true;
}

export const onRequestGet: PagesFunction<Env> = async ({ env, request }) => {
  const user = await getSessionUser(env, request);
  if (!user) return errorJson("Sign in required to load autosaves", 401);
  await ensureTable(env.DB);
  const row = await env.DB.prepare("SELECT snapshot_json, saved_at FROM autosave_games WHERE user_id = ?1")
    .bind(user.id)
    .first<{ snapshot_json: string; saved_at: number }>();
  if (!row) return json({ autosave: null });
  return json({ autosave: { snapshot: JSON.parse(row.snapshot_json), savedAt: row.saved_at } });
};

async function store(env: Env, request: Request): Promise<Response> {
  if (!isSameOrigin(request)) return errorJson("Cross-origin request rejected", 403);
  const user = await getSessionUser(env, request);
  if (!user) return errorJson("Sign in required to autosave", 401);

  // Own bucket so autosaves never consume the manual-save allowance (30 / 10 min).
  const rl = await checkRateLimit(env.DB, `autosave:${user.id}`, 90, 600);
  if (!rl.allowed) {
    return errorJson("Autosave rate limit exceeded.", 429, { "Retry-After": String(rl.retryAfterSec) });
  }

  const rawText = await request.text();
  if (rawText.length > 32_768) return errorJson("Save payload too large", 413);
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return errorJson("Malformed JSON", 400);
  }
  const wrapper = parsed as { snapshot?: unknown; savedAt?: unknown } | null;
  const body = wrapper && typeof wrapper === "object" && wrapper.snapshot ? wrapper.snapshot : parsed;
  const checked = validateSaveSnapshot(body);
  if (!checked.ok) return errorJson(checked.error, 400);

  const now = Date.now();
  let savedAt = wrapper && typeof wrapper.savedAt === "number" && Number.isFinite(wrapper.savedAt) ? Math.floor(wrapper.savedAt) : now;
  // Never trust a client clock that is far in the future.
  if (savedAt > now + 5 * 60_000 || savedAt <= 0) savedAt = now;

  await ensureTable(env.DB);
  // Ignore stale writes (e.g. a late keepalive from an older tab).
  await env.DB.prepare(
    `INSERT INTO autosave_games (user_id, snapshot_json, saved_at, updated_at)
     VALUES (?1, ?2, ?3, ?4)
     ON CONFLICT(user_id) DO UPDATE SET
       snapshot_json = excluded.snapshot_json,
       saved_at = excluded.saved_at,
       updated_at = excluded.updated_at
     WHERE excluded.saved_at >= autosave_games.saved_at`,
  )
    .bind(user.id, JSON.stringify(checked.data), savedAt, Math.floor(now / 1000))
    .run();
  return json({ ok: true, savedAt });
}

export const onRequestPut: PagesFunction<Env> = async ({ env, request }) => store(env, request);
// POST is accepted so navigator.sendBeacon (POST-only) can flush on page hide.
export const onRequestPost: PagesFunction<Env> = async ({ env, request }) => store(env, request);

export const onRequestDelete: PagesFunction<Env> = async ({ env, request }) => {
  if (!isSameOrigin(request)) return errorJson("Cross-origin request rejected", 403);
  const user = await getSessionUser(env, request);
  if (!user) return errorJson("Sign in required", 401);
  await ensureTable(env.DB);
  await env.DB.prepare("DELETE FROM autosave_games WHERE user_id = ?1").bind(user.id).run();
  return json({ ok: true });
};
