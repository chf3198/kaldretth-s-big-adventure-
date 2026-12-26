import { getSessionUser } from "../_lib/auth";
import { sha256Base64Url } from "../_lib/crypto";
import { errorJson, getClientIp, isSameOrigin, json } from "../_lib/http";
import { checkRateLimit } from "../_lib/ratelimit";
import type { Env } from "../_lib/types";
import { validateScoreSubmission } from "../_lib/validate";

interface LeaderboardRow {
  display_name: string;
  avatar_url: string | null;
  provider: string;
  outcome: "won" | "lost";
  xp: number;
  level_reached: number;
  gold: number;
  kills: number;
  looted: number;
  hp_remaining: number;
  duration_sec: number;
  difficulty?: string;
  created_at: number;
}

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  // Best run per player, ranked by XP -> coins -> fastest time.
  // Never selects or exposes email or provider_sub_hash.
  const result = await env.DB.prepare(
    `WITH ranked AS (
       SELECT
         s.user_id,
         s.outcome,
         s.xp,
         s.level_reached,
         s.gold,
         s.kills,
         s.looted,
         s.hp_remaining,
         s.duration_sec,
         s.difficulty,
         s.created_at,
         ROW_NUMBER() OVER (
           PARTITION BY s.user_id
           ORDER BY
             s.xp DESC,
             s.gold DESC,
             s.duration_sec ASC,
             s.created_at ASC
         ) AS rn
       FROM scores s
     )
     SELECT
       u.display_name,
       u.avatar_url,
       u.provider,
       r.outcome,
       r.xp,
       r.level_reached,
       r.gold,
       r.kills,
       r.looted,
       r.hp_remaining,
       r.duration_sec,
       r.difficulty,
       r.created_at
     FROM ranked r
     JOIN users u ON u.id = r.user_id
     WHERE r.rn = 1
     ORDER BY
       r.xp DESC,
       r.gold DESC,
       r.duration_sec ASC,
       r.created_at ASC
     LIMIT 20`,
  ).all<LeaderboardRow>();

  const entries = (result.results || []).map((row, idx) => ({
    rank: idx + 1,
    displayName: row.display_name,
    avatarUrl: row.avatar_url,
    provider: row.provider,
    outcome: row.outcome,
    xp: row.xp,
    levelReached: row.level_reached,
    gold: row.gold,
    kills: row.kills,
    looted: row.looted,
    hpRemaining: row.hp_remaining,
    durationSec: row.duration_sec,
    difficulty: row.difficulty || "standard",
    achievedAt: row.created_at,
  }));

  return json({ entries });
};

export const onRequestPost: PagesFunction<Env> = async ({ env, request }) => {
  if (!isSameOrigin(request)) return errorJson("Cross-origin request rejected", 403);

  const user = await getSessionUser(env, request);
  if (!user) return errorJson("Sign in required to submit scores", 401);

  const ipHash = await sha256Base64Url(getClientIp(request));
  const [userRl, ipRl] = await Promise.all([
    checkRateLimit(env.DB, `score_u:${user.id}`, 10, 600),
    checkRateLimit(env.DB, `score_ip:${ipHash}`, 20, 600),
  ]);
  if (!userRl.allowed || !ipRl.allowed) {
    const retry = Math.max(userRl.retryAfterSec, ipRl.retryAfterSec);
    return errorJson("Score submission rate limit exceeded. Try again shortly.", 429, {
      "Retry-After": String(retry),
    });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorJson("Malformed JSON", 400);
  }

  const checked = validateScoreSubmission(body);
  if (!checked.ok) {
    return errorJson(checked.error, 400);
  }

  const s = checked.data;
  const now = Math.floor(Date.now() / 1000);
  const id = crypto.randomUUID();

  await env.DB.prepare(
    `INSERT INTO scores (id, user_id, outcome, xp, level_reached, gold, kills, looted, hp_remaining, duration_sec, difficulty, created_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)`,
  )
    .bind(id, user.id, s.outcome, s.xp, s.levelReached, s.gold, s.kills, s.looted, s.hpRemaining, s.durationSec, s.difficulty || "standard", now)
    .run();

  return json({ accepted: true, id, score: s }, 201);
};
