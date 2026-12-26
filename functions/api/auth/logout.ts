import { sha256Base64Url } from "../../_lib/crypto";
import {
  clearCookie,
  errorJson,
  isSameOrigin,
  json,
  parseCookies,
  SESSION_COOKIE,
} from "../../_lib/http";
import type { Env } from "../../_lib/types";

export const onRequestPost: PagesFunction<Env> = async ({ env, request }) => {
  if (!isSameOrigin(request)) {
    return errorJson("Cross-origin request rejected", 403);
  }
  const url = new URL(request.url);
  const cookies = parseCookies(request);
  const rawToken = cookies[SESSION_COOKIE];
  if (rawToken) {
    const tokenHash = await sha256Base64Url(rawToken);
    await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?1").bind(tokenHash).run();
  }
  return json({ ok: true }, 200, {
    "Set-Cookie": clearCookie(SESSION_COOKIE, url),
  });
};
