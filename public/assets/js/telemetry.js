/* Client-side crash, freeze, and breadcrumb telemetry for Kaldreth's Big Adventure.
   100% free, zero third-party services: posts compact JSON to /api/telemetry -> D1 client_logs.
   Never logs passwords, tokens, cookies, or personal emails. */
const Telemetry = (() => {
  const BUILD = 'mod22';
  const ENDPOINT = '/api/telemetry';
  const MAX_CRUMBS = 60;
  const LOCAL_RING_KEY = 'kaldreth_telemetry_ring_v1';
  const LOCAL_RING_MAX = 10;
  const MAX_EVENTS_PER_MIN = 20;
  const DEDUPE_MS = 15000;
  const FREEZE_THRESHOLD_MS = 3200;

  const sessionId = 'sess_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  const crumbs = [];
  const sentTimestamps = [];
  const recentSigs = new Map();

  let contextProvider = null;
  let lastBeatMs = Date.now();
  let lastMode = 'title';
  let lastHiddenAt = 0;
  let freezeReported = false;
  let stallCooldownUntil = 0;

  function scrub(str, maxLen) {
    if (typeof str !== 'string') return '';
    let s = str
      .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [REDACTED]')
      .replace(/(password|passwd|secret|token|cookie|authorization)\s*[:=]\s*[^\s,;&"']+/gi, '$1=[REDACTED]')
      .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[EMAIL]');
    return s.length > maxLen ? s.slice(0, maxLen) + '…' : s;
  }

  function compactData(data) {
    if (!data || typeof data !== 'object') return undefined;
    const out = {};
    let n = 0;
    for (const [k, v] of Object.entries(data)) {
      if (n++ >= 8) break;
      if (typeof v === 'number') out[k] = Number.isFinite(v) ? Math.round(v * 100) / 100 : String(v);
      else if (typeof v === 'boolean' || v === null) out[k] = v;
      else if (typeof v === 'string') out[k] = scrub(v, 100);
      else if (Array.isArray(v)) out[k] = v.slice(0, 6);
    }
    return out;
  }

  function crumb(cat, msg, data) {
    try {
      const entry = {
        t: Date.now(),
        cat: scrub(String(cat || 'game'), 24),
        msg: scrub(String(msg || ''), 160),
      };
      const cd = compactData(data);
      if (cd) entry.d = cd;
      crumbs.push(entry);
      if (crumbs.length > MAX_CRUMBS) crumbs.shift();
    } catch { /* never throw from telemetry */ }
  }

  function getSnapshot() {
    let ctx = {};
    try {
      if (typeof contextProvider === 'function') ctx = contextProvider() || {};
    } catch { /* ignore context failure */ }
    const touch = navigator.maxTouchPoints > 0 || (typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches);
    const vp = (window.innerWidth || 0) + 'x' + (window.innerHeight || 0);
    return {
      map_index: typeof ctx.map_index === 'number' ? ctx.map_index : null,
      difficulty: typeof ctx.difficulty === 'string' ? ctx.difficulty : '',
      mode: typeof ctx.mode === 'string' ? ctx.mode : lastMode,
      viewport: vp,
      state: {
        ...ctx,
        touch,
        dpr: Math.round((window.devicePixelRatio || 1) * 100) / 100,
        online: navigator.onLine !== false,
        vis: document.visibilityState || 'visible',
      },
    };
  }

  function saveOfflineRing(payload) {
    try {
      const raw = localStorage.getItem(LOCAL_RING_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(arr)) return;
      arr.push({
        at: new Date().toISOString(),
        kind: payload.kind,
        level: payload.level,
        message: payload.message,
        stack: (payload.stack || '').slice(0, 500),
        mode: payload.mode,
        map_index: payload.map_index,
      });
      while (arr.length > LOCAL_RING_MAX) arr.shift();
      localStorage.setItem(LOCAL_RING_KEY, JSON.stringify(arr));
    } catch { /* ignore storage quota errors */ }
  }

  function canSend(sig) {
    const now = Date.now();
    while (sentTimestamps.length && now - sentTimestamps[0] > 60000) sentTimestamps.shift();
    if (sentTimestamps.length >= MAX_EVENTS_PER_MIN) return false;
    const prev = recentSigs.get(sig);
    if (prev && now - prev < DEDUPE_MS) return false;
    recentSigs.set(sig, now);
    if (recentSigs.size > 60) {
      const firstKey = recentSigs.keys().next().value;
      recentSigs.delete(firstKey);
    }
    sentTimestamps.push(now);
    return true;
  }

  function sendPayload(payload) {
    saveOfflineRing(payload);
    let body = '';
    try {
      body = JSON.stringify(payload);
      if (body.length > 15500) {
        payload.breadcrumbs = (payload.breadcrumbs || []).slice(-20);
        body = JSON.stringify(payload);
      }
    } catch {
      return;
    }
    try {
      if (typeof navigator.sendBeacon === 'function') {
        const blob = new Blob([body], { type: 'application/json' });
        if (navigator.sendBeacon(ENDPOINT, blob)) return;
      }
    } catch { /* fallback to fetch */ }
    try {
      fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        keepalive: true,
        credentials: 'same-origin',
      }).catch(() => {});
    } catch { /* ignore */ }
  }

  function captureEvent(kind, level, message, extra) {
    try {
      const snap = getSnapshot();
      const msg = scrub(String(message || '(no message)'), 1000);
      const stack = scrub(String((extra && extra.stack) || ''), 4000);
      const sig = kind + '|' + msg.slice(0, 120) + '|' + stack.split('\n')[0].slice(0, 80);
      if (!canSend(sig)) return false;
      const state = extra && extra.extraState ? { ...snap.state, ...extra.extraState } : snap.state;
      sendPayload({
        session_id: sessionId,
        level: level || 'error',
        kind: kind || 'js_error',
        build: BUILD,
        map_index: snap.map_index,
        difficulty: snap.difficulty,
        mode: snap.mode,
        viewport: snap.viewport,
        message: msg,
        stack,
        state,
        breadcrumbs: crumbs.slice(-MAX_CRUMBS),
      });
      return true;
    } catch {
      return false;
    }
  }

  function captureError(err, kind = 'js_error', extraState) {
    let msg = '(unknown error)';
    let stack = '';
    if (err instanceof Error) {
      msg = (err.name ? err.name + ': ' : '') + (err.message || '');
      stack = err.stack || '';
    } else if (typeof err === 'string') {
      msg = err;
    } else if (err && typeof err === 'object') {
      msg = String(err.message || err.reason || err);
      stack = String(err.stack || '');
    }
    crumb('error', kind + ': ' + msg.slice(0, 100));
    return captureEvent(kind, 'error', msg, { stack, extraState });
  }

  function heartbeat(mode, dtMs) {
    const now = Date.now();
    lastBeatMs = now;
    lastMode = mode || lastMode;
    freezeReported = false;
    // Detect major frame stalls (>500ms) while playing & visible, ignoring immediate post-tab-resume
    if (mode === 'play' && document.visibilityState === 'visible' && now - lastHiddenAt > 2500) {
      if (dtMs > 500) {
        crumb('frame_stall', 'Frame took ' + Math.round(dtMs) + 'ms', { dtMs: Math.round(dtMs) });
        if (dtMs > 1500 && now > stallCooldownUntil) {
          stallCooldownUntil = now + 20000;
          captureEvent('stall', 'warn', 'Main loop stalled for ' + Math.round(dtMs) + 'ms', {
            extraState: { stallMs: Math.round(dtMs) },
          });
        }
      }
    }
  }

  // Global error listeners
  window.addEventListener('error', (ev) => {
    if (ev.error) {
      captureError(ev.error, 'js_error', {
        filename: ev.filename ? scrub(ev.filename, 160) : '',
        lineno: ev.lineno || 0,
        colno: ev.colno || 0,
      });
    } else if (ev.message) {
      captureEvent('js_error', 'error', ev.message, {
        stack: (ev.filename || '') + ':' + (ev.lineno || 0) + ':' + (ev.colno || 0),
      });
    }
  });

  window.addEventListener('unhandledrejection', (ev) => {
    captureError(ev.reason || 'Unhandled promise rejection', 'unhandled_rejection');
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      lastHiddenAt = Date.now();
      crumb('vis', 'tab hidden');
    } else {
      lastBeatMs = Date.now();
      crumb('vis', 'tab visible');
    }
  });

  // Freeze watchdog: checks every 2s whether rAF stopped advancing while actively playing
  setInterval(() => {
    if (document.visibilityState !== 'visible') return;
    if (lastMode !== 'play') return;
    const gap = Date.now() - lastBeatMs;
    if (gap > FREEZE_THRESHOLD_MS && !freezeReported) {
      freezeReported = true;
      crumb('freeze', 'rAF watchdog gap ' + gap + 'ms');
      captureEvent('freeze', 'error', 'Game loop freeze detected (no rAF tick for ' + gap + 'ms)', {
        extraState: { gapMs: gap },
      });
    }
  }, 2000);

  crumb('boot', 'Telemetry initialized', { build: BUILD });

  return {
    BUILD,
    sessionId,
    setContextProvider(fn) { contextProvider = fn; },
    crumb,
    captureError,
    captureEvent,
    heartbeat,
    getCrumbs() { return crumbs.slice(); },
  };
})();
