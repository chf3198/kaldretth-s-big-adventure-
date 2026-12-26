import {
  discoverOidc,
  getProviderStatuses,
  upsertOAuthUser,
} from "../../../_lib/auth";
import {
  constantTimeEqual,
  randomToken,
  sha256Base64Url,
  verifyOidcIdToken,
} from "../../../_lib/crypto";
import {
  buildCookie,
  clearCookie,
  OAUTH_STATE_COOKIE,
  parseCookies,
  SESSION_COOKIE,
} from "../../../_lib/http";
import type { Env, ProviderId } from "../../../_lib/types";

function redirectHome(url: URL, authError?: string): Response {
  const dest = new URL("/", url.origin);
  if (authError) dest.searchParams.set("auth_error", authError);
  const headers = new Headers();
  headers.set("Location", dest.toString());
  headers.set("Cache-Control", "no-store");
  headers.append("Set-Cookie", clearCookie(OAUTH_STATE_COOKIE, url));
  return new Response(null, { status: 302, headers });
}

export const onRequestGet: PagesFunction<Env> = async ({ env, request, params }) => {
  const url = new URL(request.url);
  const provider = params.provider as ProviderId;
  if (provider !== "google" && provider !== "github" && provider !== "discord") {
    return redirectHome(url, "unsupported_provider");
  }

  const status = getProviderStatuses(env).find((p) => p.id === provider);
  if (!status?.configured) {
    return redirectHome(url, "not_configured");
  }

  if (url.searchParams.get("error")) {
    return redirectHome(url, "access_denied");
  }

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const cookies = parseCookies(request);
  const cookieState = cookies[OAUTH_STATE_COOKIE];

  if (!code || !state || !cookieState || !constantTimeEqual(state, cookieState)) {
    return redirectHome(url, "invalid_state");
  }

  const now = Math.floor(Date.now() / 1000);
  const stored = await env.DB.prepare(
    "SELECT provider, code_verifier, nonce, expires_at FROM oauth_states WHERE state = ?1",
  )
    .bind(state)
    .first<{
      provider: string;
      code_verifier: string;
      nonce: string | null;
      expires_at: number;
    }>();

  // Single-use state: delete immediately regardless of validity
  await env.DB.prepare("DELETE FROM oauth_states WHERE state = ?1").bind(state).run();

  if (!stored || stored.provider !== provider || stored.expires_at <= now) {
    return redirectHome(url, "expired_state");
  }

  const redirectUri = `${url.origin}/api/auth/callback/${provider}`;

  try {
    let providerSub: string;
    let displayName: string;
    let avatarUrl: string | null = null;

    if (provider === "google") {
      const disc = await discoverOidc(env.OAUTH_GOOGLE_ISSUER!);
      const tokenRes = await fetch(disc.token_endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Accept: "application/json",
        },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          code,
          redirect_uri: redirectUri,
          client_id: env.OAUTH_GOOGLE_CLIENT_ID!,
          client_secret: env.OAUTH_GOOGLE_CLIENT_SECRET!,
          code_verifier: stored.code_verifier,
        }),
      });
      if (!tokenRes.ok) return redirectHome(url, "token_exchange_failed");
      const tokenData = (await tokenRes.json()) as { id_token?: string };
      if (!tokenData.id_token || !stored.nonce) {
        return redirectHome(url, "missing_id_token");
      }

      const claims = await verifyOidcIdToken({
        idToken: tokenData.id_token,
        jwksUri: disc.jwks_uri,
        expectedIssuer: disc.issuer || env.OAUTH_GOOGLE_ISSUER!,
        expectedAudience: env.OAUTH_GOOGLE_CLIENT_ID!,
        expectedNonce: stored.nonce,
      });

      providerSub = claims.sub;
      displayName = claims.name || "Adventurer";
      avatarUrl = claims.picture || null;
    } else if (provider === "github") {
      const tokenRes = await fetch(env.OAUTH_GITHUB_TOKEN_URL!, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Accept: "application/json",
        },
        body: new URLSearchParams({
          client_id: env.OAUTH_GITHUB_CLIENT_ID!,
          client_secret: env.OAUTH_GITHUB_CLIENT_SECRET!,
          code,
          redirect_uri: redirectUri,
          code_verifier: stored.code_verifier,
        }),
      });
      if (!tokenRes.ok) return redirectHome(url, "token_exchange_failed");
      const tokenData = (await tokenRes.json()) as { access_token?: string; error?: string };
      if (!tokenData.access_token) return redirectHome(url, "token_exchange_failed");

      const userRes = await fetch(env.OAUTH_GITHUB_USER_URL!, {
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
          Accept: "application/vnd.github+json",
          "User-Agent": "Kaldreths-Big-Adventure",
        },
      });
      if (!userRes.ok) return redirectHome(url, "profile_fetch_failed");
      const ghUser = (await userRes.json()) as {
        id?: number;
        login?: string;
        name?: string | null;
        avatar_url?: string | null;
      };
      if (!ghUser.id) return redirectHome(url, "profile_fetch_failed");

      providerSub = String(ghUser.id);
      displayName = ghUser.name || ghUser.login || "Adventurer";
      avatarUrl = ghUser.avatar_url || null;
    } else {
      // Discord OAuth 2.0
      const tokenRes = await fetch(env.OAUTH_DISCORD_TOKEN_URL!, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Accept: "application/json",
        },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          client_id: env.OAUTH_DISCORD_CLIENT_ID!,
          client_secret: env.OAUTH_DISCORD_CLIENT_SECRET!,
          code,
          redirect_uri: redirectUri,
          code_verifier: stored.code_verifier,
        }),
      });
      if (!tokenRes.ok) return redirectHome(url, "token_exchange_failed");
      const tokenData = (await tokenRes.json()) as { access_token?: string };
      if (!tokenData.access_token) return redirectHome(url, "token_exchange_failed");

      const userRes = await fetch(env.OAUTH_DISCORD_USER_URL!, {
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
          Accept: "application/json",
        },
      });
      if (!userRes.ok) return redirectHome(url, "profile_fetch_failed");
      const dcUser = (await userRes.json()) as {
        id?: string;
        username?: string;
        global_name?: string | null;
        avatar?: string | null;
      };
      if (!dcUser.id || typeof dcUser.id !== "string") {
        return redirectHome(url, "profile_fetch_failed");
      }

      providerSub = dcUser.id;
      displayName = dcUser.global_name || dcUser.username || "Adventurer";
      if (dcUser.avatar && env.OAUTH_DISCORD_AVATAR_BASE_URL) {
        const base = env.OAUTH_DISCORD_AVATAR_BASE_URL.replace(/\/+$/, "");
        if (/^[a-zA-Z0-9_-]+$/.test(dcUser.avatar) && /^\d+$/.test(dcUser.id)) {
          avatarUrl = `${base}/avatars/${dcUser.id}/${dcUser.avatar}.png?size=128`;
        }
      }
    }

    const user = await upsertOAuthUser(env, {
      provider,
      providerSub,
      displayName,
      avatarUrl,
    });

    const sessionToken = randomToken(32);
    const tokenHash = await sha256Base64Url(sessionToken);
    const ttlSec = 14 * 24 * 3600; // 14 days
    await env.DB.prepare(
      `INSERT INTO sessions (token_hash, user_id, created_at, expires_at)
       VALUES (?1, ?2, ?3, ?4)`,
    )
      .bind(tokenHash, user.id, now, now + ttlSec)
      .run();

    const headers = new Headers();
    headers.set("Location", new URL("/", url.origin).toString());
    headers.set("Cache-Control", "no-store");
    headers.append("Set-Cookie", clearCookie(OAUTH_STATE_COOKIE, url));
    headers.append("Set-Cookie", buildCookie(SESSION_COOKIE, sessionToken, url, ttlSec));
    return new Response(null, { status: 302, headers });
  } catch {
    return redirectHome(url, "auth_failed");
  }
};
