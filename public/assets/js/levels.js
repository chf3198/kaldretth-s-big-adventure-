'use strict';
const Levels = (() => {
  const ASSET_V = 'mod9';
  const LOCAL_KEY = 'kaldreth_campaign_v3';
  let manifest = null;
  const levelCache = new Map();

  async function loadManifest() {
    if (manifest) return manifest;
    const res = await fetch('/assets/levels/manifest.json?v=' + ASSET_V, { credentials: 'same-origin' });
    if (!res.ok) throw new Error('Could not load level manifest (' + res.status + ')');
    manifest = await res.json();
    return manifest;
  }

  async function loadLevel(indexOrId) {
    const m = await loadManifest();
    let entry = null;
    if (typeof indexOrId === 'number') {
      entry = m.levels[Math.max(0, Math.min(m.levels.length - 1, indexOrId))];
    } else {
      entry = m.levels.find((l) => l.id === indexOrId) || m.levels[0];
    }
    if (!entry) throw new Error('Unknown level: ' + indexOrId);
    if (levelCache.has(entry.id)) return levelCache.get(entry.id);
    const res = await fetch(entry.file + '?v=' + ASSET_V, { credentials: 'same-origin' });
    if (!res.ok) throw new Error('Could not load level ' + entry.id);
    const data = await res.json();
    levelCache.set(entry.id, data);
    return data;
  }

  function getManifest() {
    return manifest;
  }

  function getPartyLevel(xp) {
    const thresholds = (manifest && manifest.levelThresholds) || [0, 120, 280, 500, 780, 1120, 1520, 2000];
    let lv = 1;
    for (let i = 1; i < thresholds.length; i++) {
      if (xp >= thresholds[i]) lv = i + 1;
    }
    return lv;
  }

  function getNextLevelXp(xp) {
    const thresholds = (manifest && manifest.levelThresholds) || [0, 120, 280, 500, 780, 1120, 1520, 2000];
    for (let i = 1; i < thresholds.length; i++) {
      if (xp < thresholds[i]) return thresholds[i];
    }
    return null;
  }

  function getCompanionDef(id) {
    if (!manifest || !manifest.companions) return null;
    return manifest.companions.find((c) => c.id === id) || null;
  }

  function getEnemyDef(levelData, type) {
    const base = (manifest && manifest.enemyArchetypes && manifest.enemyArchetypes[type]) ||
      (manifest && manifest.enemyArchetypes && manifest.enemyArchetypes.tough) ||
      { name: 'Foe', sprite: 'tough', style: 'melee', hp: 3, range: 49, aggro: 196, spd: 57, reload: 1.24, cast: 0.53, power: 2, r: 12, worth: 4, xp: 18 };
    const override = levelData && levelData.enemyTypes && levelData.enemyTypes[type];
    return override ? Object.assign({}, base, override) : Object.assign({}, base);
  }

  function createFreshCampaign() {
    return {
      version: 2,
      xp: 0,
      partyLevel: 1,
      coins: 0,
      cloth: 1,
      items: {},
      currentLevelIndex: 0,
      unlockedLevels: 1,
      recruitedCompanions: [],
      activeCompanions: [],
      maxCompanionSlots: 1,
      upgrades: {},
      trinkets: {},
      crownOfWhispers: false,
      portalKey: false,
      ai: { riddles: {}, bountiesDone: {}, bounty: null },
      difficulty: 'standard',
      rpg: { abilities: [], equippedAttacks: [], companionAbilities: {}, allCompanionsAtLevel: null },
      unlockedTaverns: [],
      latestTavern: null,
      totalKills: 0,
      totalLooted: 0,
      totalTime: 0,
      completedLevels: []
    };
  }

  // Saves made before the 28-map campaign used the old 4-level ids/indices.
  function migrateLegacy(raw) {
    const legacy = manifest && manifest.legacyLevelIds;
    if (!raw || typeof raw !== 'object' || !legacy || !manifest.levels) return raw;
    const ids = manifest.levels.map((l) => l.id);
    const out = Object.assign({}, raw);
    if (Array.isArray(out.completedLevels)) {
      out.completedLevels = out.completedLevels.map((id) => legacy[id] || id);
      const orders = out.completedLevels.map((id) => ids.indexOf(id) + 1).filter((n) => n > 0);
      if (orders.length) out.unlockedLevels = Math.max(Number(out.unlockedLevels) || 1, Math.min(ids.length, Math.max.apply(null, orders) + 1));
    }
    return out;
  }

  function migrateLegacySnapshotLevel(parsed) {
    const c = parsed.campaign;
    const legacy = manifest && manifest.legacyLevelIds;
    const snap = parsed.snapshot;
    if (!c || !legacy || !snap || !snap.levelId || !legacy[snap.levelId] || !manifest.levels) return c;
    const idx = manifest.levels.findIndex((l) => l.id === legacy[snap.levelId]);
    if (idx < 0) return c;
    return Object.assign({}, c, { currentLevelIndex: idx });
  }

  function legacyLevelIndex(snap) {
    const legacy = manifest && manifest.legacyLevelIds;
    if (!snap || !legacy || !manifest.levels) return null;
    const id = snap.levelId && legacy[snap.levelId];
    if (!id) return null;
    const idx = manifest.levels.findIndex((l) => l.id === id);
    return idx < 0 ? null : idx;
  }

  function maxStack() {
    return (manifest && manifest.consumableRules && manifest.consumableRules.maxStack) || 99;
  }

  function cleanItems(raw) {
    const out = {};
    if (!raw || typeof raw !== 'object') return out;
    const defs = (manifest && manifest.consumables) || {};
    for (const [id, n] of Object.entries(raw)) {
      if (id === 'bandage' || (Object.keys(defs).length && !defs[id])) continue;
      const v = Math.max(0, Math.min(maxStack(), Math.floor(Number(n) || 0)));
      if (v > 0) out[id] = v;
    }
    return out;
  }

  // Quick-action consumables sorted by slot (1-4): bandage, then the buffs.
  function getConsumables() {
    const defs = (manifest && manifest.consumables) || {};
    return Object.entries(defs).map(([id, d]) => Object.assign({ id }, d)).sort((a, b) => a.slot - b.slot);
  }

  function getItemCount(campaign, id) {
    return id === 'bandage' ? (campaign.cloth || 0) : ((campaign.items && campaign.items[id]) || 0);
  }

  function normalizeCampaign(rawInput) {
    const c = createFreshCampaign();
    const raw = migrateLegacy(rawInput);
    if (!raw || typeof raw !== 'object') return c;
    c.xp = Math.max(0, Math.floor(Number(raw.xp) || 0));
    c.partyLevel = getPartyLevel(c.xp);
    c.difficulty = (raw && (raw.difficulty === 'story' || raw.difficulty === 'standard' || raw.difficulty === 'planar')) ? raw.difficulty : 'standard';
    const rr = raw && raw.rpg && typeof raw.rpg === 'object' ? raw.rpg : {};
    c.rpg = {
      abilities: Array.isArray(rr.abilities) ? rr.abilities.slice(0, 10) : [],
      equippedAttacks: Array.isArray(rr.equippedAttacks) ? rr.equippedAttacks.slice(0, 3) : [],
      companionAbilities: rr.companionAbilities && typeof rr.companionAbilities === 'object' ? Object.assign({}, rr.companionAbilities) : {},
      allCompanionsAtLevel: typeof rr.allCompanionsAtLevel === 'number' ? rr.allCompanionsAtLevel : null
    };
    c.coins = Math.max(0, Math.floor(Number(raw.coins) || 0));
    c.cloth = Math.max(0, Math.floor(Number(raw.cloth ?? 1)));
    // Buff consumables (backward compatible: older saves have no 'items' and start empty). Bandages stay in 'cloth'.
    c.items = cleanItems(raw.items);
    c.currentLevelIndex = Math.max(0, Math.floor(Number(raw.currentLevelIndex) || 0));
    c.unlockedLevels = Math.max(1, Math.floor(Number(raw.unlockedLevels) || 1));
    c.recruitedCompanions = Array.isArray(raw.recruitedCompanions) ? [...new Set(raw.recruitedCompanions.filter(Boolean))] : [];
    // The 2nd companion slot is earned ONLY through the Map 17+ planar rift encounter.
    c.slot2Unlocked = raw.slot2Unlocked === true || (Number(raw.maxCompanionSlots) >= 2 && raw.slot2Unlocked !== false && raw.slot2Source === 'rift');
    c.maxCompanionSlots = c.slot2Unlocked ? 2 : 1;
    // Companions join in journal order; keep the recruited list in that order.
    const order = (manifest && manifest.companions ? manifest.companions.map((x) => x.id) : []);
    c.recruitedCompanions = c.recruitedCompanions.filter((id) => !order.length || order.includes(id))
      .sort((a, b) => order.indexOf(a) - order.indexOf(b));
    const active = Array.isArray(raw.activeCompanions)
      ? raw.activeCompanions.filter((id) => c.recruitedCompanions.includes(id))
      : [];
    c.activeCompanions = [...new Set(active)].slice(0, c.maxCompanionSlots);
    if (!c.activeCompanions.length && c.recruitedCompanions.length) {
      c.activeCompanions.push(c.recruitedCompanions[0]);
    }
    c.upgrades = raw.upgrades && typeof raw.upgrades === 'object' ? Object.assign({}, raw.upgrades) : {};
    c.trinkets = raw.trinkets && typeof raw.trinkets === 'object' ? Object.assign({}, raw.trinkets) : {};
    c.ai = cleanAi(raw.ai);
    c.unlockedTaverns = Array.isArray(raw.unlockedTaverns) ? raw.unlockedTaverns.slice() : [];
    c.latestTavern = raw.latestTavern || (c.unlockedTaverns.length ? c.unlockedTaverns[c.unlockedTaverns.length - 1] : null);
    c.totalKills = Math.max(0, Math.floor(Number(raw.totalKills) || 0));
    c.totalLooted = Math.max(0, Math.floor(Number(raw.totalLooted) || 0));
    c.totalTime = Math.max(0, Number(raw.totalTime) || 0);
    c.completedLevels = Array.isArray(raw.completedLevels) ? [...new Set(raw.completedLevels)] : [];
    // mod17: companion / SecUnit vitals {id: [hp, state]} (state 0 up, 1 downed, 2 stabilized, 3 critical). Older saves have none = full HP.
    c.compHp = {};
    if (raw.compHp && typeof raw.compHp === 'object') {
      for (const [id, v] of Object.entries(raw.compHp).slice(0, 8)) {
        if (!/^[a-z0-9-]{1,24}$/.test(id) || !Array.isArray(v)) continue;
        const hp = Math.max(0, Math.min(99, Math.floor(Number(v[0]) || 0)));
        const st = [0, 1, 2, 3].includes(v[1]) ? v[1] : 0;
        c.compHp[id] = [hp, st];
      }
    }
    return c;
  }

  // AI side-systems (riddle outcomes + bounty). Optional: saves from before the AI update simply have none.
  function cleanAi(raw) {
    const out = { riddles: {}, bountiesDone: {}, bounty: null };
    if (!raw || typeof raw !== 'object') return out;
    const idOk = (k) => /^[a-z0-9_-]{1,64}$/.test(k);
    if (raw.riddles && typeof raw.riddles === 'object') {
      for (const [k, v] of Object.entries(raw.riddles)) if (idOk(k) && (v === 'won' || v === 'lost')) out.riddles[k] = v;
    }
    if (raw.bountiesDone && typeof raw.bountiesDone === 'object') {
      for (const [k, v] of Object.entries(raw.bountiesDone)) if (idOk(k) && v) out.bountiesDone[k] = 1;
    }
    const b = raw.bounty;
    if (b && typeof b === 'object' && typeof b.levelId === 'string' && idOk(b.levelId) &&
        ['kills', 'chests', 'buffed_kills'].includes(b.objective)) {
      const target = Math.max(1, Math.min(14, Math.floor(Number(b.target) || 0)));
      const progress = Math.max(0, Math.min(target, Math.floor(Number(b.progress) || 0)));
      const rw = b.reward || {};
      out.bounty = {
        levelId: b.levelId, title: String(b.title || 'Bounty').slice(0, 40), text: String(b.text || '').slice(0, 200),
        objective: b.objective, target, progress, done: b.done === true && progress >= target,
        reward: {
          coins: Math.max(0, Math.min(150, Math.floor(Number(rw.coins) || 0))),
          xp: Math.max(0, Math.min(200, Math.floor(Number(rw.xp) || 0))),
          item: ['haste', 'might', 'ward'].includes(rw.item) ? rw.item : null
        }
      };
    }
    return out;
  }

  function getItemPrice(itemId, campaign) {
    const item = manifest && manifest.shopCatalog && manifest.shopCatalog[itemId];
    if (!item) return null;
    if (item.kind === 'consumable') return item.price;
    if (item.kind === 'slot') return item.price;
    const rank = (campaign.upgrades && campaign.upgrades[itemId]) || 0;
    return item.price + rank * (item.priceStep || 0);
  }

  function canBuyItem(itemId, campaign) {
    const item = manifest && manifest.shopCatalog && manifest.shopCatalog[itemId];
    if (!item) return { ok: false, reason: 'Unknown item' };
    if (item.kind === 'slot') {
      return { ok: false, reason: 'Earned in the field' };
    } else if (item.kind === 'consumable') {
      if (getItemCount(campaign, item.consumable || itemId) >= maxStack()) return { ok: false, reason: 'Pack full' };
    } else if (item.kind === 'upgrade' || item.kind === 'companion_upgrade') {
      const rank = (campaign.upgrades && campaign.upgrades[itemId]) || 0;
      if (rank >= (item.maxRank || 1)) return { ok: false, reason: 'Maxed' };
      if (item.kind === 'companion_upgrade' && !campaign.recruitedCompanions.includes(item.companionId)) {
        return { ok: false, reason: 'Recruit companion first' };
      }
    }
    const price = getItemPrice(itemId, campaign);
    if (campaign.coins < price) return { ok: false, reason: 'Need ' + price + ' coins' };
    return { ok: true, price };
  }

  function buyItem(itemId, campaign) {
    const check = canBuyItem(itemId, campaign);
    if (!check.ok) return check;
    const item = manifest.shopCatalog[itemId];
    campaign.coins -= check.price;
    if (item.kind === 'consumable') {
      const cid = item.consumable || itemId;
      if (cid === 'bandage') campaign.cloth = (campaign.cloth || 0) + 1;
      else {
        campaign.items = campaign.items || {};
        campaign.items[cid] = (campaign.items[cid] || 0) + 1;
      }
    } else {
      campaign.upgrades[itemId] = ((campaign.upgrades && campaign.upgrades[itemId]) || 0) + 1;
    }
    saveLocalCampaign(campaign);
    return { ok: true, item, price: check.price };
  }

  function sellTrinket(trinketId, campaign, sellAll = false) {
    const def = manifest && manifest.trinkets && manifest.trinkets[trinketId];
    const qty = (campaign.trinkets && campaign.trinkets[trinketId]) || 0;
    if (!def || qty <= 0) return { ok: false, reason: 'None to sell' };
    const count = sellAll ? qty : 1;
    const earned = count * def.value;
    campaign.coins += earned;
    campaign.trinkets[trinketId] = qty - count;
    if (campaign.trinkets[trinketId] <= 0) delete campaign.trinkets[trinketId];
    saveLocalCampaign(campaign);
    return { ok: true, earned, count, def };
  }

  function toggleCompanion(compId, campaign) {
    if (!campaign.recruitedCompanions.includes(compId)) return { ok: false, reason: 'Not recruited' };
    const idx = campaign.activeCompanions.indexOf(compId);
    if (idx >= 0) {
      if (campaign.activeCompanions.length <= 1) {
        return { ok: false, reason: 'Keep at least 1 companion active' };
      }
      campaign.activeCompanions.splice(idx, 1);
      saveLocalCampaign(campaign);
      return { ok: true, active: false };
    }
    if (campaign.activeCompanions.length >= campaign.maxCompanionSlots) {
      if (campaign.maxCompanionSlots === 1) {
        campaign.activeCompanions = [compId];
      } else {
        campaign.activeCompanions.shift();
        campaign.activeCompanions.push(compId);
      }
    } else {
      campaign.activeCompanions.push(compId);
    }
    saveLocalCampaign(campaign);
    return { ok: true, active: true };
  }

  function saveLocalCampaign(campaign, snapshot = null) {
    try {
      const payload = { campaign, snapshot, savedAt: Date.now() };
      localStorage.setItem(LOCAL_KEY, JSON.stringify(payload));
    } catch {}
  }

  function loadLocalCampaign() {
    try {
      // Fall back to the pre-28-map local save once; it is migrated on normalize.
      const raw = localStorage.getItem(LOCAL_KEY) || localStorage.getItem('kaldreth_campaign_v2');
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.campaign) return null;
      return {
        campaign: normalizeCampaign(migrateLegacySnapshotLevel(parsed)),
        snapshot: parsed.snapshot || null,
        savedAt: parsed.savedAt || 0
      };
    } catch {
      return null;
    }
  }

  function clearLocalCampaign() {
    try { localStorage.removeItem(LOCAL_KEY); } catch {}
  }

  return {
    loadManifest,
    loadLevel,
    getManifest,
    getPartyLevel,
    getNextLevelXp,
    getCompanionDef,
    getEnemyDef,
    createFreshCampaign,
    normalizeCampaign,
    getItemPrice,
    getConsumables,
    getItemCount,
    canBuyItem,
    buyItem,
    sellTrinket,
    toggleCompanion,
    saveLocalCampaign,
    loadLocalCampaign,
    clearLocalCampaign,
    legacyLevelIndex
  };
})();
