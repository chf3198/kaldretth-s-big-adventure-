'use strict';
const Cloud = (() => {
  const $ = (id) => document.getElementById(id);
  const state = {
    loaded: false,
    authenticated: false,
    user: null,
    providers: [],
    save: null,
    resumeHandler: null,
    openDialogHandler: null,
    onSaveLoaded: null,
    autosave: null,
  };

  function fmtTime(sec) {
    const s = Math.max(0, Math.round(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return m + ':' + String(r).padStart(2, '0');
  }

  async function api(path, opts) {
    const res = await fetch(path, Object.assign({ credentials: 'same-origin' }, opts));
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  }

  function formatSaveSummary(saveObj) {
    if (!saveObj) return '';
    const snap = saveObj.snapshot;
    const s = saveObj.summary || {};
    if (snap && snap.version === 2 && snap.campaign) {
      const lv = (snap.levelIndex || 0) + 1;
      const xp = snap.campaign.xp ?? s.xp ?? 0;
      const coins = snap.campaign.coins ?? s.gold ?? 0;
      return 'Area ' + lv + ' · ' + xp + ' XP · ' + coins + 'c';
    }
    return (s.kills || 0) + ' foes · ' + (s.looted || 0) + ' chests · ' + (s.gold || 0) + 'c';
  }

  function renderAccountBar() {
    const pill = $('accountBtn');
    const resumeBtn = $('resumeBtn');
    const resumeMeta = $('resumeMeta');
    if (!pill) return;

    pill.textContent = '';
    if (state.authenticated && state.user) {
      if (state.user.avatarUrl) {
        const img = document.createElement('img');
        img.className = 'avatar';
        img.src = state.user.avatarUrl;
        img.alt = '';
        img.referrerPolicy = 'no-referrer';
        pill.appendChild(img);
      }
      const span = document.createElement('span');
      span.textContent = state.user.displayName;
      pill.appendChild(span);
      pill.classList.add('signed-in');
      pill.title = 'Signed in as ' + state.user.displayName;
    } else {
      const span = document.createElement('span');
      span.textContent = 'Sign in';
      pill.appendChild(span);
      pill.classList.remove('signed-in');
      pill.title = 'Sign in for cloud saves and high scores';
    }

    const latest = typeof Autosave !== 'undefined' && Autosave.pickLatest ? Autosave.pickLatest() : null;
    if (resumeBtn && latest) {
      resumeBtn.hidden = false;
      if (resumeMeta) resumeMeta.textContent = formatSaveSummary({ snapshot: latest.snap, summary: {} });
    } else if (resumeBtn) {
      if (state.authenticated && state.save && state.save.snapshot) {
        resumeBtn.hidden = false;
        if (resumeMeta) resumeMeta.textContent = formatSaveSummary(state.save);
      } else {
        const local = typeof Levels !== 'undefined' ? Levels.loadLocalCampaign() : null;
        if (local && local.campaign && (local.campaign.xp > 0 || local.campaign.unlockedLevels > 1 || local.snapshot)) {
          resumeBtn.hidden = false;
          if (resumeMeta) {
            const c = local.campaign;
            resumeMeta.textContent = 'Area ' + ((c.currentLevelIndex || 0) + 1) + ' · ' + c.xp + ' XP · ' + c.coins + 'c';
          }
        } else {
          resumeBtn.hidden = true;
        }
      }
    }
  }

  function buildDynamicPrivacyText() {
    const activeOauth = state.providers.filter((p) => p.configured).map((p) => p.name);
    let oauthSentence = '';
    if (activeOauth.length === 1) {
      oauthSentence = 'Signing in with ' + activeOauth[0] + ' never requests your email. ';
    } else if (activeOauth.length > 1) {
      const joined = activeOauth.slice(0, -1).join(', ') + ' or ' + activeOauth[activeOauth.length - 1];
      oauthSentence = 'Signing in with ' + joined + ' never requests your email. ';
    }
    return 'Only your display name and profile picture appear on the leaderboard. ' +
      oauthSentence +
      'Email accounts store your email and a password hash. ';
  }

  function renderAccountModal() {
    const body = $('accountBody');
    if (!body) return;
    body.textContent = '';

    if (state.authenticated && state.user) {
      const card = document.createElement('div');
      card.className = 'profile-card';
      if (state.user.avatarUrl) {
        const img = document.createElement('img');
        img.className = 'avatar-lg';
        img.src = state.user.avatarUrl;
        img.alt = '';
        img.referrerPolicy = 'no-referrer';
        card.appendChild(img);
      }
      const info = document.createElement('div');
      const name = document.createElement('strong');
      name.textContent = state.user.displayName;
      const meta = document.createElement('small');
      const providerNames = { google: 'Google', github: 'GitHub', discord: 'Discord', password: 'email' };
      meta.textContent = 'Signed in via ' + (providerNames[state.user.provider] || state.user.provider);
      info.appendChild(name);
      info.appendChild(meta);
      card.appendChild(info);
      body.appendChild(card);

      const note = document.createElement('p');
      note.className = 'cloud-note';
      note.textContent = state.save
        ? 'Cloud save ready (' + formatSaveSummary(state.save) + ').'
        : 'Pause during a run to save your campaign to the cloud. Completed runs post your XP to the leaderboard.';
      body.appendChild(note);

      const actions = document.createElement('div');
      actions.className = 'oauth-list';
      if (state.save) {
        const delBtn = document.createElement('button');
        delBtn.className = 'cloud-btn danger';
        delBtn.textContent = 'Delete saved game';
        delBtn.onclick = async () => {
          delBtn.disabled = true;
          const r = await api('/api/save', { method: 'DELETE' });
          if (r.ok) {
            state.save = null;
            renderAccountBar();
            renderAccountModal();
          } else {
            delBtn.disabled = false;
          }
        };
        actions.appendChild(delBtn);
      }
      const outBtn = document.createElement('button');
      outBtn.className = 'cloud-btn';
      outBtn.textContent = 'Sign out';
      outBtn.onclick = async () => {
        outBtn.disabled = true;
        await api('/api/auth/logout', { method: 'POST' });
        state.authenticated = false;
        state.user = null;
        state.save = null;
        renderAccountBar();
        renderAccountModal();
      };
      actions.appendChild(outBtn);
      body.appendChild(actions);
      return;
    }

    const layout = document.createElement('div');
    layout.className = 'acct-grid';

    const leftCol = document.createElement('div');
    leftCol.className = 'acct-col';

    const intro = document.createElement('p');
    intro.className = 'cloud-note';
    intro.textContent = 'Sign in for cloud saves and the XP leaderboard. Guest play works offline too.';
    leftCol.appendChild(intro);

    const list = document.createElement('div');
    list.className = 'oauth-list';
    const providers = state.providers.length
      ? state.providers
      : [
          { id: 'google', name: 'Google', configured: false },
          { id: 'github', name: 'GitHub', configured: false },
          { id: 'discord', name: 'Discord', configured: false },
        ];

    let hasOauth = false;
    for (const p of providers) {
      if (!p.configured) continue;
      hasOauth = true;
      const a = document.createElement('a');
      a.className = 'cloud-btn oauth-btn';
      a.href = '/api/auth/login?provider=' + encodeURIComponent(p.id);
      a.textContent = 'Continue with ' + p.name;
      list.appendChild(a);
    }
    if (hasOauth) leftCol.appendChild(list);

    const priv = document.createElement('p');
    priv.className = 'cloud-privacy';
    priv.appendChild(document.createTextNode(buildDynamicPrivacyText()));
    const pl = document.createElement('a');
    pl.href = '/privacy.html';
    pl.textContent = 'Privacy';
    priv.appendChild(pl);
    leftCol.appendChild(priv);

    const rightCol = document.createElement('div');
    rightCol.className = 'acct-col';
    rightCol.appendChild(buildPasswordForms());

    layout.appendChild(leftCol);
    layout.appendChild(rightCol);
    body.appendChild(layout);
  }

  let passwordMode = 'login';

  function field(labelText, type, name, autocomplete, extra) {
    const label = document.createElement('label');
    label.className = 'pw-field';
    const span = document.createElement('span');
    span.textContent = labelText;
    const input = document.createElement('input');
    input.type = type;
    input.name = name;
    input.autocomplete = autocomplete;
    input.required = true;
    if (extra) Object.assign(input, extra);
    label.appendChild(span);
    label.appendChild(input);
    return { label, input };
  }

  function buildPasswordForms() {
    const wrap = document.createElement('div');
    wrap.className = 'pw-wrap';
    const hasOauth = state.providers.some((p) => p.configured);

    const divider = document.createElement('p');
    divider.className = 'pw-divider';
    divider.textContent = hasOauth ? 'or email & password' : 'Sign in with email & password';
    wrap.appendChild(divider);

    const isRegister = passwordMode === 'register';
    const form = document.createElement('form');
    form.className = 'pw-form';
    form.noValidate = true;

    let nameField = null;
    if (isRegister) {
      nameField = field('Display name', 'text', 'displayName', 'nickname', { maxLength: 32 });
      form.appendChild(nameField.label);
    }
    const emailField = field('Email', 'email', 'email', 'email', { maxLength: 254 });
    const pwField = field(isRegister ? 'Password (8+ chars)' : 'Password', 'password', 'password',
      isRegister ? 'new-password' : 'current-password', { maxLength: 128 });
    if (isRegister) pwField.input.minLength = 8;
    form.appendChild(emailField.label);
    form.appendChild(pwField.label);

    const msg = document.createElement('p');
    msg.className = 'pw-msg';
    msg.setAttribute('aria-live', 'polite');

    const submit = document.createElement('button');
    submit.type = 'submit';
    submit.className = 'cloud-btn';
    submit.textContent = isRegister ? 'Create account' : 'Sign in with email';
    form.appendChild(submit);
    form.appendChild(msg);

    form.onsubmit = async (ev) => {
      ev.preventDefault();
      msg.textContent = '';
      const email = emailField.input.value.trim();
      const password = pwField.input.value;
      if (!email || !password) { msg.textContent = 'Please enter your email and password.'; return; }
      const payload = { email, password };
      if (isRegister) {
        payload.displayName = nameField.input.value.trim();
        if (!payload.displayName) { msg.textContent = 'Please choose a display name.'; return; }
        if (password.length < 8) { msg.textContent = 'Password must be at least 8 characters.'; return; }
      }
      submit.disabled = true;
      try {
        const r = await api(isRegister ? '/api/auth/register' : '/api/auth/password-login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        pwField.input.value = '';
        if (r.ok) {
          passwordMode = 'login';
          await refreshSession();
          renderAccountModal();
        } else {
          msg.textContent = r.data.error || 'Something went wrong. Please try again.';
        }
      } catch {
        msg.textContent = 'Offline — could not reach the server.';
      } finally {
        submit.disabled = false;
      }
    };
    wrap.appendChild(form);

    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'pw-toggle';
    toggle.textContent = isRegister ? 'Have an email account? Sign in' : 'New here? Create an email account';
    toggle.onclick = () => {
      passwordMode = isRegister ? 'login' : 'register';
      renderAccountModal();
    };
    wrap.appendChild(toggle);
    return wrap;
  }

  async function renderLeaderboard() {
    const body = $('boardBody');
    if (!body) return;
    body.textContent = 'Loading high scores...';
    try {
      const r = await api('/api/leaderboard');
      if (!r.ok) {
        body.textContent = 'Leaderboard is unavailable right now.';
        return;
      }
      const entries = r.data.entries || [];
      body.textContent = '';
      if (!entries.length) {
        const empty = document.createElement('p');
        empty.className = 'cloud-note';
        empty.textContent = 'No scores recorded yet. Sign in and brave Sigil to claim the top XP rank!';
        body.appendChild(empty);
        return;
      }

      const table = document.createElement('table');
      table.className = 'board-table';
      const thead = document.createElement('thead');
      thead.innerHTML = '<tr><th>#</th><th>Adventurer</th><th>Area</th><th>XP</th><th>Time</th></tr>';
      table.appendChild(thead);

      const tbody = document.createElement('tbody');
      for (const e of entries) {
        const tr = document.createElement('tr');
        if (e.outcome === 'won') tr.className = 'won-row';

        const tdRank = document.createElement('td');
        tdRank.textContent = String(e.rank);

        const tdName = document.createElement('td');
        tdName.className = 'player-cell';
        if (e.avatarUrl) {
          const img = document.createElement('img');
          img.className = 'avatar-sm';
          img.src = e.avatarUrl;
          img.alt = '';
          img.referrerPolicy = 'no-referrer';
          tdName.appendChild(img);
        }
        const nameSpan = document.createElement('span');
        nameSpan.textContent = e.displayName;
        tdName.appendChild(nameSpan);

        const tdArea = document.createElement('td');
        const lvReached = e.levelReached || 1;
        tdArea.textContent = (e.outcome === 'won' ? '★ ' : '') + 'Lv' + lvReached;

        const tdXp = document.createElement('td');
        tdXp.className = 'gold-cell';
        tdXp.textContent = String(e.xp ?? e.gold ?? 0);

        const tdTime = document.createElement('td');
        tdTime.textContent = fmtTime(e.durationSec);

        tr.append(tdRank, tdName, tdArea, tdXp, tdTime);
        tbody.appendChild(tr);
      }
      table.appendChild(tbody);
      body.appendChild(table);
    } catch {
      body.textContent = 'Offline — leaderboard requires a connection.';
    }
  }

  async function refreshSession() {
    try {
      const r = await api('/api/auth/me');
      if (r.ok) {
        state.authenticated = Boolean(r.data.authenticated);
        state.user = r.data.user || null;
        state.providers = Array.isArray(r.data.providers) ? r.data.providers : [];
      }
      if (state.authenticated) {
        const s = await api('/api/save');
        state.save = s.ok ? s.data.save : null;
        try {
          const a = await api('/api/autosave');
          state.autosave = a.ok ? a.data.autosave : null;
        } catch {
          state.autosave = null;
        }
      } else {
        state.save = null;
        state.autosave = null;
      }
    } catch {
      state.authenticated = false;
      state.user = null;
      state.save = null;
    }
    state.loaded = true;
    renderAccountBar();
    if (state.onSaveLoaded) state.onSaveLoaded(state.save);
  }

  async function saveCampaignSnapshot(snap) {
    if (typeof Levels !== 'undefined' && snap && snap.campaign) {
      Levels.saveLocalCampaign(snap.campaign, snap);
    }
    if (!state.authenticated) return { ok: true, localOnly: true };
    const r = await api('/api/save', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(snap),
    });
    if (r.ok) {
      state.save = { snapshot: snap, summary: r.data.summary };
      renderAccountBar();
    }
    return r;
  }

  function updatePauseSaveUI(ward) {
    const wrap = $('saveRow');
    const btn = $('saveBtn');
    const msg = $('saveStatus');
    if (!wrap || !btn || !msg) return;
    msg.textContent = '';
    if (!ward) {
      wrap.hidden = true;
      return;
    }
    wrap.hidden = false;
    btn.hidden = false;
    btn.disabled = false;
    btn.textContent = state.authenticated ? 'Save to cloud' : 'Save locally';
    btn.onclick = async () => {
      btn.disabled = true;
      msg.textContent = 'Saving...';
      try {
        const snap = ward.serialize();
        const r = await saveCampaignSnapshot(snap);
        if (r.ok) {
          msg.textContent = r.localOnly ? 'Saved on this device!' : 'Saved to cloud!';
          renderAccountBar();
        } else {
          msg.textContent = r.data.error || 'Could not save.';
        }
      } catch {
        msg.textContent = 'Offline — saved locally.';
      } finally {
        btn.disabled = false;
      }
    };
  }

  async function onRunEnd(ward) {
    const status = $('scoreStatus');
    if (!status) return;
    if (!state.authenticated) {
      status.textContent = 'Playing as guest — sign in to post your XP to the leaderboard.';
      return;
    }
    const dur = Math.max(ward.t, ward.campaign.totalTime || 0);
    if (dur < 5) {
      status.textContent = 'Run was too short to post to the leaderboard.';
      return;
    }
    status.textContent = 'Recording XP score...';
    try {
      const r = await api('/api/leaderboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          outcome: ward.finish === 'won' ? 'won' : 'lost',
          xp: ward.p.xp,
          levelReached: (ward.level && ward.level.order) || 1,
          gold: ward.p.gold,
          kills: Math.max(ward.p.kills, ward.campaign.totalKills || 0),
          looted: Math.max(ward.p.looted, ward.campaign.totalLooted || 0),
          hpRemaining: ward.p.hp,
          durationSec: Math.round(dur * 100) / 100,
        }),
      });
      if (r.ok) {
        status.textContent = 'XP score recorded on the Sigil leaderboard!';
      } else {
        status.textContent = r.data.error || 'Score could not be recorded.';
      }
    } catch {
      status.textContent = 'Offline — score not submitted.';
    }
  }

  function checkAuthErrorParam() {
    const u = new URL(window.location.href);
    const err = u.searchParams.get('auth_error');
    if (!err) return;
    u.searchParams.delete('auth_error');
    window.history.replaceState({}, '', u.pathname + u.search + u.hash);
    const banner = $('authNotice');
    if (banner) {
      banner.textContent = err === 'access_denied'
        ? 'Sign-in was cancelled. You can keep playing as a guest.'
        : 'Sign-in could not be completed (' + err.replace(/_/g, ' ') + '). Guest play is ready.';
      banner.hidden = false;
    }
  }

  function init(opts) {
    state.resumeHandler = opts.onResume;
    state.openDialogHandler = opts.onOpenDialog;
    state.onSaveLoaded = opts.onSaveLoaded || null;

    const resumeBtn = $('resumeBtn');
    if (resumeBtn) {
      resumeBtn.onclick = () => {
        // mod27: continue from the newest save (local/cloud autosave or manual save).
        const latest = typeof Autosave !== 'undefined' && Autosave.pickLatest ? Autosave.pickLatest() : null;
        if (latest && latest.snap && state.resumeHandler) {
          state.resumeHandler(latest.snap);
        } else if (state.authenticated && state.save && state.save.snapshot && state.resumeHandler) {
          state.resumeHandler(state.save.snapshot);
        } else {
          const local = typeof Levels !== 'undefined' ? Levels.loadLocalCampaign() : null;
          if (local && state.resumeHandler) {
            state.resumeHandler(local.snapshot || { version: 2, campaign: local.campaign, levelIndex: local.campaign.currentLevelIndex || 0, campaignOnly: true });
          }
        }
      };
    }

    const accountBtn = $('accountBtn');
    if (accountBtn) {
      accountBtn.onclick = () => {
        renderAccountModal();
        if (state.openDialogHandler) state.openDialogHandler('account');
      };
    }

    const openBoard = () => {
      if (state.openDialogHandler) state.openDialogHandler('board');
      renderLeaderboard();
    };
    if ($('boardBtn')) $('boardBtn').onclick = openBoard;
    if ($('endBoardBtn')) $('endBoardBtn').onclick = openBoard;

    checkAuthErrorParam();
    refreshSession();
  }

  return {
    init,
    refreshSession,
    renderAccountBar,
    renderAccountModal,
    renderLeaderboard,
    updatePauseSaveUI,
    saveCampaignSnapshot,
    onRunEnd,
    isSignedIn: () => Boolean(state.authenticated),
    getAutosave: () => state.autosave,
    setAutosave: (a) => { state.autosave = a; },
    getManualSave: () => state.save,
  };
})();
