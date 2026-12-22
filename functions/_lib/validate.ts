import type { SaveSnapshot, ScoreSubmission } from "./types";

// Exact game constants from ward.js (Kaldreth's Big Adventure)
const ENEMY_WORTHS_ASC = [3, 3, 3, 4, 4, 4, 6, 6, 6]; // 3 rats, 3 toughs, 3 imps = 39 max
const CHEST_GOLD_ASC = [13, 18, 19, 23, 26]; // 5 chests = 99 max
export const MAX_GOLD = 138;
export const MAX_KILLS = 9;
export const MAX_LOOTED = 5;
export const MAX_HP = 12;
export const MAX_BANDAGES = 10;

function sumFirst(arr: number[], n: number): number {
  let s = 0;
  for (let i = 0; i < n; i++) s += arr[i];
  return s;
}

function sumLast(arr: number[], n: number): number {
  let s = 0;
  for (let i = arr.length - n; i < arr.length; i++) s += arr[i];
  return s;
}

export function goldBounds(kills: number, looted: number): { min: number; max: number } {
  return {
    min: sumFirst(ENEMY_WORTHS_ASC, kills) + sumFirst(CHEST_GOLD_ASC, looted),
    max: sumLast(ENEMY_WORTHS_ASC, kills) + sumLast(CHEST_GOLD_ASC, looted),
  };
}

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
    return { ok: false, error: "kills must be an integer between 0 and 9" };
  }
  if (typeof looted !== "number" || !Number.isInteger(looted) || looted < 0 || looted > MAX_LOOTED) {
    return { ok: false, error: "looted must be an integer between 0 and 5" };
  }
  if (typeof gold !== "number" || !Number.isInteger(gold) || gold < 0 || gold > MAX_GOLD) {
    return { ok: false, error: "gold must be an integer between 0 and 138" };
  }
  if (
    typeof hpRemaining !== "number" ||
    !Number.isInteger(hpRemaining) ||
    hpRemaining < 0 ||
    hpRemaining > MAX_HP
  ) {
    return { ok: false, error: "hpRemaining must be an integer between 0 and 12" };
  }
  if (
    typeof durationSec !== "number" ||
    !Number.isFinite(durationSec) ||
    durationSec < 5 ||
    durationSec > 7200
  ) {
    return { ok: false, error: "durationSec must be between 5 and 7200 seconds" };
  }

  if (outcome === "won") {
    if (kills !== MAX_KILLS || looted !== MAX_LOOTED || gold !== MAX_GOLD) {
      return { ok: false, error: "A victory requires all 9 enemies defeated, all 5 chests opened, and 138 gold" };
    }
    if (hpRemaining <= 0) {
      return { ok: false, error: "A victory requires positive remaining health" };
    }
  } else {
    if (hpRemaining !== 0) {
      return { ok: false, error: "A defeat must have 0 remaining health" };
    }
  }

  const bounds = goldBounds(kills, looted);
  if (gold < bounds.min || gold > bounds.max) {
    return {
      ok: false,
      error: `gold (${gold}) is outside the valid range [${bounds.min}, ${bounds.max}] for ${kills} kills and ${looted} chests`,
    };
  }

  return {
    ok: true,
    data: {
      outcome,
      gold,
      kills,
      looted,
      hpRemaining,
      durationSec: Math.round(durationSec * 100) / 100,
    },
  };
}

const EXPECTED_ENEMY_TYPES: Array<"tough" | "rat" | "imp"> = [
  "tough",
  "rat",
  "imp",
  "tough",
  "rat",
  "imp",
  "rat",
  "tough",
  "imp",
];
const ENEMY_MAX_HP: Record<"tough" | "rat" | "imp", number> = { tough: 3, rat: 2, imp: 3 };
const ENEMY_WORTH: Record<"tough" | "rat" | "imp", number> = { tough: 4, rat: 3, imp: 6 };
const BOX_GOLD = [13, 26, 19, 23, 18];

