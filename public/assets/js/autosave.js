'use strict';
/* mod27: reliable autosave (local + cloud).
   - Local: full run snapshot in its own localStorage key (never clobbered by campaign-only writes),
     debounced after meaningful state changes, periodic safety save while dirty, and immediate flush
     when the page is hidden / unloaded (phones switching apps or locking the screen).
   - Cloud (signed in): separate /api/autosave slot, throttled, never touches the manual /api/save slot.
   - Resume: "Continue Adventure" picks the newest of local autosave, local manual save, cloud autosave, cloud manual save. */
const Autosave = (() => {
  const KEY = 'kaldreth_autosave_v1';
  const CLEARED_KEY = 'kaldreth_autosave_cleared_v1';
  const DEBOUNCE_MS = 700;
  const LOCAL_INTERVAL_MS = 15000;
  const CLOUD_INTERVAL_MS = 20000;
  const POLL_MS = 350;

  let env = null;
  let lastSig = null, lastWard = null;
  let dirtySince = 0, lastChangeAt = 0, lastLocalAt = 0;
  let cloudDirty = false, lastCloudAt = 0, cloudInFlight = false, cloudBackoffUntil = 0;
  let pendingCloudImportant = false;
  let pillTimer = 0;
  const stats = { localWrites: 0, cloudWrites: 0, cloudFails: 0, lastReason: '' };

  const now = () => Date.now();

  function readLocal() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return null;
      const o = JSON.parse(raw);
      if (!o || !o.snapshot || !o.savedAt) return null;
      return o;
    } catch { return null; }
  }
  function clearedAt() { try { return Number(localStorage.getItem(CLEARED_KEY)) || 0; } catch { return 0; } }

  function signature(w) {
    try {
      const c = w.campaign || {};
      const p = w.p;
      return [
        w.level && w.level.id, Math.round(p.x / 4), Math.round(p.y / 4), p.hp, p.gold, p.xp, p.cloth, p.kills, p.looted,
        p.partyLevel, p.downed ? 1 : 0, w.finish || '',
        (w.boxes || []).map(b => b.opened ? 1 : 0).join(''),
        (w.supply || []).map(s => s.used ? 1 : 0).join(''),
        (w.sightDoors || []).filter(d => d.opened).map(d => d.id).join(','),
        (w.enemies || []).filter(e => !e.temporary).map(e => (e.hp > 0 ? 1 : 0)).join(''),
        (c.activeCompanions || []).join(','), (c.recruitedCompanions || []).join(','), c.maxCompanionSlots,
        c.difficulty, JSON.stringify(c.items || {}), JSON.stringify(c.rpg || {}), JSON.stringify(c.compHp || {}),
        JSON.stringify(c.upgrades || {}), JSON.stringify(c.trinkets || {})
      ].join('|');
    } catch { return String(Math.random()); }
  }

  function eventKind(prev, cur, w) {
    // Classify important transitions for immediate cloud sync.
    if (!prev) return 'level';
    const a = prev.split('|'), b = cur.split('|');
    if (a[0] !== b[0]) return 'level';
    if (b[11] === 'won' && a[11] !== 'won') return 'clear';
    if (a[14] !== b[14]) return 'door';
    if (a[9] !== b[9]) return 'levelup';
    if (a[16] !== b[16] || a[17] !== b[17] || a[18] !== b[18]) return 'companion';
    return '';
  }

  function buildSnapshot(w) {
    if (w.finish === 'won') {
      // Level cleared: resume at the next area (fresh), with the victory rewards kept.
      const c = JSON.parse(JSON.stringify(w.campaign));
      c.coins = w.p.gold; c.xp = w.p.xp; c.cloth = w.p.cloth;
      const m = typeof Levels !== 'undefined' ? Levels.getManifest() : null;
      const total = (m && m.levels && m.levels.length) || 28;
      const next = Math.min(total - 1, (w.level.order || 1));
      c.currentLevelIndex = next;
      return { version: 2, campaign: c, levelIndex: next, campaignOnly: true };
    }
    if (w.finish === 'lost') {
      // Defeat: resume restarts this area from the campaign state (never a dead run).
      const c = JSON.parse(JSON.stringify(w.campaign));
      const idx = Math.max(0, (w.level.order || 1) - 1);
      c.currentLevelIndex = idx;
      return { version: 2, campaign: c, levelIndex: idx, campaignOnly: true };
    }
    return w.serialize();
  }

  function showPill() {
    let el = document.getElementById('autosavePill');
    if (!el) {
      el = document.createElement('div');
      el.id = 'autosavePill';
      el.setAttribute('aria-hidden', 'true');
      el.innerHTML = '<i></i><span>Saved</span>';
      (document.getElementById('game') || document.body).appendChild(el);
    }
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
    clearTimeout(pillTimer);
    pillTimer = setTimeout(() => el.classList.remove('show'), 1300);
  }

  function saveLocal(reason, opts) {
    if (!env) return false;
    const w = env.getWard();
    if (!w || !w.p || !w.level) return false;
    const mode = env.getMode();
    if (mode === 'title') return false;
    try {
      const snap = buildSnapshot(w);
      const savedAt = now();
      localStorage.setItem(KEY, JSON.stringify({ savedAt, snapshot: snap, reason: reason || '' }));
      stats.localWrites++; stats.lastReason = reason || '';
      lastLocalAt = savedAt; dirtySince = 0;
      lastSig = signature(w);
      cloudDirty = true;
      if (!(opts && opts.silent)) showPill();
      if (opts && opts.cloudNow) pendingCloudImportant = true;
      if (pendingCloudImportant) syncCloud(Boolean(opts && opts.unloading));
      return true;
    } catch { return false; }
  }

  function syncCloud(unloading) {
    if (!env || !cloudDirty || cloudInFlight) return;
    if (typeof Cloud === 'undefined' || !Cloud.isSignedIn || !Cloud.isSignedIn()) return;
    if (!unloading && now() < cloudBackoffUntil) return;
    const local = readLocal();
    if (!local) return;
    cloudInFlight = true;
    pendingCloudImportant = false;
    const body = JSON.stringify({ snapshot: local.snapshot, savedAt: local.savedAt });
    const done = (ok) => {
      cloudInFlight = false;
      if (ok) { stats.cloudWrites++; const cur = readLocal(); if (!cur || cur.savedAt === local.savedAt) cloudDirty = false; lastCloudAt = now(); }
      else { stats.cloudFails++; cloudBackoffUntil = now() + 60000; }
    };
    try {
      if (unloading && navigator.sendBeacon) {
        const ok = navigator.sendBeacon('/api/autosave', new Blob([body], { type: 'application/json' }));
        if (ok) { done(true); return; }
      }
      fetch('/api/autosave', {
        method: 'PUT', credentials: 'same-origin', keepalive: Boolean(unloading),
        headers: { 'Content-Type': 'application/json' }, body
      }).then(r => done(r.ok)).catch(() => done(false));
    } catch { done(false); }
  }

  function tick() {
    if (!env) return;
    const w = env.getWard();
    const mode = env.getMode();
    if (!w || !w.p || mode === 'title') { lastWard = w; return; }
    const t = now();
    if (w !== lastWard) {
      // New map started (level start / transition / restart): save promptly.
      lastWard = w; lastSig = null;
      dirtySince = t - DEBOUNCE_MS; lastChangeAt = t - DEBOUNCE_MS;
      pendingCloudImportant = true;
    }
    const sig = signature(w);
    if (sig !== lastSig) {
      const kind = lastSig === null ? 'level' : eventKind(lastSig, sig, w);
      if (kind) pendingCloudImportant = true;
      lastSig = sig;
      if (!dirtySince) dirtySince = t;
      lastChangeAt = t;
    }
    if (dirtySince) {
      const debounced = t - lastChangeAt >= DEBOUNCE_MS;
      const safety = t - dirtySince >= LOCAL_INTERVAL_MS;
      if (debounced || safety) saveLocal(pendingCloudImportant ? 'event' : 'change');
    }
    if (cloudDirty && !cloudInFlight && (t - lastCloudAt >= CLOUD_INTERVAL_MS)) syncCloud(false);
  }

  function flush(unloading) {
    if (!env) return;
    const w = env.getWard();
    if (!w || env.getMode() === 'title') return;
    saveLocal(unloading ? 'unload' : 'hidden', { silent: true, unloading });
    if (cloudDirty) syncCloud(true);
  }

  // Forget autosaves (new game / difficulty reset) so Continue never revives an abandoned run.
  function clear() {
    const t = now();
    try { localStorage.removeItem(KEY); localStorage.setItem(CLEARED_KEY, String(t)); } catch {}
    cloudDirty = false; pendingCloudImportant = false; lastSig = null; dirtySince = 0;
    if (typeof Cloud !== 'undefined' && Cloud.isSignedIn && Cloud.isSignedIn()) {
      fetch('/api/autosave', { method: 'DELETE', credentials: 'same-origin' }).catch(() => {});
    }
    if (typeof Cloud !== 'undefined' && Cloud.setAutosave) Cloud.setAutosave(null);
  }

  // Called by main when leaving to the title screen: keep the latest state.
  function saveNow(reason) { saveLocal(reason || 'manual-trigger', { silent: true, cloudNow: true }); }

  /* Pick the newest resumable save across local autosave, local manual save, cloud autosave and cloud manual save. */
  function pickLatest() {
    const cands = [];
    const cleared = clearedAt();
    const la = readLocal();
    if (la && la.savedAt > cleared) cands.push({ src: 'local-autosave', at: la.savedAt, snap: la.snapshot });
    try {
      const lm = typeof Levels !== 'undefined' ? Levels.loadLocalCampaign() : null;
      if (lm && lm.campaign) {
        const snap = lm.snapshot && lm.snapshot.version ? lm.snapshot : { version: 2, campaign: lm.campaign, levelIndex: lm.campaign.currentLevelIndex || 0, campaignOnly: true };
        cands.push({ src: 'local-manual', at: lm.savedAt || 0, snap });
      }
    } catch {}
    if (typeof Cloud !== 'undefined' && Cloud.isSignedIn && Cloud.isSignedIn()) {
      const ca = Cloud.getAutosave && Cloud.getAutosave();
      if (ca && ca.snapshot && (ca.savedAt || 0) > cleared) cands.push({ src: 'cloud-autosave', at: ca.savedAt || 0, snap: ca.snapshot });
      const cm = Cloud.getManualSave && Cloud.getManualSave();
      if (cm && cm.snapshot) {
        const at = cm.summary && cm.summary.updatedAt ? cm.summary.updatedAt * 1000 : 0;
        cands.push({ src: 'cloud-manual', at, snap: cm.snapshot });
      }
    }
    if (!cands.length) return null;
    // Newest wins; on ties prefer a full in-level snapshot over a campaign-only record.
    cands.sort((a, b) => (b.at - a.at) || ((a.snap.campaignOnly ? 1 : 0) - (b.snap.campaignOnly ? 1 : 0)));
    return cands[0];
  }

  function init(e) {
    env = e;
    setInterval(tick, POLL_MS);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(true); });
    window.addEventListener('pagehide', () => flush(true));
    window.addEventListener('beforeunload', () => flush(true));
    window.addEventListener('freeze', () => flush(true));
  }

  return { init, clear, saveNow, pickLatest, readLocal, stats, KEY };
})();
