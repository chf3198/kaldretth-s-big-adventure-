import { getSessionUser } from "../_lib/auth";
import { errorJson, isSameOrigin, json } from "../_lib/http";
import { checkRateLimit } from "../_lib/ratelimit";
import type { Env } from "../_lib/types";
import { validateSaveSnapshot } from "../_lib/validate";

export const onRequestGet: PagesFunction<Env> = async ({ env, request }) => {
  const user = await getSessionUser(env, request);
  if (!user) return errorJson("Sign in required to load saved games", 401);

  const row = await env.DB.prepare(
    `SELECT snapshot_json, xp, level_reached, gold, kills, looted, hp, duration_sec, updated_at
     FROM saved_games WHERE user_id = ?1`,
  )
    .bind(user.id)
    .first<{
      snapshot_json: string;
      xp: number;
      level_reached: number;
      gold: number;
      kills: number;
      looted: number;
      hp: number;
      duration_sec: number;
      updated_at: number;
    }>();

  if (!row) return json({ save: null });

  return json({
    save: {
      snapshot: JSON.parse(row.snapshot_json),
      summary: {
        xp: row.xp,
        levelReached: row.level_reached,
        gold: row.gold,
        kills: row.kills,
        looted: row.looted,
        hp: row.hp,
        durationSec: row.duration_sec,
        updatedAt: row.updated_at,
      },
    },
  });
};

export const onRequestPut: PagesFunction<Env> = async ({ env, request }) => {
  if (!isSameOrigin(request)) return errorJson("Cross-origin request rejected", 403);

  const user = await getSessionUser(env, request);
  if (!user) return errorJson("Sign in required to save progress", 401);

  const rl = await checkRateLimit(env.DB, `save:${user.id}`, 30, 600);
  if (!rl.allowed) {
    return errorJson("Save rate limit exceeded. Try again shortly.", 429, {
      "Retry-After": String(rl.retryAfterSec),
    });
  }

  const rawText = await request.text();
  if (rawText.length > 32_768) {
    return errorJson("Save payload too large", 413);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return errorJson("Malformed JSON", 400);
  }

  const checked = validateSaveSnapshot(parsed);
  if (!checked.ok) {
    return errorJson(checked.error, 400);
  }

  const snap = checked.data;
  const xp = snap.version === 2 ? snap.campaign.xp : snap.p.kills * 18 + snap.p.looted * 15;
  const levelReached = snap.version === 2 ? snap.levelIndex + 1 : 1;
  const now = Math.floor(Date.now() / 1000);
  await env.DB.prepare(
    `INSERT INTO saved_games (user_id, snapshot_json, xp, level_reached, gold, kills, looted, hp, duration_sec, updated_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
     ON CONFLICT(user_id) DO UPDATE SET
       snapshot_json = excluded.snapshot_json,
       xp = excluded.xp,
       level_reached = excluded.level_reached,
       gold = excluded.gold,
       kills = excluded.kills,
       looted = excluded.looted,
       hp = excluded.hp,
       duration_sec = excluded.duration_sec,
       updated_at = excluded.updated_at`,
  )
    .bind(
      user.id,
      JSON.stringify(snap),
      xp,
      levelReached,
      snap.p.gold,
      snap.p.kills,
      snap.p.looted,
      snap.p.hp,
      snap.t,
      now,
    )
    .run();

  return json({
    ok: true,
    updatedAt: now,
    summary: {
      xp,
      levelReached,
      gold: snap.p.gold,
      kills: snap.p.kills,
      looted: snap.p.looted,
      hp: snap.p.hp,
      durationSec: snap.t,
    },
  });
};

export const onRequestDelete: PagesFunction<Env> = async ({ env, request }) => {
  if (!isSameOrigin(request)) return errorJson("Cross-origin request rejected", 403);

  const user = await getSessionUser(env, request);
  if (!user) return errorJson("Sign in required", 401);

  await env.DB.prepare("DELETE FROM saved_games WHERE user_id = ?1").bind(user.id).run();
  return json({ ok: true });
};
