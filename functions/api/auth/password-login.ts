import { sha256Base64Url } from "../../_lib/crypto";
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
  PASSWORD_MAX_LENGTH,
  PASSWORD_PROVIDER,
  verifyPassword,
} from "../../_lib/password";
import { checkRateLimit } from "../../_lib/ratelimit";
import { createSession, SESSION_TTL_SEC } from "../../_lib/session";
import type { Env } from "../../_lib/types";

const MAX_BODY = 4_096;
const GENERIC_ERROR = "Email or password is incorrect.";

export const onRequestPost: PagesFunction<Env> = async ({ env, request }) => {
  if (!isSameOrigin(request)) return errorJson("Cross-origin request rejected", 403);
  const url = new URL(request.url);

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
  const password = typeof body.password === "string" ? body.password : "";

  // Rate limit per IP and per email (hashed, so the email is not stored in rate_limits).
  const ipHash = await sha256Base64Url(getClientIp(request));
  const emailKey = await sha256Base64Url(
    "pw-login:" + (email || String(body.email || "").slice(0, 254).toLowerCase()),
  );
  const [ipRl, emailRl] = await Promise.all([
    checkRateLimit(env.DB, `pw_login_ip:${ipHash}`, 20, 900),
    checkRateLimit(env.DB, `pw_login_email:${emailKey}`, 10, 900),
  ]);
  if (!ipRl.allowed || !emailRl.allowed) {
    return errorJson("Too many sign-in attempts. Please try again later.", 429, {
      "Retry-After": String(Math.max(ipRl.retryAfterSec, emailRl.retryAfterSec)),
    });
  }

  if (!email || !password || password.length > PASSWORD_MAX_LENGTH) {
    return errorJson(GENERIC_ERROR, 401);
  }

  const row = await env.DB.prepare(
    "SELECT id, display_name, avatar_url, password_hash FROM users WHERE email = ?1 AND provider = ?2",
  )
    .bind(email, PASSWORD_PROVIDER)
    .first<{ id: string; display_name: string; avatar_url: string | null; password_hash: string | null }>();

  const verdict = await verifyPassword(password, row?.password_hash ?? null);
  if (!row || !verdict.ok) {
    return errorJson(GENERIC_ERROR, 401);
  }

  if (verdict.needsRehash) {
    const upgraded = await hashPassword(password);
    await env.DB.prepare("UPDATE users SET password_hash = ?1 WHERE id = ?2").bind(upgraded, row.id).run();
  }

  const token = await createSession(env, row.id);
  return json(
    {
      ok: true,
      authenticated: true,
      user: { id: row.id, displayName: row.display_name, avatarUrl: row.avatar_url, provider: PASSWORD_PROVIDER },
    },
    200,
    { "Set-Cookie": buildCookie(SESSION_COOKIE, token, url, SESSION_TTL_SEC) },
  );
};
