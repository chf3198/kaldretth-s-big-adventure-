# Kaldreth's Big Adventure — Cloudflare Pages Edition

An original 16-bit action adventure in the Hive Ward of Sigil by Jamie "JJ" Haas, packaged on this fork for Cloudflare Pages (free tier) with separate web assets, OAuth/OIDC sign-in, per-user cloud saves, and a server-validated high-score leaderboard.

> **Offline single-file game preserved:** `Kaldreths-Big-Adventure.html` at the repository root is kept completely untouched so anyone can still download and play offline without a server.

## Project Layout

```
Kaldreths-Big-Adventure.html   # Original self-contained offline build (unchanged)
public/
  index.html                   # Web entry point (strict CSP, zero inline JS/CSS)
  _headers                     # Strict Content-Security-Policy & security headers
  assets/
    css/game.css               # Original game styles (external fonts)
    css/cloud.css              # Account, cloud save, and leaderboard UI styles
    fonts/                     # Extracted Hive TrueType fonts (400 & 700)
    img/                       # Extracted cover.png, hive-ward.png, favicon.png
    js/                        # Modularized game scripts + cloud.js
functions/
  _lib/                        # Crypto/OIDC JWT verification, auth, validation, rate limiting
  api/
    health.ts                  # GET /api/health
    auth/                      # providers, login, callback/[provider], me, logout
    save.ts                    # GET / PUT / DELETE /api/save
    leaderboard.ts             # GET / POST /api/leaderboard
migrations/
  0001_init.sql                # Cloudflare D1 schema
docs/
  OAUTH_SETUP.md               # Step-by-step Google & GitHub OAuth setup
```

## Features

- **Guest Play Always Works:** Players can jump straight into the Hive Ward without signing in.
- **Industry-Standard OAuth / OIDC Sign-In:** Supports **Google (OpenID Connect)**, **GitHub (OAuth 2.0)**, and **Discord (OAuth 2.0)** using Authorization Code + PKCE (`S256`), single-use `state` bound to an `HttpOnly` cookie, OIDC `nonce` + JWKS signature verification, and server-side sessions in Cloudflare D1 with `HttpOnly; Secure; SameSite=Lax` cookies.
- **Privacy by Design:** Minimal scopes (`openid profile` / `read:user` / `identify`). Email addresses are never requested or stored, and provider subject IDs are HMAC-hashed server-side and never exposed publicly.
- **Per-User Cloud Saves:** Signed-in players can save mid-run from the Pause menu and click **Continue Adventure** on the title screen to resume right where they left off.
- **Validated High-Score Leaderboard:** Ranks each player's best run (Victory -> Gold -> Kills -> Chests -> Fastest Time -> HP Remaining). The server enforces all game rules (max gold `138`, `9` enemies, `5` chests, gold bounds matching kill/chest counts, win/loss HP invariants, minimum run time) plus D1 rate limiting.
- **Buff Consumables and Quick Actions:** Bandage plus Haste, Might and Ward buffs live in a saved inventory (local and cloud) and a retro quick-action bar (keys 1-4 or tap). Nothing is ever auto-consumed. Stats and drop pools are config in `manifest.json`.
- **Campaign Boss Maps:** Eight arc-ending maps open with a journal-based cut-scene and a telegraphed, multi-phase boss fight, all declared in level JSON (see `docs/LEVEL_AUTHORING_GUIDE.md`).
- **Future-Proof Config:** No hardcoded OAuth client IDs, provider endpoints, issuer URLs, or Cloudflare account IDs. Google uses OIDC Discovery (`/.well-known/openid-configuration`).

## Local Development

```bash
npm install
cp .dev.vars.example .dev.vars
npm run db:migrate:local
npm run dev
```

Then open `http://127.0.0.1:8788`. See [`docs/OAUTH_SETUP.md`](docs/OAUTH_SETUP.md) for configuring Google and GitHub OAuth apps.

## Deploying to Cloudflare Pages (Free Tier)

1. Create a D1 database:
   `npx wrangler d1 create kaldreth-preview-db`
2. Put the returned `database_id` into `wrangler.jsonc` and apply migrations:
   `npm run db:migrate:remote`
3. Deploy the Pages project:
   `npm run deploy`
4. Set OAuth environment variables and secrets (see `docs/OAUTH_SETUP.md`).


## AI features (v6)
Companion barks, boss taunts, tavern Talk/Rumors, Planar Riddle, Bounty Board and relic lore run on a free multi-provider AI failover with an offline Planescape deck. See docs/AI_FAILOVER.md.
