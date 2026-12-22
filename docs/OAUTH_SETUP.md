# OAuth / OIDC Setup Guide

Kaldreth's Big Adventure supports **Google (OpenID Connect)** and **GitHub (OAuth 2.0)** for per-user cloud saves and leaderboard profiles. Both are free to register and can be enabled independently — if neither is configured, the game runs in full Guest mode and clearly shows sign-in as not configured.

## Why Google + GitHub?

- **Google (OIDC):** Broadest player reach, full OpenID Connect Discovery (`/.well-known/openid-configuration`) so endpoints never need to be hardcoded, and cryptographic `id_token` verification via JWKS + `nonce`.
- **GitHub (OAuth 2.0):** Natural fit for sharing and collaborating on a GitHub-hosted game, with Authorization Code + PKCE (`S256`) and minimal `read:user` scope.

## 1. Register OAuth Apps

Replace `<YOUR_DOMAIN>` with your Cloudflare Pages URL (for example `kaldreth-preview.pages.dev`).

### Google Cloud Console (OIDC)
1. Open Google Cloud Console -> **APIs & Services** -> **Credentials** -> **Create Credentials** -> **OAuth client ID**.
2. Application type: **Web application**.
3. Authorized JavaScript origins:
   - `https://<YOUR_DOMAIN>`
4. Authorized redirect URIs:
   - `https://<YOUR_DOMAIN>/api/auth/callback/google`
   - (Optional for local dev) `http://127.0.0.1:8788/api/auth/callback/google`
5. Save the **Client ID** and **Client Secret**.

### GitHub Developer Settings (OAuth App)
1. Open GitHub -> **Settings** -> **Developer settings** -> **OAuth Apps** -> **New OAuth App**.
2. Homepage URL:
   - `https://<YOUR_DOMAIN>`
3. Authorization callback URL:
   - `https://<YOUR_DOMAIN>/api/auth/callback/github`
4. Save the **Client ID** and generate a **Client Secret**.

## 2. Configure Cloudflare Pages Secrets & Environment Variables

Never commit secrets to git. Set secrets with Wrangler (or the Cloudflare Pages dashboard):

```bash
# Required for signing HMAC hashes of provider subject IDs (generate 32 random bytes):
openssl rand -hex 32 | npx wrangler pages secret put SESSION_SECRET --project-name=kaldreth-preview

# Google OIDC
npx wrangler pages secret put OAUTH_GOOGLE_CLIENT_ID --project-name=kaldreth-preview
npx wrangler pages secret put OAUTH_GOOGLE_CLIENT_SECRET --project-name=kaldreth-preview

# GitHub OAuth
npx wrangler pages secret put OAUTH_GITHUB_CLIENT_ID --project-name=kaldreth-preview
npx wrangler pages secret put OAUTH_GITHUB_CLIENT_SECRET --project-name=kaldreth-preview
```

Set the non-secret provider endpoint/issuer environment variables on the Pages project (Cloudflare Dashboard -> Pages -> `kaldreth-preview` -> Settings -> Environment variables, or via `wrangler pages secret put`):

| Variable | Example Value |
| --- | --- |
| `OAUTH_GOOGLE_ISSUER` | `https://accounts.google.com` |
| `OAUTH_GITHUB_AUTH_URL` | `https://github.com/login/oauth/authorize` |
| `OAUTH_GITHUB_TOKEN_URL` | `https://github.com/login/oauth/access_token` |
| `OAUTH_GITHUB_USER_URL` | `https://api.github.com/user` |

## Security Properties

- **Authorization Code + PKCE (`S256`)** for both providers.
- **Single-use `state`** stored in D1 (10-minute TTL) AND bound to an `HttpOnly; SameSite=Lax` cookie to prevent login CSRF.
- **OIDC `nonce` & JWKS signature verification** (RS256/ES256) on Google ID tokens.
- **Server-side sessions** stored as SHA-256 hashes in D1; browser only holds an opaque `HttpOnly; Secure; SameSite=Lax` cookie.
- **Zero PII exposure:** Emails are never requested or stored; provider subject IDs are HMAC-SHA256 hashed with `SESSION_SECRET` and never returned in API responses.
