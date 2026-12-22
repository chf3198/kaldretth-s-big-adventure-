import { randomToken, sha256Base64Url } from "../../_lib/crypto";
import {
  buildCookie,
  errorJson,
  getClientIp,
  isSameOrigin,
  json,
  SESSION_COOKIE,
} from "../../_lib/http";
import {
  hashPassword,
  normalizeEmail,
  PASSWORD_PROVIDER,
  validateDisplayName,
  validatePassword,
} from "../../_lib/password";
import { checkRateLimit } from "../../_lib/ratelimit";
import { createSession, SESSION_TTL_SEC } from "../../_lib/session";
import type { Env } from "../../_lib/types";

const MAX_BODY = 4_096;

export const onRequestPost: PagesFunction<Env> = async ({ env, request }) => {
  if (!isSameOrigin(request)) return errorJson("Cross-origin request rejected", 403);
  const url = new URL(request.url);

  const ipHash = await sha256Base64Url(getClientIp(request));
  const rl = await checkRateLimit(env.DB, `pw_register:${ipHash}`, 5, 3600);
  if (!rl.allowed) {
    return errorJson("Too many registration attempts. Please try again later.", 429, {
      "Retry-After": String(rl.retryAfterSec),
    });
  }

  const text = await request.text();
  if (text.length > MAX_BODY) return errorJson("Request too large", 413);
  let body: Record<string, unknown>;
  try {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== "object") throw new Error("bad");
    body = parsed as Record<string, unknown>;
  } catch {
    return errorJson("Malformed JSON", 400);
  }

  const email = normalizeEmail(body.email);
  if (!email) return errorJson("Please enter a valid email address.", 400);
  const pw = validatePassword(body.password);
  if (!pw.ok) return errorJson(pw.error, 400);
  const dn = validateDisplayName(body.displayName);
  if (!dn.ok) return errorJson(dn.error, 400);

  const passwordHash = await hashPassword(pw.password);
  const id = crypto.randomUUID();
  const now = Math.floor(Date.now() / 1000);
  // Random placeholder keeps the existing UNIQUE NOT NULL provider_sub_hash column
  // satisfied without tying it to the email or password.
  const subHash = "pw:" + randomToken(32);

  try {
    await env.DB.prepare(
      `INSERT INTO users (id, provider, provider_sub_hash, display_name, avatar_url, created_at, updated_at, email, password_hash)
       VALUES (?1, ?2, ?3, ?4, NULL, ?5, ?5, ?6, ?7)`,
    )
      .bind(id, PASSWORD_PROVIDER, subHash, dn.name, now, email, passwordHash)
      .run();
  } catch (err) {
    const msg = String((err as Error)?.message || err);
    if (/UNIQUE/i.test(msg)) {
      return errorJson("That email is already registered. Try signing in instead.", 409);
    }
    return errorJson("Could not create the account. Please try again.", 500);
  }

  const token = await createSession(env, id);
  return json(
    {
      ok: true,
      authenticated: true,
      user: { id, displayName: dn.name, avatarUrl: null, provider: PASSWORD_PROVIDER },
    },
    201,
    { "Set-Cookie": buildCookie(SESSION_COOKIE, token, url, SESSION_TTL_SEC) },
  );
};
