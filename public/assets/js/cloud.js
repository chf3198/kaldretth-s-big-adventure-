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

    if (resumeBtn) {
      if (state.authenticated && state.save && state.save.snapshot) {
        const s = state.save.summary;
        resumeBtn.hidden = false;
        if (resumeMeta) {
          resumeMeta.textContent = s.kills + '/9 · ' + s.looted + '/5 · ' + s.gold + 'g';
        }
      } else {
        resumeBtn.hidden = true;
      }
    }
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
        ? 'Cloud save ready (' + state.save.summary.kills + '/9 enemies, ' + state.save.summary.looted + '/5 chests, ' + state.save.summary.gold + ' gold).'
        : 'Pause during a run to save your progress to the cloud. Completed runs post to the leaderboard automatically.';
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

    const intro = document.createElement('p');
    intro.className = 'cloud-note';
    intro.textContent = 'Sign in to save your adventure in the cloud and post your best runs to the Hive Ward leaderboard. Guest play always works without signing in.';
    body.appendChild(intro);

    const list = document.createElement('div');
    list.className = 'oauth-list';
    const providers = state.providers.length
      ? state.providers
      : [
          { id: 'google', name: 'Google', configured: false },
          { id: 'github', name: 'GitHub', configured: false },
          { id: 'discord', name: 'Discord', configured: false },
        ];

    for (const p of providers) {
      // Hide a provider until its OAuth app is registered and working.
      if (!p.configured) continue;
      const a = document.createElement('a');
      a.className = 'cloud-btn oauth-btn';
      a.href = '/api/auth/login?provider=' + encodeURIComponent(p.id);
      a.textContent = 'Continue with ' + p.name;
      list.appendChild(a);
    }
    body.appendChild(list);

    // Email + password fallback: always shown, does not depend on any OAuth app.
    body.appendChild(buildPasswordForms());

    const priv = document.createElement('p');
    priv.className = 'cloud-privacy';
    priv.appendChild(document.createTextNode('Only your display name and profile picture are shown on the leaderboard. Signing in with Google, GitHub, or Discord never requests your email. Email accounts store your email and a password hash. '));
    const pl = document.createElement('a');
    pl.href = '/privacy.html';
    pl.textContent = 'Privacy';
    priv.appendChild(pl);
    body.appendChild(priv);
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
    divider.textContent = hasOauth ? 'or use email and password' : 'Sign in with email and password';
    wrap.appendChild(divider);

    const isRegister = passwordMode === 'register';
    const form = document.createElement('form');
    form.className = 'pw-form';
    form.noValidate = true;

    let nameField = null;
    if (isRegister) {
      nameField = field('Display name (shown on the leaderboard)', 'text', 'displayName', 'nickname', { maxLength: 32 });
      form.appendChild(nameField.label);
    }
    const emailField = field('Email', 'email', 'email', 'email', { maxLength: 254 });
    const pwField = field(isRegister ? 'Password (at least 8 characters)' : 'Password', 'password', 'password',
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
    toggle.textContent = isRegister ? 'Already have an email account? Sign in' : 'New here? Create an email account';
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
        empty.textContent = 'No scores recorded yet. Sign in and brave the Hive Ward to claim the top spot!';
        body.appendChild(empty);
        return;
      }

      const table = document.createElement('table');
      table.className = 'board-table';
      const thead = document.createElement('thead');
      thead.innerHTML = '<tr><th>#</th><th>Adventurer</th><th>Run</th><th>Gold</th><th>Time</th></tr>';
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

        const tdRun = document.createElement('td');
        tdRun.textContent = e.outcome === 'won' ? 'Survived' : e.kills + '/9 · ' + e.looted + '/5';

        const tdGold = document.createElement('td');
        tdGold.className = 'gold-cell';
        tdGold.textContent = String(e.gold);

        const tdTime = document.createElement('td');
        tdTime.textContent = fmtTime(e.durationSec);

        tr.append(tdRank, tdName, tdRun, tdGold, tdTime);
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
      } else {
        state.save = null;
      }
    } catch {
      state.authenticated = false;
      state.user = null;
      state.save = null;
    }
    state.loaded = true;
    renderAccountBar();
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
    if (state.authenticated) {
      btn.hidden = false;
      btn.disabled = false;
      btn.textContent = 'Save progress';
      btn.onclick = async () => {
        btn.disabled = true;
        msg.textContent = 'Saving...';
        try {
          const snap = ward.serialize();
          const r = await api('/api/save', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(snap),
          });
          if (r.ok) {
            state.save = { snapshot: snap, summary: r.data.summary };
            msg.textContent = 'Saved to cloud!';
            renderAccountBar();
          } else {
            msg.textContent = r.data.error || 'Could not save.';
          }
        } catch {
          msg.textContent = 'Offline — could not save.';
        } finally {
          btn.disabled = false;
        }
      };
    } else {
      btn.hidden = true;
      msg.textContent = 'Playing as guest — sign in on the title screen to save progress.';
    }
  }

  async function onRunEnd(ward) {
    const status = $('scoreStatus');
    if (!status) return;
    if (!state.authenticated) {
      status.textContent = 'Playing as guest — sign in to record your score on the leaderboard.';
      return;
    }
    if (ward.t < 5) {
      status.textContent = 'Run was too short to post to the leaderboard.';
      return;
    }
    status.textContent = 'Recording score...';
    try {
      const r = await api('/api/leaderboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          outcome: ward.finish === 'won' ? 'won' : 'lost',
          gold: ward.p.gold,
          kills: ward.p.kills,
          looted: ward.p.looted,
          hpRemaining: ward.p.hp,
          durationSec: Math.round(ward.t * 100) / 100,
        }),
      });
      if (r.ok) {
        state.save = null;
        renderAccountBar();
        status.textContent = 'Score recorded on the Hive Ward leaderboard!';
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

    const resumeBtn = $('resumeBtn');
    if (resumeBtn) {
      resumeBtn.onclick = () => {
        if (state.save && state.save.snapshot && state.resumeHandler) {
          state.resumeHandler(state.save.snapshot);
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
    renderAccountModal,
    renderLeaderboard,
    updatePauseSaveUI,
    onRunEnd,
  };
})();