export function validateSaveSnapshot(
  raw: unknown,
): { ok: true; data: SaveSnapshot } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") {
    return { ok: false, error: "Invalid save payload" };
  }
  const s = raw as Record<string, unknown>;
  if (s.version !== 1) {
    return { ok: false, error: "Unsupported save version" };
  }
  if (typeof s.t !== "number" || !Number.isFinite(s.t) || s.t < 0 || s.t > 7200) {
    return { ok: false, error: "Invalid elapsed time" };
  }
  if (typeof s.active !== "boolean" || typeof s.low !== "boolean") {
    return { ok: false, error: "Invalid flags" };
  }

  const p = s.p as Record<string, unknown> | undefined;
  if (!p || typeof p !== "object") return { ok: false, error: "Missing player state" };

  if (
    typeof p.x !== "number" || !Number.isFinite(p.x) || p.x < 93 || p.x > 1441 ||
    typeof p.y !== "number" || !Number.isFinite(p.y) || p.y < 137 || p.y > 866
  ) {
    return { ok: false, error: "Player position out of bounds" };
  }
  if (typeof p.hp !== "number" || !Number.isInteger(p.hp) || p.hp < 1 || p.hp > MAX_HP) {
    return { ok: false, error: "Invalid player HP" };
  }
  if (typeof p.cloth !== "number" || !Number.isInteger(p.cloth) || p.cloth < 0 || p.cloth > MAX_BANDAGES) {
    return { ok: false, error: "Invalid bandage count" };
  }
  if (typeof p.gold !== "number" || !Number.isInteger(p.gold) || p.gold < 0 || p.gold > MAX_GOLD) {
    return { ok: false, error: "Invalid gold" };
  }
  if (typeof p.kills !== "number" || !Number.isInteger(p.kills) || p.kills < 0 || p.kills > MAX_KILLS) {
    return { ok: false, error: "Invalid kills" };
  }
  if (typeof p.looted !== "number" || !Number.isInteger(p.looted) || p.looted < 0 || p.looted > MAX_LOOTED) {
    return { ok: false, error: "Invalid looted count" };
  }
  if (typeof p.angle !== "number" || !Number.isFinite(p.angle)) {
    return { ok: false, error: "Invalid player angle" };
  }
  const face = p.face === -1 ? -1 : 1;

  if (!Array.isArray(s.enemies) || s.enemies.length !== 9) {
    return { ok: false, error: "Save must contain 9 enemies" };
  }
  let deadCount = 0;
  let expectedGold = 0;
  const cleanEnemies: SaveSnapshot["enemies"] = [];
  for (let i = 0; i < 9; i++) {
    const e = s.enemies[i] as Record<string, unknown>;
    const expectedType = EXPECTED_ENEMY_TYPES[i];
    if (!e || typeof e !== "object" || e.id !== i || e.type !== expectedType) {
      return { ok: false, error: `Invalid enemy at index ${i}` };
    }
    if (
      typeof e.x !== "number" || !Number.isFinite(e.x) || e.x < 93 || e.x > 1441 ||
      typeof e.y !== "number" || !Number.isFinite(e.y) || e.y < 137 || e.y > 866
    ) {
      return { ok: false, error: `Enemy ${i} position out of bounds` };
    }
    const maxHp = ENEMY_MAX_HP[expectedType];
    if (typeof e.hp !== "number" || !Number.isInteger(e.hp) || e.hp < 0 || e.hp > maxHp) {
      return { ok: false, error: `Enemy ${i} HP invalid` };
    }
    if (e.hp === 0) {
      deadCount++;
      expectedGold += ENEMY_WORTH[expectedType];
    }
    cleanEnemies.push({
      id: i,
      type: expectedType,
      x: Math.round(e.x * 100) / 100,
      y: Math.round(e.y * 100) / 100,
      hp: e.hp,
      wake: Boolean(e.wake),
      face: e.face === -1 ? -1 : 1,
    });
  }

  if (!Array.isArray(s.boxes) || s.boxes.length !== 5) {
    return { ok: false, error: "Save must contain 5 chests" };
  }
  let openedCount = 0;
  const cleanBoxes: SaveSnapshot["boxes"] = [];
  for (let i = 0; i < 5; i++) {
    const b = s.boxes[i] as Record<string, unknown>;
    if (!b || typeof b !== "object" || typeof b.opened !== "boolean") {
      return { ok: false, error: `Invalid chest at index ${i}` };
    }
    if (b.opened) {
      openedCount++;
      expectedGold += BOX_GOLD[i];
    }
    cleanBoxes.push({ opened: b.opened });
  }

  if (!Array.isArray(s.supply) || s.supply.length !== 4) {
    return { ok: false, error: "Save must contain 4 supply bandages" };
  }
  const cleanSupply: SaveSnapshot["supply"] = [];
  for (let i = 0; i < 4; i++) {
    const sup = s.supply[i] as Record<string, unknown>;
    if (!sup || typeof sup !== "object" || typeof sup.used !== "boolean") {
      return { ok: false, error: `Invalid supply at index ${i}` };
    }
    cleanSupply.push({ used: sup.used });
  }

  if (p.kills !== deadCount || p.looted !== openedCount || p.gold !== expectedGold) {
    return { ok: false, error: "Save totals do not match defeated enemies and opened chests" };
  }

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
