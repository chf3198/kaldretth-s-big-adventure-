import type { AiBounty, AiCampaignState, DifficultyId, Rpg5eState, SaveSnapshot, SaveSnapshotV2, ScoreSubmission } from "./types";

const DIFFICULTIES = new Set<DifficultyId>(["story", "standard", "planar"]);
const RPG_ID_RE = /^[a-z0-9_]{1,32}$/;

export function cleanDifficulty(raw: unknown): DifficultyId {
  return typeof raw === "string" && DIFFICULTIES.has(raw as DifficultyId) ? (raw as DifficultyId) : "standard";
}

export function cleanRpgState(raw: unknown): Rpg5eState {
  const out: Rpg5eState = { abilities: [], equippedAttacks: [], companionAbilities: {}, allCompanionsAtLevel: null };
  if (!raw || typeof raw !== "object") return out;
  const o = raw as Record<string, unknown>;
  if (Array.isArray(o.abilities)) {
    out.abilities = o.abilities.filter((x): x is string => typeof x === "string" && RPG_ID_RE.test(x)).slice(0, 10);
  }
  if (Array.isArray(o.equippedAttacks)) {
    out.equippedAttacks = [...new Set(o.equippedAttacks.filter((x): x is string => typeof x === "string" && RPG_ID_RE.test(x)))].slice(0, 3);
  }
  if (o.companionAbilities && typeof o.companionAbilities === "object") {
    for (const [cid, arr] of Object.entries(o.companionAbilities as Record<string, unknown>).slice(0, 10)) {
      if (!RPG_ID_RE.test(cid) || !Array.isArray(arr)) continue;
      const clean = [...new Set(arr.filter((x): x is string => typeof x === "string" && RPG_ID_RE.test(x)))].slice(0, 6);
      if (clean.length) out.companionAbilities[cid] = clean;
    }
  }
  if (typeof o.allCompanionsAtLevel === "number" && Number.isInteger(o.allCompanionsAtLevel) && o.allCompanionsAtLevel >= 1 && o.allCompanionsAtLevel <= 20) {
    out.allCompanionsAtLevel = o.allCompanionsAtLevel;
  }
  return out;
}

const AI_ITEMS = new Set(["haste", "might", "ward"]);
const AI_OBJECTIVES = new Set(["kills", "chests", "buffed_kills"]);
const LEVEL_ID_RE = /^[a-z0-9_-]{1,64}$/;
function aiInt(v: unknown, lo: number, hi: number): number | null {
  return typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi ? v : null;
}
/** Sanitize the optional AI campaign state (riddle outcomes + bounty). Old saves simply have none. */
export function cleanAiState(raw: unknown): AiCampaignState {
  const out: AiCampaignState = { riddles: {}, bountiesDone: {}, bounty: null };
  if (!raw || typeof raw !== "object") return out;
  const o = raw as Record<string, unknown>;
  if (o.riddles && typeof o.riddles === "object") {
    for (const [k, val] of Object.entries(o.riddles as Record<string, unknown>).slice(0, 60)) {
      if (LEVEL_ID_RE.test(k) && (val === "won" || val === "lost")) out.riddles[k] = val;
    }
  }
  if (o.bountiesDone && typeof o.bountiesDone === "object") {
    for (const [k, val] of Object.entries(o.bountiesDone as Record<string, unknown>).slice(0, 60)) {
      if (LEVEL_ID_RE.test(k) && val) out.bountiesDone[k] = 1;
    }
  }
  const b = o.bounty && typeof o.bounty === "object" ? (o.bounty as Record<string, unknown>) : null;
  if (b && typeof b.levelId === "string" && LEVEL_ID_RE.test(b.levelId) && typeof b.objective === "string" && AI_OBJECTIVES.has(b.objective)) {
    const target = aiInt(b.target, 1, 14);
    const progress = aiInt(b.progress, 0, 999);
    const rw = (b.reward && typeof b.reward === "object" ? b.reward : {}) as Record<string, unknown>;
    if (target !== null && progress !== null) {
      const bounty: AiBounty = {
        levelId: b.levelId,
        title: typeof b.title === "string" ? b.title.slice(0, 40) : "Bounty",
        text: typeof b.text === "string" ? b.text.slice(0, 200) : "",
        objective: b.objective as AiBounty["objective"],
        target,
        progress: Math.min(progress, target),
        done: b.done === true && progress >= target,
        reward: {
          coins: aiInt(rw.coins, 0, 150) ?? 0,
          xp: aiInt(rw.xp, 0, 200) ?? 0,
          item: typeof rw.item === "string" && AI_ITEMS.has(rw.item) ? rw.item : null,
        },
      };
      out.bounty = bounty;
    }
  }
  return out;
}

