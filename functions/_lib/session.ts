import { randomToken, sha256Base64Url } from "./crypto";
import type { Env } from "./types";

// Same lifetime as OAuth sessions.
export const SESSION_TTL_SEC = 14 * 24 * 3600;

// Creates a server-side session row and returns the raw token for the HttpOnly cookie.
export async function createSession(env: Env, userId: string): Promise<string> {
  const sessionToken = randomToken(32);
  const tokenHash = await sha256Base64Url(sessionToken);
  const now = Math.floor(Date.now() / 1000);
  await env.DB.prepare(
    `INSERT INTO sessions (token_hash, user_id, created_at, expires_at)
     VALUES (?1, ?2, ?3, ?4)`,
  )
    .bind(tokenHash, userId, now, now + SESSION_TTL_SEC)
    .run();
  return sessionToken;
}
