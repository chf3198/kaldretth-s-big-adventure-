import { discoverOidc, getProviderStatuses } from "../../_lib/auth";
import { randomToken, sha256Base64Url } from "../../_lib/crypto";
import {
  buildCookie,
  errorJson,
  getClientIp,
  OAUTH_STATE_COOKIE,
} from "../../_lib/http";
import { checkRateLimit } from "../../_lib/ratelimit";
import type { Env, ProviderId } from "../../_lib/types";

export const onRequestGet: PagesFunction<Env> = async ({ env, request }) => {
  const url = new URL(request.url);
  const provider = url.searchParams.get("provider") as ProviderId | null;
  if (provider !== "google" && provider !== "github" && provider !== "discord") {
    return errorJson("Unsupported provider. Use 'google', 'github', or 'discord'.", 400);
  }

  const statuses = getProviderStatuses(env);
  const status = statuses.find((p) => p.id === provider);
  if (!status?.configured) {
    return errorJson(
      `OAuth sign-in with ${provider} is not configured on this deployment yet.`,
      503,
    );
  }

  const ipHash = await sha256Base64Url(getClientIp(request));
  const rl = await checkRateLimit(env.DB, `auth_login:${ipHash}`, 20, 600);
  if (!rl.allowed) {
    return errorJson("Too many sign-in attempts. Please try again shortly.", 429, {
      "Retry-After": String(rl.retryAfterSec),
    });
  }

  const state = randomToken(32);
  const codeVerifier = randomToken(32);
  const codeChallenge = await sha256Base64Url(codeVerifier);
  const nonce = provider === "google" ? randomToken(32) : null;
  const now = Math.floor(Date.now() / 1000);
  const expiresAt = now + 600; // 10 minutes

  // Opportunistic cleanup of expired states
  await env.DB.prepare("DELETE FROM oauth_states WHERE expires_at <= ?1").bind(now).run();
  await env.DB.prepare(
    `INSERT INTO oauth_states (state, provider, code_verifier, nonce, expires_at)
     VALUES (?1, ?2, ?3, ?4, ?5)`,
  )
    .bind(state, provider, codeVerifier, nonce, expiresAt)
    .run();

  const redirectUri = `${url.origin}/api/auth/callback/${provider}`;
  let authorizeUrl: URL;

  if (provider === "google") {
    const disc = await discoverOidc(env.OAUTH_GOOGLE_ISSUER!);
    authorizeUrl = new URL(disc.authorization_endpoint);
    authorizeUrl.searchParams.set("response_type", "code");
    authorizeUrl.searchParams.set("client_id", env.OAUTH_GOOGLE_CLIENT_ID!);
    authorizeUrl.searchParams.set("redirect_uri", redirectUri);
    authorizeUrl.searchParams.set("scope", "openid profile");
    authorizeUrl.searchParams.set("state", state);
    authorizeUrl.searchParams.set("nonce", nonce!);
    authorizeUrl.searchParams.set("code_challenge", codeChallenge);
    authorizeUrl.searchParams.set("code_challenge_method", "S256");
    authorizeUrl.searchParams.set("prompt", "select_account");
  } else if (provider === "github") {
    authorizeUrl = new URL(env.OAUTH_GITHUB_AUTH_URL!);
    authorizeUrl.searchParams.set("client_id", env.OAUTH_GITHUB_CLIENT_ID!);
    authorizeUrl.searchParams.set("redirect_uri", redirectUri);
    authorizeUrl.searchParams.set("scope", "read:user");
    authorizeUrl.searchParams.set("state", state);
    authorizeUrl.searchParams.set("code_challenge", codeChallenge);
    authorizeUrl.searchParams.set("code_challenge_method", "S256");
  } else {
    // Discord OAuth 2.0: Authorization Code + PKCE (S256), minimal 'identify' scope (no email)
    authorizeUrl = new URL(env.OAUTH_DISCORD_AUTH_URL!);
    authorizeUrl.searchParams.set("response_type", "code");
    authorizeUrl.searchParams.set("client_id", env.OAUTH_DISCORD_CLIENT_ID!);
    authorizeUrl.searchParams.set("redirect_uri", redirectUri);
    authorizeUrl.searchParams.set("scope", "identify");
    authorizeUrl.searchParams.set("state", state);
    authorizeUrl.searchParams.set("code_challenge", codeChallenge);
    authorizeUrl.searchParams.set("code_challenge_method", "S256");
  }

  const headers = new Headers();
  headers.set("Location", authorizeUrl.toString());
  headers.set("Cache-Control", "no-store");
  headers.append("Set-Cookie", buildCookie(OAUTH_STATE_COOKIE, state, url, 600));
  return new Response(null, { status: 302, headers });
};
