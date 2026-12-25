export interface Env {
  DB: D1Database;
  /** Cloudflare Workers AI binding (wrangler.jsonc "ai"). D1 ai_providers.secret_env names it. */
  AI?: Ai;
  // AI provider keys: Pages secrets whose NAMES live in D1 ai_providers.secret_env (never values)
  GEMINI_API_KEY?: string;
  OPENROUTER_API_KEY?: string;
  NVIDIA_API_KEY?: string;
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

export type DifficultyId = "story" | "standard" | "planar";

export interface Rpg5eState {
  abilities: string[];
  equippedAttacks: string[];
  companionAbilities: Record<string, string[]>;
  allCompanionsAtLevel: number | null;
}

export interface ScoreSubmission {
  difficulty?: DifficultyId;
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

export interface AiBounty {
  levelId: string;
  title: string;
  text: string;
  objective: "kills" | "chests" | "buffed_kills";
  target: number;
  progress: number;
  done: boolean;
  reward: { coins: number; xp: number; item: string | null };
}
export interface AiCampaignState {
  /** levelId -> outcome of that map's one planar riddle */
  riddles: Record<string, "won" | "lost">;
  /** levelId -> 1 once that map's bounty reward was claimed */
  bountiesDone: Record<string, number>;
  bounty: AiBounty | null;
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
    crownOfWhispers?: boolean;
    portalKey?: boolean;
    /** Buff consumable stacks (haste, might, ward...). Missing on saves made before the quick-action bar. */
    items?: Record<string, number>;
    /** AI side-systems (riddle outcomes, bounty progress). Optional: saves from before the AI update have none. */
    ai?: AiCampaignState;
    difficulty?: DifficultyId;
    rpg?: Rpg5eState;
    unlockedTaverns: Array<{ id: string; name: string; keeper: string; flavor: string; stock: string[] }>;
    slot2Unlocked?: boolean;
    slot2Source?: string | null;
    latestTavern: { id: string; name: string; keeper: string; flavor: string; stock: string[] } | null;
    totalKills: number;
    totalLooted: number;
    totalTime: number;
    completedLevels: string[];
    /** mod17 companion / SecUnit vitals {id: [hp, state]}. Optional on older saves. */
    compHp?: Record<string, [number, number]>;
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
    /** mod19: Kaldreth downed at 0 HP awaiting companion rescue. */
    downed?: boolean;
    dsS?: number;
    dsF?: number;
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
  /** mod25: IDs of opened sight-blocking dungeon doors on the current map. */
  openedDoors?: string[];
}

export type SaveSnapshot = SaveSnapshotV1 | SaveSnapshotV2;
