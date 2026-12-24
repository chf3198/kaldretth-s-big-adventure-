// Emergency offline Planescape deck: used when every cloud AI provider fails, is cooling down, or has no key,
// and for the instant first paint of lines that must never wait on a network round trip.
// Deck content: ./offline_deck.json (also built into public/assets/js/ai_offline.js by scripts/build_offline_deck.mjs).
import deckJson from "./offline_deck.json";

export interface AiCtx {
  levelOrder: number;
  levelTitle: string;
  companionId: string;
  companionIds: string[];
  event: string;
  bossId: string;
  bossName: string;
  trinketId: string;
  trinketName: string;
  mode: "rumor" | "ask";
  who: "keeper" | "companion";
  keeper: string;
  question: string;
  variant: number;
  enemyCount: number;
  chestCount: number;
  partyLevel: number;
  objective: string;
  namedMobName?: string;
  namedMobRole?: string;
  storyTag?: string;
  clueKind?: string;
  clueTarget?: string;
}

export const DECK = deckJson as unknown as {
  companions: Record<string, { name: string; title: string; voice: string; enter: string[]; low_hp: string[]; boss_open: string[]; boss_down: string[]; ask: string[] }>;
  maps: Record<string, string>;
  rumors: Array<{ maps: number[]; lines: string[] }>;
  taunts: Record<string, string[]>;
  riddles: Array<{ patron: string; text: string; options: string[]; answer: number; win: string; lose: string }>;
  bounties: Array<{ kind: string; title: string; text: string }>;
  relics: Record<string, string[]>;
  relicGeneric: string[];
  askTopics: Array<{ keys: string[]; lines: string[] }>;
  askGeneric: string[];
  askDeflect: string[];
};

export const BUFF_ITEMS = ["haste", "might", "ward"] as const;
export const BOSS_NAMES: Record<string, string> = {
  terista: "Terista", necromancer: "Necromancer of Gristral", ooze: "The Warehouse Ooze", otyugh: "The Sewer Otyugh",
  slaad: "The Red Slaad", hezrou: "The Hezrou", stalker: "The Invisible Stalker", husk: "Mother Husk",
};

export function hash32(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}
export function pick<T>(arr: T[], seed: string): T {
  return arr[hash32(seed) % arr.length];
}
export function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}
export function mapBlurb(order: number): string {
  return DECK.maps[String(clamp(Math.floor(order) || 1, 1, 28))] || "";
}
export function rumorPool(order: number): string[] {
  const o = clamp(Math.floor(order) || 1, 1, 28);
  const g = DECK.rumors.find((r) => r.maps.includes(o)) || DECK.rumors[0];
  return g.lines;
}
export function companionDef(id: string) {
  return DECK.companions[id] || DECK.companions.kaedryn;
}
export function cleanLine(s: string): string {
  return s.replace(/\{c\}/g, "").replace(/\s+/g, " ").trim();
}

/** Balanced, deterministic rewards. The AI can pick a reward *type*, never an amount. */
export function riddleReward(order: number, type: string, variant: number) {
  const o = clamp(Math.floor(order) || 1, 1, 28);
  const t = type === "xp" || type === "item" ? type : "coins";
  if (t === "xp") return { type: "xp", coins: 0, xp: 18 + 2 * o, item: null as string | null };
  if (t === "item") return { type: "item", coins: 0, xp: 0, item: BUFF_ITEMS[(o + variant) % BUFF_ITEMS.length] as string };
  return { type: "coins", coins: 12 + 2 * o, xp: 0, item: null as string | null };
}
export function bountyReward(order: number, variant: number) {
  const o = clamp(Math.floor(order) || 1, 1, 28);
  return { type: "bounty", coins: 10 + 2 * o, xp: 15 + 2 * o, item: BUFF_ITEMS[(o + variant) % BUFF_ITEMS.length] as string };
}
export function bountyTarget(objective: string, ctx: Pick<AiCtx, "enemyCount" | "chestCount">): number {
  if (objective === "chests") return clamp(Math.round((ctx.chestCount || 4) * 0.6), 1, 5);
  if (objective === "buffed_kills") return clamp(Math.round((ctx.enemyCount || 10) * 0.4), 2, 8);
  return clamp(Math.round((ctx.enemyCount || 10) * 0.6), 3, 14);
}
export const OBJECTIVES = ["kills", "chests", "buffed_kills"] as const;
export function objectiveFor(variant: number): string {
  return OBJECTIVES[Math.abs(variant) % OBJECTIVES.length];
}

function askLine(ctx: AiCtx): string {
  const q = ctx.question.toLowerCase();
  if (ctx.who === "companion") {
    const c = companionDef(ctx.companionId);
    return pick(c.ask, ctx.companionId + q);
  }
  for (const t of DECK.askTopics) if (t.keys.some((k) => q.includes(k))) return t.lines[0];
  return pick(DECK.askGeneric, q + ctx.levelOrder);
}