export const MAX_XP = 100_000;
export const MAX_GOLD = 50_000;
export const MAX_KILLS = 500;
export const MAX_LOOTED = 200;
export const MAX_HP = 40;
export const MAX_LEVELS = 50;

export function validateScoreSubmission(
  raw: unknown,
): { ok: true; data: ScoreSubmission } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") {
    return { ok: false, error: "Invalid JSON body" };
  }
  const obj = raw as Record<string, unknown>;
  const outcome = obj.outcome;
  if (outcome !== "won" && outcome !== "lost") {
    return { ok: false, error: "outcome must be 'won' or 'lost'" };
  }

  const gold = obj.gold;
  const kills = obj.kills;
  const looted = obj.looted;
  const hpRemaining = obj.hpRemaining;
  const durationSec = obj.durationSec;

  if (typeof kills !== "number" || !Number.isInteger(kills) || kills < 0 || kills > MAX_KILLS) {
    return { ok: false, error: "kills must be a valid integer" };
  }
  if (typeof looted !== "number" || !Number.isInteger(looted) || looted < 0 || looted > MAX_LOOTED) {
    return { ok: false, error: "looted must be a valid integer" };
  }
  if (typeof gold !== "number" || !Number.isInteger(gold) || gold < 0 || gold > MAX_GOLD) {
    return { ok: false, error: "gold must be a valid integer" };
  }
  if (typeof hpRemaining !== "number" || !Number.isInteger(hpRemaining) || hpRemaining < 0 || hpRemaining > MAX_HP) {
    return { ok: false, error: "hpRemaining must be a valid integer" };
  }
  if (typeof durationSec !== "number" || !Number.isFinite(durationSec) || durationSec < 5 || durationSec > 86400) {
    return { ok: false, error: "durationSec must be between 5 and 86400 seconds" };
  }

  const rawXp = obj.xp !== undefined ? obj.xp : kills * 18 + looted * 15 + (outcome === "won" ? 50 : 0);
  if (typeof rawXp !== "number" || !Number.isInteger(rawXp) || rawXp < 0 || rawXp > MAX_XP) {
    return { ok: false, error: "xp must be a valid integer" };
  }

  const rawLevel = obj.levelReached !== undefined ? obj.levelReached : 1;
  if (typeof rawLevel !== "number" || !Number.isInteger(rawLevel) || rawLevel < 1 || rawLevel > MAX_LEVELS) {
    return { ok: false, error: "levelReached must be a valid integer" };
  }

  if (outcome === "won" && hpRemaining <= 0) {
    return { ok: false, error: "A victory requires positive remaining health" };
  }
  if (outcome === "lost" && hpRemaining !== 0) {
    return { ok: false, error: "A defeat must have 0 remaining health" };
  }

  return {
    ok: true,
    data: {
      outcome,
      xp: rawXp,
      levelReached: rawLevel,
      gold,
      kills,
      looted,
      hpRemaining,
      durationSec: Math.round(durationSec * 100) / 100,
      difficulty: cleanDifficulty(obj.difficulty),
    },
  };
}

function cleanStrArr(v: unknown, maxLen: number): string[] {
  if (!Array.isArray(v)) return [];
  return v.filter((x): x is string => typeof x === "string" && x.length > 0 && x.length <= 64).slice(0, maxLen);
}

// Campaign bosses carry far more hp than regular enemies (JSON-authored, see docs/LEVEL_AUTHORING_GUIDE.md).
const MAX_ENEMY_HP = 300;

