'use strict';
const RPG5E = (() => {
  const DIFFICULTIES = {
    story: {
      id: 'story', label: 'Story', badge: 'Story',
      hpMult: 0.72, dmgMult: 0.7, aiAggro: 0.55, dodgeChance: 0.05,
      trapDcMod: -2, bossWindupMult: 1.28,
      desc: 'Forgiving foes, gentler traps, wider boss telegraphs.'
    },
    standard: {
      id: 'standard', label: 'Standard', badge: 'Std',
      hpMult: 1.0, dmgMult: 1.0, aiAggro: 1.0, dodgeChance: 0.22,
      trapDcMod: 0, bossWindupMult: 1.0,
      desc: 'Balanced 5e Sigil combat, tactics, and saving throws.'
    },
    planar: {
      id: 'planar', label: 'Planar', badge: 'Planar',
      hpMult: 1.38, dmgMult: 1.35, aiAggro: 1.35, dodgeChance: 0.42,
      trapDcMod: 2, bossWindupMult: 0.82,
      desc: 'Relentless flanking AI, deadlier traps, tighter windows.'
    }
  };

  // Kaldreth: Human Fighter (Battle Master + Godblade of Navarith) — unlocked every 3rd Character Level
  const KALDRETH_ATTACKS = [
    { id: 'cleave', level: 3, name: 'Sweeping Cleave', short: 'Cleave', cd: 4.5, color: '#ffd166', desc: '360° Godblade arc hitting all surrounding foes with bonus knockback.' },
    { id: 'lunge', level: 6, name: 'Lunging Thrust', short: 'Lunge', cd: 5.0, color: '#72f3ff', desc: 'Dash forward and pierce foes in a line for +2 bonus damage.' },
    { id: 'trip', level: 9, name: 'Trip Strike', short: 'Trip', cd: 6.0, color: '#ff9e57', desc: 'Battle Master low sweep that stuns foes (1.6s) and slows bosses.' },
    { id: 'riposte', level: 12, name: 'Riposte Guard', short: 'Riposte', cd: 7.0, color: '#b48cff', desc: '1.8s parry stance: deflects the next strike and unleashes a counter-slash.' },
    { id: 'pommel', level: 15, name: 'Concussive Pommel', short: 'Pommel', cd: 6.5, color: '#ff6b6b', desc: 'Argic war-blow that interrupts enemy windups and deals heavy stagger.' },
    { id: 'godblade_surge', level: 18, name: 'Godblade Surge', short: 'Surge', cd: 11.0, color: '#fff3a1', desc: 'Invokes the 6 gods of Navarith: radiant nova, cleanses conditions, heals 2 hearts.' }
  ];

  // Kaldreth: 5e Fighter ASI / Feature Choices — unlocked every 4th Character Level (4, 8, 12, 16, 20)
  const KALDRETH_ABILITIES = [
    { id: 'asi_str', name: '+2 STR · Might of Argic', short: '+2 STR', repeatable: true, desc: '+1 sword damage and +1 STR saves/knockback.' },
    { id: 'asi_con', name: '+2 CON · Navarith Vigor', short: '+2 CON', repeatable: true, desc: '+4 max HP (+2 hearts) and +2 CON saving throws.' },
    { id: 'asi_dex', name: '+2 DEX · Fleet Footwork', short: '+2 DEX', repeatable: true, desc: '+10% move speed, +2 DEX saves and Disable Trap.' },
    { id: 'asi_wis', name: '+2 WIS · Planar Awareness', short: '+2 WIS', repeatable: true, desc: '+3 Perception checks and +2 WIS saving throws.' },
    { id: 'feat_second_wind', name: 'Second Wind Mastery', short: '2nd Wind', repeatable: false, desc: 'Bandages heal +1 extra heart and cleanse poison/burn.' },
    { id: 'feat_action_surge', name: 'Action Surge', short: 'Act Surge', repeatable: false, desc: '-22% cooldown on all Kaldreth special attacks.' },
    { id: 'feat_sentinel', name: 'Sentinel Guard', short: 'Sentinel', repeatable: false, desc: '+2 Ward shield at map start & +15% enemy stagger.' }
  ];

  // Companion 5e Special Abilities — 1 pick every 2nd Character Level after all 6 companions are acquired
  const COMPANION_ABILITIES = {
    kaedryn: [
      { id: 'sneak_attack', name: 'Sneak Attack', desc: '+2 precision damage vs stunned, slowed, or flanked foes.' },
      { id: 'raven_queen', name: 'Blessing of the Raven Queen', desc: '+2 party Perception & Disable Trap; faster Shadow Bolt.' },
      { id: 'arcane_trickster', name: 'Arcane Trickster Twin Bolt', desc: 'Fires twin umbral bolts that slow and mark targets.' }
    ],
    dargath: [
      { id: 'stunning_strike', name: 'Stunning Strike', desc: '+0.9s stun duration and interrupts enemy casts.' },
      { id: 'step_of_wind', name: 'Step of the Wind', desc: '+25% dash speed and wider knockback wave.' },
      { id: 'flurry_of_blows', name: 'Flurry of Blows', desc: 'Rapid double-strike combo on every attack cycle.' }
    ],
    thorne: [
      { id: 'bardic_inspiration', name: 'Bardic Inspiration', desc: '+2 to all of Kaldreth\'s 5e skill checks and saving throws.' },
      { id: 'cutting_words', name: 'Cutting Words', desc: 'Inspiring Chord slows nearby foes and delays their attacks.' },
      { id: 'song_of_rest', name: 'Song of Rest', desc: 'Out of combat only: between fights, Song of Rest tops up the whole party (+1 extra heart) and cleanses frightened/slowed. Never a combat heal or revive; Thorne revives with Healing Word.' }
    ],
    cog: [
      { id: 'arcane_jolt', name: 'Arcane Jolt', desc: 'SecUnit Force-Empowered Rend deals +2 force damage and arcs lightning.' },
      { id: 'flash_of_genius', name: 'Flash of Genius', desc: '+3 Disable Trap checks & faster SecUnit Deflect Attack.' },
      { id: 'infuse_weapon', name: 'Infuse Godblade', desc: 'Empowers Kaldreth\'s Godblade (+1 weapon damage).' }
    ],
    ocosc: [
      { id: 'remove_curse', name: 'Remove Curse / Restoration', desc: 'Periodically cleanses negative conditions from Kaldreth.' },
      { id: 'guided_stone', name: 'Guided Stone Strike', desc: 'Earth Tremor hits wider and deals +2 radiant-stone damage.' },
      { id: 'forge_ward', name: 'Blessed Forge Ward', desc: 'Stone Ward absorbs +1 extra hit and grants +2 CON/WIS saves.' }
    ],
    'one-of-many': [
      { id: 'halo_of_spores', name: 'Halo of Spores', desc: 'Spore cloud deals +2 necrotic burst and weakens foes.' },
      { id: 'entangling_roots', name: 'Entangling Roots', desc: 'Roots struck foes in place with extended snare.' },
      { id: 'symbiotic_mend', name: 'Symbiotic Mend', desc: 'Periodically mends 1 HP for Kaldreth during battle.' }
    ]
  };

  // One named story-linked lieutenant per map (all 28 maps)
  const NAMED_MOBS = {
    1: { name: 'Nux of the Grimblades', role: 'Hive alley cutter', storyTag: 'ambushed Kaldreth on his first night in Sigil' },
    2: { name: 'Skitter-Fang Vex', role: 'Cranium Pack Alpha', storyTag: 'herds the mind-linked rats around the Old Well' },
    3: { name: 'Tallow-Knife Marn', role: 'Lantern Market extortionist', storyTag: 'collects tolls for Gristral\'s informants in the Hive' },
    4: { name: 'Conduit-Leech Korr', role: 'Dabus tunnel raider', storyTag: 'sabotages the glowing conduits beneath the Hive' },
    5: { name: 'Ossuary Warden Vael', role: 'Belgroth seal-keeper', storyTag: 'guards the sealed vaults of ancient deity Belgroth' },
    6: { name: 'Arch-Cantor Draven', role: 'Portal cultist', storyTag: 'seeks to crack Belgroth\'s archway for Gristral' },
    7: { name: 'Dust-Factor Morveth', role: 'Rogue Dustman collector', storyTag: 'sells unclaimed bodies out the Mortuary back door' },
    8: { name: 'Cinder-Clerk Hesk', role: 'Furnace overseer', storyTag: 'guards Vesper\'s ledger near the Mortuary flames' },
    9: { name: 'Rag-Baron Snitch', role: 'Square fence', storyTag: 'knows who snatched Lennik\'s bundle in Rag Picker\'s Square' },
    10: { name: 'Talvert\'s Enforcer Rigg', role: 'Warehouse bruiser', storyTag: 'watches the warehouse crates for Talvert and Nameth' },
    11: { name: 'Writ-Bailiff Orren', role: 'Rogue Fated taxman', storyTag: 'hunts unlicensed primes near the Clerk\'s Ward portal' },
    12: { name: 'Sluice-Gnawer Skrit', role: 'Sewer packmaster', storyTag: 'nests near the Dabus Cleansifier in Sigil\'s sewers' },
    13: { name: 'Sunken-Watch Bael', role: 'Buried Village stalker', storyTag: 'hunts travelers descending into the Sunken Lanes' },
    14: { name: 'Gristle-Runner Jex', role: 'Tattoo-parlor cutthroat', storyTag: 'works the shadows outside Granny Gristlebones\' parlor' },
    15: { name: 'Sarth K\'varn', role: 'Githyanki silver-scout', storyTag: 'hunts planar intruders across the Astral Outpost' },
    16: { name: 'Gish Vaelor', role: 'Limbo Gate war-mage', storyTag: 'anchors the unstable Limbo Gate for the Githyanki' },
    17: { name: 'Hollow-Cantor Yul', role: 'Undersigil zealot', storyTag: 'whispers prayers before the weeping Plea Statue' },
    18: { name: 'Whisker-Blade Rask', role: 'Wererat warren captain', storyTag: 'commands the wererat ambushers beneath Sigil' },
    19: { name: 'Basalt-Seer Oren', role: 'Stone Face guardian', storyTag: 'guards the riddle of the Two Great Stone Faces' },
    20: { name: 'Threshold-Knight Mal', role: 'Founder\'s Door sentinel', storyTag: 'tests any cutter who approaches the Founder\'s Door' },
    21: { name: 'Pick-Boss Krag', role: 'Tunnel claim-jumper', storyTag: 'raids Hacketh\'s silverite tunnels in the Xorn Mine' },
    22: { name: 'Void-Delver Sarn', role: 'Voidstone scavenger', storyTag: 'harvests dark voidstone away from the hungry Xorn' },
    23: { name: 'Arc-Warden Zeth', role: 'Lightning Bridge sentinel', storyTag: 'channels storm-bolts across the trapped Undersigil span' },
    24: { name: 'Toll-Wight Kael', role: 'Dead Nations gatekeeper', storyTag: 'demands a soul-tax at the Gate of the Dead Nations' },
    25: { name: 'Ash-Herald Vorn', role: 'Deveirth\'s ruined cantor', storyTag: 'patrols the Ash Streets watching for living primes' },
    26: { name: 'Pale-Duelist Syra', role: 'Court blade of the Quiet Prince', storyTag: 'tests outsiders before the Quiet Prince\'s Court' },
    27: { name: 'Star-Warden Calix', role: 'Star-and-Moon tomb guardian', storyTag: 'defends the ancient coffins from grave-robbers' },
    28: { name: 'Gristral\'s Echo-Blade', role: 'Death-God\'s herald', storyTag: 'sworn to slay Navarith\'s last mortal before the Crystalline Heart' }
  };

  const CONDITIONS = {
    poisoned: { id: 'poisoned', label: 'Poisoned', color: '#74ec9a', save: 'CON', dc: 12, dur: 5.5, tickEvery: 2.2 },
    stunned: { id: 'stunned', label: 'Stunned', color: '#ffe066', save: 'CON', dc: 13, dur: 0.9, tickEvery: 0 },
    frightened: { id: 'frightened', label: 'Frightened', color: '#c084fc', save: 'WIS', dc: 13, dur: 4.5, tickEvery: 0 },
    slowed: { id: 'slowed', label: 'Slowed', color: '#72f3ff', save: 'DEX', dc: 12, dur: 4.0, tickEvery: 0 },
    burning: { id: 'burning', label: 'Burning', color: '#ff8a3d', save: 'DEX', dc: 12, dur: 4.5, tickEvery: 1.8 }
  };

  // Indoor/dungeon/tomb/sewer/hideout/mine/warehouse maps ONLY (never outdoor Hive Ward streets or open bridges)
  const SIGHT_DOOR_MAPS = new Set([5, 6, 7, 8, 10, 12, 15, 16, 17, 18, 19, 20, 21, 22, 27, 28]);

  function getDifficulty(id) {
    return DIFFICULTIES[id] || DIFFICULTIES.standard;
  }

  function ensureRpg(campaign) {
    if (!campaign) return { abilities: [], equippedAttacks: [], companionAbilities: {}, allCompanionsAtLevel: null };
    if (!campaign.difficulty || !DIFFICULTIES[campaign.difficulty]) campaign.difficulty = 'standard';
    if (!campaign.rpg || typeof campaign.rpg !== 'object') {
      campaign.rpg = { abilities: [], equippedAttacks: [], companionAbilities: {}, allCompanionsAtLevel: null };
    }
    const r = campaign.rpg;
    if (!Array.isArray(r.abilities)) r.abilities = [];
    if (!Array.isArray(r.equippedAttacks)) r.equippedAttacks = [];
    if (!r.companionAbilities || typeof r.companionAbilities !== 'object') r.companionAbilities = {};
    if (typeof r.allCompanionsAtLevel !== 'number') r.allCompanionsAtLevel = null;

    const lv = Levels.getPartyLevel(campaign.xp || 0);
    // Auto-record when all 6 companions have been recruited
    if ((campaign.recruitedCompanions || []).length >= 6 && r.allCompanionsAtLevel === null) {
      r.allCompanionsAtLevel = lv;
    }
    // Auto-equip newly unlocked attacks up to 3 slots
    const unlocked = getUnlockedAttacks(lv);
    r.equippedAttacks = r.equippedAttacks.filter((id) => unlocked.some((a) => a.id === id)).slice(0, 3);
    for (const atk of unlocked) {
      if (r.equippedAttacks.length < 3 && !r.equippedAttacks.includes(atk.id)) {
        r.equippedAttacks.push(atk.id);
      }
    }
    return r;
  }

  function getUnlockedAttacks(level) {
    return KALDRETH_ATTACKS.filter((a) => level >= a.level);
  }

  function getAttackDef(id) {
    return KALDRETH_ATTACKS.find((a) => a.id === id) || null;
  }

  function pendingAbilityPicks(campaign) {
    const r = ensureRpg(campaign);
    const lv = Levels.getPartyLevel(campaign.xp || 0);
    const earned = Math.floor(lv / 4); // 4, 8, 12, 16, 20
    return Math.max(0, earned - r.abilities.length);
  }

  function totalCompanionAbilitiesChosen(campaign) {
    const r = ensureRpg(campaign);
    return Object.values(r.companionAbilities).reduce((s, arr) => s + (Array.isArray(arr) ? arr.length : 0), 0);
  }

  function pendingCompanionPicks(campaign) {
    const r = ensureRpg(campaign);
    if ((campaign.recruitedCompanions || []).length < 6) return 0;
    const lv = Levels.getPartyLevel(campaign.xp || 0);
    const base = r.allCompanionsAtLevel != null ? r.allCompanionsAtLevel : lv;
    const earned = Math.max(0, Math.floor((lv - base) / 2));
    return Math.max(0, earned - totalCompanionAbilitiesChosen(campaign));
  }

  function hasCompanionAbility(campaign, compId, abilId) {
    const r = ensureRpg(campaign);
    return Array.isArray(r.companionAbilities[compId]) && r.companionAbilities[compId].includes(abilId);
  }

  function getStats(campaign) {
    const r = ensureRpg(campaign);
    const lv = Levels.getPartyLevel(campaign.xp || 0);
    const prof = 2 + Math.floor((lv - 1) / 4);
    const count = (id) => r.abilities.filter((x) => x === id).length;
    const strPicks = count('asi_str');
    const conPicks = count('asi_con');
    const dexPicks = count('asi_dex');
    const wisPicks = count('asi_wis');
    const active = campaign.activeCompanions || [];
    const bardBonus = hasCompanionAbility(campaign, 'thorne', 'bardic_inspiration') ? 2 : 0;
    const ravenBonus = hasCompanionAbility(campaign, 'kaedryn', 'raven_queen') ? 2 : 0;
    const geniusBonus = hasCompanionAbility(campaign, 'cog', 'flash_of_genius') ? 3 : 0;
    const cogActiveBonus = active.includes('cog') ? 2 : 0;
    const kaedrynActiveBonus = active.includes('kaedryn') ? 1 : 0;
    const forgeWardBonus = hasCompanionAbility(campaign, 'ocosc', 'forge_ward') ? 2 : 0;
    const infusedBonus = hasCompanionAbility(campaign, 'cog', 'infuse_weapon') ? 1 : 0;

    const STR = 3 + strPicks;
    const DEX = 2 + dexPicks;
    const CON = 3 + conPicks;
    const WIS = 1 + wisPicks;

    return {
      level: lv,
      prof,
      STR, DEX, CON, WIS,
      saves: {
        STR: STR + prof + bardBonus,
        CON: CON + prof + conPicks + bardBonus + forgeWardBonus,
        DEX: DEX + dexPicks + bardBonus,
        WIS: WIS + wisPicks + bardBonus + forgeWardBonus
      },
      perception: WIS + prof + wisPicks * 2 + bardBonus + ravenBonus + kaedrynActiveBonus,
      disableTrap: DEX + prof + dexPicks + bardBonus + ravenBonus + geniusBonus + cogActiveBonus + kaedrynActiveBonus,
      maxHpBonus: conPicks * 4,
      dmgBonus: strPicks + infusedBonus,
      speedMult: 1 + dexPicks * 0.1,
      cdMult: count('feat_action_surge') > 0 ? 0.78 : 1.0,
      healBonus: count('feat_second_wind') > 0 ? 2 : 0,
      cleanseOnHeal: count('feat_second_wind') > 0,
      startShield: count('feat_sentinel') > 0 ? 2 : 0,
      staggerMult: count('feat_sentinel') > 0 ? 1.15 : 1.0
    };
  }

  function rollCheck(campaign, kind, baseDc, label) {
    const stats = getStats(campaign);
    const diff = getDifficulty(campaign && campaign.difficulty);
    const dc = Math.max(8, Math.round(baseDc + (kind === 'perception' || kind === 'disableTrap' ? diff.trapDcMod : 0)));
    let mod = 0;
    if (kind === 'perception') mod = stats.perception;
    else if (kind === 'disableTrap') mod = stats.disableTrap;
    else if (stats.saves[kind] != null) mod = stats.saves[kind];
    const d20 = 1 + Math.floor(Math.random() * 20);
    const total = d20 + mod;
    const ok = d20 === 20 || (d20 !== 1 && total >= dc);
    const mark = ok ? '✓' : '✗';
    const text = label + ' ' + total + ' vs DC ' + dc + ' ' + mark;
    return { d20, mod, total, dc, ok, nat20: d20 === 20, nat1: d20 === 1, label, text };
  }

  function mobTacticsTier(e) {
    if (e.tactics) return e.tactics;
    if (e.isNamed || e.isBoss) return 'tactical';
    const t = String(e.type || '').toLowerCase();
    if (/mage|gith|fiend|knight|harmonium|doom|dust|wight|cult|necro|warden|archer|caster/.test(t) || e.style === 'ranged') return 'tactical';
    if (/tough|bandit|shadow|grim|rogue|guard|wererat|scout|blade/.test(t)) return 'cunning';
    return 'mindless';
  }

  function mobConditionAttack(e) {
    const t = String(e.type || '').toLowerCase();
    const s = String(e.sprite || '').toLowerCase();
    const key = t + ' ' + s;
    if (/ooze|rat|spider|ghoul|spore|vermin/.test(key)) return { condition: 'poisoned', save: 'CON', dc: 12, chance: 0.36 };
    if (/fiend|furnace|cinder|flame|fire|pyro/.test(key)) return { condition: 'burning', save: 'DEX', dc: 12, chance: 0.38 };
    if (/mage|wight|necro|cult|gith|psychic/.test(key)) return { condition: 'frightened', save: 'WIS', dc: 13, chance: 0.34 };
    if (/shadow|wraith|shade|ghost|ice|frost/.test(key)) return { condition: 'slowed', save: 'CON', dc: 12, chance: 0.38 };
    if (/tough|bone|knight|golem/.test(key) && (e.isNamed || e.power >= 2)) return { condition: 'stunned', save: 'CON', dc: 13, chance: 0.25 };
    return null;
  }

  function getNamedMobDef(levelOrder) {
    return NAMED_MOBS[levelOrder] || { name: 'Sigil Ward-Enforcer', role: 'ward captain', storyTag: 'hunts Kaldreth through the Cage' };
  }

  function isSightDoorMap(levelOrder) {
    return SIGHT_DOOR_MAPS.has(levelOrder);
  }

  return {
    DIFFICULTIES,
    KALDRETH_ATTACKS,
    KALDRETH_ABILITIES,
    COMPANION_ABILITIES,
    NAMED_MOBS,
    CONDITIONS,
    getDifficulty,
    ensureRpg,
    getUnlockedAttacks,
    getAttackDef,
    pendingAbilityPicks,
    pendingCompanionPicks,
    hasCompanionAbility,
    getStats,
    rollCheck,
    mobTacticsTier,
    mobConditionAttack,
    getNamedMobDef,
    isSightDoorMap
  };
})();
