import { hmacSha256Hex, sha256Base64Url } from "./crypto";
import { parseCookies, SESSION_COOKIE } from "./http";
import type { Env, ProviderId, PublicUser } from "./types";

export interface ProviderStatus {
  id: ProviderId;
  name: string;
  configured: boolean;
}

export function getProviderStatuses(env: Env): ProviderStatus[] {
  const hasSessionSecret = Boolean(env.SESSION_SECRET && env.SESSION_SECRET.length >= 16);
  const googleOk = Boolean(
    hasSessionSecret &&
      env.OAUTH_GOOGLE_ISSUER &&
      env.OAUTH_GOOGLE_CLIENT_ID &&
      env.OAUTH_GOOGLE_CLIENT_SECRET,
  );
  const githubOk = Boolean(
    hasSessionSecret &&
      env.OAUTH_GITHUB_AUTH_URL &&
      env.OAUTH_GITHUB_TOKEN_URL &&
      env.OAUTH_GITHUB_USER_URL &&
      env.OAUTH_GITHUB_CLIENT_ID &&
      env.OAUTH_GITHUB_CLIENT_SECRET,
  );
  const discordOk = Boolean(
    hasSessionSecret &&
      env.OAUTH_DISCORD_AUTH_URL &&
      env.OAUTH_DISCORD_TOKEN_URL &&
      env.OAUTH_DISCORD_USER_URL &&
      env.OAUTH_DISCORD_CLIENT_ID &&
      env.OAUTH_DISCORD_CLIENT_SECRET,
  );
  return [
    { id: "google", name: "Google", configured: googleOk },
    { id: "github", name: "GitHub", configured: githubOk },
    { id: "discord", name: "Discord", configured: discordOk },
  ];
}

export interface OidcDiscovery {
  issuer: string;
  authorization_endpoint: string;
  token_endpoint: string;
  jwks_uri: string;
  userinfo_endpoint?: string;
}

const oidcCache = new Map<string, { doc: OidcDiscovery; fetchedAt: number }>();

export async function discoverOidc(issuer: string): Promise<OidcDiscovery> {
  const clean = issuer.replace(/\/+$/, "");
  const cached = oidcCache.get(clean);
  if (cached && Date.now() - cached.fetchedAt < 3_600_000) {
    return cached.doc;
  }
  const res = await fetch(`${clean}/.well-known/openid-configuration`, {
    headers: { Accept: "application/json" },
  });
  if (!res.ok) throw new Error("OIDC discovery failed");
  const doc = (await res.json()) as OidcDiscovery;
  if (!doc.authorization_endpoint || !doc.token_endpoint || !doc.jwks_uri) {
    throw new Error("Incomplete OIDC discovery document");
  }
  oidcCache.set(clean, { doc, fetchedAt: Date.now() });
  return doc;
}

export function sanitizeDisplayName(raw: unknown, fallback = "Adventurer"): string {
  if (typeof raw !== "string") return fallback;
  const cleaned = raw.replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, 32);
  return cleaned || fallback;
}

const ALLOWED_AVATAR_HOSTS = new Set([
  "lh3.googleusercontent.com",
  "avatars.githubusercontent.com",
  "cdn.discordapp.com",
]);

export function sanitizeAvatarUrl(raw: unknown): string | null {
  if (typeof raw !== "string" || !raw.trim()) return null;
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== "https:") return null;
    if (!ALLOWED_AVATAR_HOSTS.has(u.hostname)) {
      return null;
    }
    return u.toString().slice(0, 512);
  } catch {
    return null;
  }
}

export async function getSessionUser(env: Env, request: Request): Promise<PublicUser | null> {
  const cookies = parseCookies(request);
  const rawToken = cookies[SESSION_COOKIE];
  if (!rawToken || rawToken.length < 20) return null;

  const tokenHash = await sha256Base64Url(rawToken);
  const now = Math.floor(Date.now() / 1000);

  const row = await env.DB.prepare(
    `SELECT u.id, u.display_name, u.avatar_url, u.provider
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ?1 AND s.expires_at > ?2`,
  )
    .bind(tokenHash, now)
    .first<{ id: string; display_name: string; avatar_url: string | null; provider: ProviderId }>();

  if (!row) return null;
  return {
    id: row.id,
    displayName: row.display_name,
    avatarUrl: row.avatar_url,
    provider: row.provider,
  };
}

export async function upsertOAuthUser(
  env: Env,
  params: {
    provider: ProviderId;
    providerSub: string;
    displayName: string;
    avatarUrl: string | null;
  },
): Promise<PublicUser> {
  if (!env.SESSION_SECRET) throw new Error("SESSION_SECRET not configured");
  const subHash = await hmacSha256Hex(env.SESSION_SECRET, `${params.provider}:${params.providerSub}`);
  const now = Math.floor(Date.now() / 1000);
  const displayName = sanitizeDisplayName(params.displayName);
  const avatarUrl = sanitizeAvatarUrl(params.avatarUrl);

  const existing = await env.DB.prepare(
    "SELECT id FROM users WHERE provider_sub_hash = ?1",
  )
    .bind(subHash)
    .first<{ id: string }>();

  if (existing) {
    await env.DB.prepare(
      "UPDATE users SET display_name = ?1, avatar_url = ?2, updated_at = ?3 WHERE id = ?4",
    )
      .bind(displayName, avatarUrl, now, existing.id)
      .run();
    return { id: existing.id, displayName, avatarUrl, provider: params.provider };
  }

  const id = crypto.randomUUID();
  await env.DB.prepare(
    `INSERT INTO users (id, provider, provider_sub_hash, display_name, avatar_url, created_at, updated_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)`,
  )
    .bind(id, params.provider, subHash, displayName, avatarUrl, now, now)
    .run();

  return { id, displayName, avatarUrl, provider: params.provider };
}