const COMP_ID_RE = /^[a-z0-9-]{1,24}$/;
function cleanCompHp(v: unknown): Record<string, [number, number]> {
  const out: Record<string, [number, number]> = {};
  if (!v || typeof v !== "object" || Array.isArray(v)) return out;
  for (const [id, val] of Object.entries(v as Record<string, unknown>).slice(0, 8)) {
    if (!COMP_ID_RE.test(id) || !Array.isArray(val)) continue;
    const hp = aiInt(val[0], 0, 99);
    const st = aiInt(val[1], 0, 3);
    if (hp === null) continue;
    out[id] = [hp, st ?? 0];
  }
  return out;
}

function cleanNumMap(v: unknown, maxKeys: number): Record<string, number> {
  const out: Record<string, number> = {};
  if (!v || typeof v !== "object") return out;
  const entries = Object.entries(v as Record<string, unknown>).slice(0, maxKeys);
  for (const [k, val] of entries) {
    if (k.length <= 64 && typeof val === "number" && Number.isInteger(val) && val >= 0 && val <= 999) {
      out[k] = val;
    }
  }
  return out;
}

export function validateSaveSnapshot(
  raw: unknown,
): { ok: true; data: SaveSnapshot } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") {
    return { ok: false, error: "Invalid save payload" };
  }
  const s = raw as Record<string, unknown>;
  if (s.version !== 1 && s.version !== 2) {
    return { ok: false, error: "Unsupported save version" };
  }
  if (typeof s.t !== "number" || !Number.isFinite(s.t) || s.t < 0 || s.t > 86400) {
    return { ok: false, error: "Invalid elapsed time" };
  }
  if (typeof s.active !== "boolean" || typeof s.low !== "boolean") {
    return { ok: false, error: "Invalid flags" };
  }

  const p = s.p as Record<string, unknown> | undefined;
  if (!p || typeof p !== "object") return { ok: false, error: "Missing player state" };
  if (
    typeof p.x !== "number" || !Number.isFinite(p.x) || p.x < 0 || p.x > 2048 ||
    typeof p.y !== "number" || !Number.isFinite(p.y) || p.y < 0 || p.y > 2048
  ) {
    return { ok: false, error: "Invalid player position" };
  }
  if (typeof p.hp !== "number" || !Number.isInteger(p.hp) || p.hp < 0 || p.hp > MAX_HP) {
    return { ok: false, error: "Invalid player HP" };
  }
  if (typeof p.cloth !== "number" || !Number.isInteger(p.cloth) || p.cloth < 0 || p.cloth > 99) {
    return { ok: false, error: "Invalid bandage count" };
  }
  if (typeof p.gold !== "number" || !Number.isInteger(p.gold) || p.gold < 0 || p.gold > MAX_GOLD) {
    return { ok: false, error: "Invalid coin count" };
  }
  if (typeof p.kills !== "number" || !Number.isInteger(p.kills) || p.kills < 0 || p.kills > MAX_KILLS) {
    return { ok: false, error: "Invalid kill count" };
  }
  if (typeof p.looted !== "number" || !Number.isInteger(p.looted) || p.looted < 0 || p.looted > MAX_LOOTED) {
    return { ok: false, error: "Invalid chest count" };
  }
  if (typeof p.angle !== "number" || !Number.isFinite(p.angle)) {
    return { ok: false, error: "Invalid player facing" };
  }
  const face = p.face === -1 ? -1 : 1;

  if (!Array.isArray(s.enemies) || s.enemies.length > 60) {
    return { ok: false, error: "Invalid enemies array" };
  }
  const cleanEnemies: SaveSnapshot["enemies"] = [];
  for (let i = 0; i < s.enemies.length; i++) {
    const e = s.enemies[i] as Record<string, unknown>;
    if (
      !e || typeof e !== "object" ||
      typeof e.type !== "string" || e.type.length === 0 || e.type.length > 40 ||
      typeof e.x !== "number" || !Number.isFinite(e.x) ||
      typeof e.y !== "number" || !Number.isFinite(e.y) ||
      typeof e.hp !== "number" || !Number.isInteger(e.hp) || e.hp < 0 || e.hp > MAX_ENEMY_HP
    ) {
      return { ok: false, error: `Invalid enemy at index ${i}` };
    }
    cleanEnemies.push({
      id: i,
      type: e.type,
      x: Math.round(e.x * 100) / 100,
      y: Math.round(e.y * 100) / 100,
      hp: e.hp,
      wake: Boolean(e.wake),
      face: e.face === -1 ? -1 : 1,
    });
  }

  if (!Array.isArray(s.boxes) || s.boxes.length > 40) {
    return { ok: false, error: "Invalid boxes array" };
  }
  const cleanBoxes = s.boxes.map((b) => ({ opened: Boolean((b as Record<string, unknown>)?.opened) }));

  if (!Array.isArray(s.supply) || s.supply.length > 40) {
    return { ok: false, error: "Invalid supply array" };
  }
  const cleanSupply = s.supply.map((sup) => ({ used: Boolean((sup as Record<string, unknown>)?.used) }));

  if (s.version === 1) {
    return {
      ok: true,
      data: {
        version: 1,
        t: Math.round(s.t * 100) / 100,
        active: s.active,
        low: s.low,
        p: {
          x: Math.round(p.x * 100) / 100,
          y: Math.round(p.y * 100) / 100,
          hp: p.hp,
          cloth: p.cloth,
          gold: p.gold,
          kills: p.kills,
          looted: p.looted,
          angle: Math.round(p.angle * 1000) / 1000,
          face,
        },
        enemies: cleanEnemies,
        boxes: cleanBoxes,
        supply: cleanSupply,
      },
    };
  }

  // Version 2: modular campaign save
  const levelId = typeof s.levelId === "string" && s.levelId.length > 0 && s.levelId.length <= 64 ? s.levelId : "01-hive-ward";
  const levelIndex = typeof s.levelIndex === "number" && Number.isInteger(s.levelIndex) && s.levelIndex >= 0 && s.levelIndex < MAX_LEVELS ? s.levelIndex : 0;
  const xp = typeof p.xp === "number" && Number.isInteger(p.xp) && p.xp >= 0 && p.xp <= MAX_XP ? p.xp : 0;
  const maxHp = typeof p.maxHp === "number" && Number.isInteger(p.maxHp) && p.maxHp >= 6 && p.maxHp <= MAX_HP ? p.maxHp : 12;

  const rawCamp = (s.campaign && typeof s.campaign === "object" ? s.campaign : {}) as Record<string, unknown>;
  const cleanTavern = (t: unknown) => {
    if (!t || typeof t !== "object") return null;
    const o = t as Record<string, unknown>;
    if (typeof o.id !== "string" || typeof o.name !== "string") return null;
    return {
      id: o.id.slice(0, 64),
      name: o.name.slice(0, 80),
      keeper: typeof o.keeper === "string" ? o.keeper.slice(0, 64) : "Keeper",
      flavor: typeof o.flavor === "string" ? o.flavor.slice(0, 240) : "",
      stock: cleanStrArr(o.stock, 20),
    };
  };
  const unlockedTaverns = Array.isArray(rawCamp.unlockedTaverns)
    ? rawCamp.unlockedTaverns.map(cleanTavern).filter((x): x is NonNullable<typeof x> => x !== null).slice(0, 40)
    : [];

  const cleanCampaign: SaveSnapshotV2["campaign"] = {
    version: 2,
    xp: typeof rawCamp.xp === "number" && Number.isInteger(rawCamp.xp) && rawCamp.xp >= 0 && rawCamp.xp <= MAX_XP ? rawCamp.xp : xp,
    partyLevel: typeof rawCamp.partyLevel === "number" && Number.isInteger(rawCamp.partyLevel) && rawCamp.partyLevel >= 1 && rawCamp.partyLevel <= 50 ? rawCamp.partyLevel : 1,
    coins: typeof rawCamp.coins === "number" && Number.isInteger(rawCamp.coins) && rawCamp.coins >= 0 && rawCamp.coins <= MAX_GOLD ? rawCamp.coins : p.gold,
    cloth: typeof rawCamp.cloth === "number" && Number.isInteger(rawCamp.cloth) && rawCamp.cloth >= 0 && rawCamp.cloth <= 99 ? rawCamp.cloth : p.cloth,
    currentLevelIndex: levelIndex,
    unlockedLevels: typeof rawCamp.unlockedLevels === "number" && Number.isInteger(rawCamp.unlockedLevels) && rawCamp.unlockedLevels >= 1 && rawCamp.unlockedLevels <= MAX_LEVELS ? rawCamp.unlockedLevels : 1,
    recruitedCompanions: cleanStrArr(rawCamp.recruitedCompanions, 16),
    activeCompanions: cleanStrArr(rawCamp.activeCompanions, 4),
    maxCompanionSlots: typeof rawCamp.maxCompanionSlots === "number" && Number.isInteger(rawCamp.maxCompanionSlots) && rawCamp.maxCompanionSlots >= 1 && rawCamp.maxCompanionSlots <= 3 ? rawCamp.maxCompanionSlots : 1,
    upgrades: cleanNumMap(rawCamp.upgrades, 30),
    trinkets: cleanNumMap(rawCamp.trinkets, 30),
    crownOfWhispers: Boolean(rawCamp.crownOfWhispers),
    portalKey: Boolean(rawCamp.portalKey),
    // Buff consumables (haste, might, ward...). Optional: saves from before the quick-action bar have none.
    items: cleanNumMap(rawCamp.items, 12),
    ai: cleanAiState(rawCamp.ai),
    difficulty: cleanDifficulty(rawCamp.difficulty),
    rpg: cleanRpgState(rawCamp.rpg),
    unlockedTaverns: unlockedTaverns.slice(0, 40),
    slot2Unlocked: rawCamp.slot2Unlocked === true,
    slot2Source: rawCamp.slot2Unlocked === true ? "rift" : null,
    latestTavern: cleanTavern(rawCamp.latestTavern) || (unlockedTaverns.length ? unlockedTaverns[unlockedTaverns.length - 1] : null),
    totalKills: typeof rawCamp.totalKills === "number" && Number.isInteger(rawCamp.totalKills) && rawCamp.totalKills >= 0 ? rawCamp.totalKills : p.kills,
    totalLooted: typeof rawCamp.totalLooted === "number" && Number.isInteger(rawCamp.totalLooted) && rawCamp.totalLooted >= 0 ? rawCamp.totalLooted : p.looted,
    totalTime: typeof rawCamp.totalTime === "number" && Number.isFinite(rawCamp.totalTime) && rawCamp.totalTime >= 0 ? Math.round(rawCamp.totalTime * 100) / 100 : Math.round(s.t * 100) / 100,
    completedLevels: cleanStrArr(rawCamp.completedLevels, 50),
    // mod17: companion / SecUnit vitals {id: [hp, state]}. Optional: older saves have none (companions start at full HP).
    compHp: cleanCompHp(rawCamp.compHp),
  };

  return {
    ok: true,
    data: {
      version: 2,
      levelId,
      levelIndex,
      t: Math.round(s.t * 100) / 100,
      active: s.active,
      low: s.low,
      campaign: cleanCampaign,
      p: {
        x: Math.round(p.x * 100) / 100,
        y: Math.round(p.y * 100) / 100,
        hp: p.hp,
        maxHp,
        cloth: p.cloth,
        gold: p.gold,
        xp,
        kills: p.kills,
        looted: p.looted,
        angle: Math.round(p.angle * 1000) / 1000,
        face,
        // mod19: Kaldreth downed at 0 HP (optional; older saves have none).
        downed: p.downed === true && p.hp === 0,
        dsS: aiInt(p.dsS, 0, 2) ?? 0,
        dsF: aiInt(p.dsF, 0, 2) ?? 0,
      },
      enemies: cleanEnemies,
      boxes: cleanBoxes,
      supply: cleanSupply,
      openedDoors: cleanStrArr(s.openedDoors, 20),
    },
  };
}