/** Never throws, never empty. Same shapes as live AI output (see ai_tasks.ts). */
export function offlineData(kind: string, ctx: AiCtx): Record<string, unknown> {
  const o = clamp(Math.floor(ctx.levelOrder) || 1, 1, 28);
  const v = Math.abs(ctx.variant | 0);
  switch (kind) {
    case "bark": {
      const c = companionDef(ctx.companionId);
      const lines = (c as unknown as Record<string, string[]>)[ctx.event] || c.enter;
      return { text: cleanLine(pick(lines, ctx.companionId + ctx.event + o + v)), speaker: c.name };
    }
    case "boss_taunt": {
      const lines = DECK.taunts[ctx.bossId] || DECK.taunts.terista;
      const c = ctx.companionId ? companionDef(ctx.companionId).name.split(" ")[0] : "Kaldreth";
      const line = pick(lines, ctx.bossId + ctx.companionId + v).replace(/\{c\}/g, c);
      return { text: line, speaker: ctx.bossName || BOSS_NAMES[ctx.bossId] || "The Boss" };
    }
    case "tavern_chat": {
      if (ctx.mode === "ask") {
        const speaker = ctx.who === "companion" ? companionDef(ctx.companionId).name : ctx.keeper || "Keeper";
        return { text: askLine(ctx), speaker };
      }
      return { text: pick(rumorPool(o), "rumor" + o + v), speaker: ctx.keeper || "Keeper" };
    }
    case "riddle": {
      const r0 = pick(DECK.riddles, "riddle" + o + v);
      const rot = hash32("rot" + o + v) % 3; // rotate options so the right answer is not always in the same slot
      const r = { ...r0, options: [0, 1, 2].map((i) => r0.options[(i + rot) % 3]), answer: (r0.answer - rot + 3) % 3 };
      const rewardType = (["coins", "xp", "item"] as const)[(o + v) % 3];
      return { patron: r.patron, text: r.text, options: r.options.slice(0, 3), answer: r.answer, win: r.win, lose: r.lose, reward: riddleReward(o, rewardType, v) };
    }
    case "bounty": {
      const obj = ctx.objective || objectiveFor(v);
      const pool = DECK.bounties.filter((b) => b.kind === obj);
      const b = pick(pool.length ? pool : DECK.bounties, "bounty" + o + v + obj);
      const n = bountyTarget(obj, ctx);
      return { title: b.title, text: b.text.replace(/\{n\}/g, String(n)), objective: obj, target: n, reward: bountyReward(o, v) };
    }
    case "named_mob": {
      const who = ctx.namedMobName || "Sigil Enforcer";
      const pool = [
        "Gristral's mark clings to that blade, berk — hand over the Godblade and die quick!",
        "The Cage remembers Navarith's last mortal. You won't leave this ward breathing.",
        "My ward, my toll, cutter — step past these stones and feed the Dustmen's carts.",
        "Word reached us from the Hive: a prime with a god-forged sword. Let's test its edge!",
        "You smell of dead worlds and borrowed luck. This alley is where your tale ends."
      ];
      return { text: pick(pool, who + o + v), speaker: who };
    }
    case "perception_clue": {
      const isSneaky = ctx.clueKind === "sneaky";
      const doorPool = [
        "Through the cracked jamb drifts wet iron-musk and the rhythmic scrape of steel on stone.",
        "You hear hushed breathing beyond the door, edged with sour tallow smoke and damp mortar.",
        "A draft carries grave-dust, stale ale, and the muffled click of boots shifting on cobbles.",
        "Faint ozone crackles past the lintel, mingled with sharp rat-musk and low chittering."
      ];
      const sneakyPool = [
        "Sharp copper-sweat hangs in the shadows — a boot-heel just shifted softly behind the stonework.",
        "You catch the faint tang of oiled leather and a held breath crouching just out of sight.",
        "A whisper of cloth brushes the alley grit; something smells of sulfur and watches your flank."
      ];
      const pool = isSneaky ? sneakyPool : doorPool;
      return { text: pick(pool, (ctx.clueTarget || "") + o + v), speaker: "Perception" };
    }
    case "relic_lore": {
      const pool = DECK.relics[ctx.trinketId] || DECK.relicGeneric;
      return { text: pick(pool, ctx.trinketId + v).trim() };
    }
    default:
      return { text: "The streets of Sigil are quiet for a moment." };
  }
}
export function deflectLine(ctx: AiCtx): Record<string, unknown> {
  const speaker = ctx.who === "companion" ? companionDef(ctx.companionId).name : ctx.keeper || "Keeper";
  return { text: pick(DECK.askDeflect, ctx.question), speaker };
}
