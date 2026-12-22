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
  gold: number;
  kills: number;
  looted: number;
  hp_remaining: number;
  duration_sec: number;
  created_at: number;
}

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  // Best run per player, ranked by victory -> gold -> kills -> chests -> fastest time -> HP left.
  // Never selects or exposes email or provider_sub_hash.
  const result = await env.DB.prepare(
    `WITH ranked AS (
       SELECT
         s.user_id,
         s.outcome,
         s.gold,
         s.kills,
         s.looted,
         s.hp_remaining,
         s.duration_sec,
         s.created_at,
         ROW_NUMBER() OVER (
           PARTITION BY s.user_id
           ORDER BY
             CASE WHEN s.outcome = 'won' THEN 1 ELSE 0 END DESC,
             s.gold DESC,
             s.kills DESC,
             s.looted DESC,
             s.duration_sec ASC,
             s.hp_remaining DESC,
             s.created_at ASC
         ) AS rn
       FROM scores s
     )
     SELECT
       u.display_name,
       u.avatar_url,
       u.provider,
       r.outcome,
       r.gold,
       r.kills,
       r.looted,
       r.hp_remaining,
       r.duration_sec,
       r.created_at
     FROM ranked r
     JOIN users u ON u.id = r.user_id
     WHERE r.rn = 1
     ORDER BY
       CASE WHEN r.outcome = 'won' THEN 1 ELSE 0 END DESC,
       r.gold DESC,
       r.kills DESC,
       r.looted DESC,
       r.duration_sec ASC,
       r.hp_remaining DESC,
       r.created_at ASC
     LIMIT 20`,
  ).all<LeaderboardRow>();

  const entries = (result.results || []).map((row, idx) => ({
    rank: idx + 1,
    displayName: row.display_name,
    avatarUrl: row.avatar_url,
    provider: row.provider,
    outcome: row.outcome,
    gold: row.gold,
    kills: row.kills,
    looted: row.looted,
    hpRemaining: row.hp_remaining,
    durationSec: row.duration_sec,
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
    `INSERT INTO scores (id, user_id, outcome, gold, kills, looted, hp_remaining, duration_sec, created_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)`,
  )
    .bind(id, user.id, s.outcome, s.gold, s.kills, s.looted, s.hpRemaining, s.durationSec, now)
    .run();

  // Clear any in-progress saved game since the run ended
  await env.DB.prepare("DELETE FROM saved_games WHERE user_id = ?1").bind(user.id).run();

  return json({ accepted: true, id, score: s }, 201);
};
