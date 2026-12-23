export interface Env {
  DB: D1Database;
  SESSION_SECRET?: string;

  // Google OIDC (configured via Pages env vars / secrets — never hardcoded)
  OAUTH_GOOGLE_ISSUER?: string;
  OAUTH_GOOGLE_CLIENT_ID?: string;
  OAUTH_GOOGLE_CLIENT_SECRET?: string;

  // GitHub OAuth 2.0 (configured via Pages env vars / secrets — never hardcoded)
  OAUTH_GITHUB_AUTH_URL?: string;
  OAUTH_GITHUB_TOKEN_URL?: string;
  OAUTH_GITHUB_USER_URL?: string;
  OAUTH_GITHUB_CLIENT_ID?: string;
  OAUTH_GITHUB_CLIENT_SECRET?: string;

  // Discord OAuth 2.0 (configured via Pages env vars / secrets — never hardcoded)
  OAUTH_DISCORD_AUTH_URL?: string;
  OAUTH_DISCORD_TOKEN_URL?: string;
  OAUTH_DISCORD_USER_URL?: string;
  OAUTH_DISCORD_AVATAR_BASE_URL?: string;
  OAUTH_DISCORD_CLIENT_ID?: string;
  OAUTH_DISCORD_CLIENT_SECRET?: string;
}

export type OAuthProviderId = "google" | "github" | "discord";
export type ProviderId = OAuthProviderId | "password";

export interface PublicUser {
  id: string;
  displayName: string;
  avatarUrl: string | null;
  provider: ProviderId;
}

export interface ScoreSubmission {
  outcome: "won" | "lost";
  xp: number;
  levelReached: number;
  gold: number;
  kills: number;
  looted: number;
  hpRemaining: number;
  durationSec: number;
}

export interface SaveSnapshotV1 {
  version: 1;
  t: number;
  active: boolean;
  low: boolean;
  p: {
    x: number;
    y: number;
    hp: number;
    cloth: number;
    gold: number;
    kills: number;
    looted: number;
    angle: number;
    face: number;
  };
  enemies: Array<{
    id: number;
    type: string;
    x: number;
    y: number;
    hp: number;
    wake: boolean;
    face: number;
  }>;
  boxes: Array<{ opened: boolean }>;
  supply: Array<{ used: boolean }>;
}

export interface SaveSnapshotV2 {
  version: 2;
  levelId: string;
  levelIndex: number;
  t: number;
  active: boolean;
  low: boolean;
  campaign: {
    version: number;
    xp: number;
    partyLevel: number;
    coins: number;
    cloth: number;
    currentLevelIndex: number;
    unlockedLevels: number;
    recruitedCompanions: string[];
    activeCompanions: string[];
    maxCompanionSlots: number;
    upgrades: Record<string, number>;
    trinkets: Record<string, number>;
    /** Buff consumable stacks (haste, might, ward...). Missing on saves made before the quick-action bar. */
    items?: Record<string, number>;
    unlockedTaverns: Array<{ id: string; name: string; keeper: string; flavor: string; stock: string[] }>;
    slot2Unlocked?: boolean;
    slot2Source?: string | null;
    latestTavern: { id: string; name: string; keeper: string; flavor: string; stock: string[] } | null;
    totalKills: number;
    totalLooted: number;
    totalTime: number;
    completedLevels: string[];
  };
  p: {
    x: number;
    y: number;
    hp: number;
    maxHp: number;
    cloth: number;
    gold: number;
    xp: number;
    kills: number;
    looted: number;
    angle: number;
    face: number;
  };
  enemies: Array<{
    id: number;
    type: string;
    x: number;
    y: number;
    hp: number;
    wake: boolean;
    face: number;
  }>;
  boxes: Array<{ opened: boolean }>;
  supply: Array<{ used: boolean }>;
}

export type SaveSnapshot = SaveSnapshotV1 | SaveSnapshotV2;
