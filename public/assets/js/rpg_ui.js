'use strict';
const RPGUI = (() => {
  let activeTab = 'attacks';
  let rollTimer = 0;

  function renderTitleDifficulty(campaign, onSwitchDifficulty) {
    const host = document.getElementById('diffPicker');
    if (!host || typeof RPG5E === 'undefined') return;
    const cur = (campaign && campaign.difficulty) || 'standard';
    host.textContent = '';
    const row = document.createElement('div');
    row.className = 'diff-pills';
    for (const id of ['story', 'standard', 'planar']) {
      const d = RPG5E.DIFFICULTIES[id];
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'diff-pill' + (cur === id ? ' active' : '');
      b.dataset.diff = id;
      b.textContent = d.label;
      b.onclick = () => onSwitchDifficulty(id);
      row.appendChild(b);
    }
    const desc = document.createElement('small');
    desc.className = 'diff-desc';
    desc.textContent = RPG5E.getDifficulty(cur).desc;
    host.append(row, desc);
  }

  function renderSpecialBar(ward, onUseSpecial) {
    const host = document.getElementById('specBar');
    if (!host || typeof RPG5E === 'undefined' || !ward) return;
    const r = RPG5E.ensureRpg(ward.campaign);
    const eq = r.equippedAttacks || [];
    host.hidden = eq.length === 0;
    if (!eq.length) return;
    const keys = ['Q', 'R', 'V'];
    if (host.dataset.sig !== eq.join(',')) {
      host.dataset.sig = eq.join(',');
      host.textContent = '';
      eq.forEach((id, idx) => {
        const def = RPG5E.getAttackDef(id);
        if (!def) return;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'spec-btn';
        b.dataset.atk = id;
        b.style.setProperty('--ac', def.color);
        b.title = def.name + ' (' + keys[idx] + '): ' + def.desc;
        b.innerHTML = '<b>' + def.short + '</b><kbd>' + keys[idx] + '</kbd><i class="spec-cd"></i>';
        b.onpointerdown = (e) => { e.preventDefault(); e.stopPropagation(); onUseSpecial(id); };
        host.appendChild(b);
      });
    }
    const cds = (ward.p && ward.p.specialCds) || {};
    for (const b of host.querySelectorAll('.spec-btn')) {
      const id = b.dataset.atk;
      const rem = cds[id] || 0;
      b.classList.toggle('cooling', rem > 0.05);
      const cdEl = b.querySelector('.spec-cd');
      if (cdEl) cdEl.textContent = rem > 0.05 ? Math.ceil(rem) + 's' : '';
    }
  }

  function updateHud5e(ward) {
    if (typeof RPG5E === 'undefined' || !ward) return;
    const c = ward.campaign;
    // Difficulty badge
    const db = document.getElementById('diffBadge');
    if (db) {
      const d = RPG5E.getDifficulty(c.difficulty);
      db.textContent = d.badge;
      db.dataset.diff = d.id;
      db.hidden = false;
    }
    // 5e Sheet button + pending picks badge
    const cb = document.getElementById('charBtn');
    if (cb) {
      const pend = RPG5E.pendingAbilityPicks(c) + RPG5E.pendingCompanionPicks(c);
      cb.classList.toggle('has-picks', pend > 0);
      cb.textContent = pend > 0 ? ('5e +' + pend) : '5e';
    }
    // Status conditions
    const cc = document.getElementById('condChips');
    if (cc) {
      const active = Object.entries(ward.p.conditions || {}).filter(([, v]) => v > 0.1);
      cc.hidden = active.length === 0;
      if (active.length) {
        cc.textContent = '';
        for (const [k, v] of active) {
          const def = RPG5E.CONDITIONS[k];
          if (!def) continue;
          const sp = document.createElement('span');
          sp.className = 'cond-chip';
          sp.style.borderColor = def.color;
          sp.style.color = def.color;
          sp.textContent = def.label + ' ' + Math.ceil(v) + 's';
          cc.appendChild(sp);
        }
      }
    }
    // Slim non-blocking 5e roll pill
    const rp = document.getElementById('rollPill');
    if (rp) {
      if (ward.rollEvents && ward.rollEvents.length) {
        const ev = ward.rollEvents.shift();
        rp.textContent = ev.text;
        rp.className = 'roll-pill ' + (ev.ok ? 'ok' : 'fail') + (ev.nat20 ? ' nat20' : '');
        rp.hidden = false;
        rollTimer = ward.t + 2.8;
      } else if (!rp.hidden && ward.t > rollTimer) {
        rp.hidden = true;
      }
    }
  }

  function renderSheetModal(campaign, ward, onSwitchDifficulty, onChanged) {
    const body = document.getElementById('rpgBody');
    if (!body || typeof RPG5E === 'undefined') return;
    const r = RPG5E.ensureRpg(campaign);
    const stats = RPG5E.getStats(campaign);
    const pendAbil = RPG5E.pendingAbilityPicks(campaign);
    const pendComp = RPG5E.pendingCompanionPicks(campaign);
    const lv = stats.level;

    body.textContent = '';

    // Summary bar
    const head = document.createElement('div');
    head.className = 'rpg-head';
    head.innerHTML =
      '<strong>Kaldreth · Lv ' + lv + ' Fighter (Battle Master)</strong>' +
      '<small>STR +' + stats.STR + ' · DEX +' + stats.DEX + ' · CON +' + stats.CON + ' · WIS +' + stats.WIS +
      ' · Perc +' + stats.perception + ' · Trap +' + stats.disableTrap + '</small>';
    body.appendChild(head);

    // Tabs
    const tabs = document.createElement('div');
    tabs.className = 'tavern-tabs';
    const defs = [
      ['attacks', 'Attacks'],
      ['abilities', 'Abilities' + (pendAbil ? ' (+' + pendAbil + ')' : '')],
      ['companions', 'Companions' + (pendComp ? ' (+' + pendComp + ')' : '')],
      ['difficulty', 'Difficulty']
    ];
    for (const [tid, lbl] of defs) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tavern-tab' + (activeTab === tid ? ' active' : '');
      b.textContent = lbl;
      b.onclick = () => { activeTab = tid; renderSheetModal(campaign, ward, onSwitchDifficulty, onChanged); };
      tabs.appendChild(b);
    }
    body.appendChild(tabs);

    const list = document.createElement('div');
    list.className = 'tavern-list rpg-list';

    if (activeTab === 'attacks') {
      const note = document.createElement('p');
      note.className = 'cloud-note';
      note.textContent = 'New Fighter/Godblade attack every 3rd Character Level (3, 6, 9, 12, 15, 18). Equip up to 3 for your HUD (keys Q / R / V).';
      list.appendChild(note);
      for (const atk of RPG5E.KALDRETH_ATTACKS) {
        const unlocked = lv >= atk.level;
        const equipped = r.equippedAttacks.includes(atk.id);
        const row = document.createElement('div');
        row.className = 'tavern-row' + (unlocked ? '' : ' locked');
        const info = document.createElement('div');
        info.className = 'tavern-info';
        info.innerHTML = '<strong>' + atk.name + ' <small>(Lv ' + atk.level + ' · ' + atk.cd + 's CD)</small></strong><small>' + atk.desc + '</small>';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cloud-btn tavern-act';
        btn.disabled = !unlocked;
        btn.textContent = !unlocked ? ('Lv ' + atk.level) : (equipped ? 'Equipped' : 'Equip');
        btn.onclick = () => {
          if (equipped) {
            r.equippedAttacks = r.equippedAttacks.filter(x => x !== atk.id);
          } else {
            if (r.equippedAttacks.length >= 3) r.equippedAttacks.shift();
            r.equippedAttacks.push(atk.id);
          }
          Levels.saveLocalCampaign(campaign);
          if (onChanged) onChanged();
          renderSheetModal(campaign, ward, onSwitchDifficulty, onChanged);
        };
        row.append(info, btn);
        list.appendChild(row);
      }
    } else if (activeTab === 'abilities') {
      const note = document.createElement('p');
      note.className = 'cloud-note';
      note.textContent = pendAbil > 0
        ? ('You have ' + pendAbil + ' Character Ability choice' + (pendAbil > 1 ? 's' : '') + ' to spend! (Earned every 4th level: 4, 8, 12, 16, 20.)')
        : ('Next Character Ability choice at Level ' + (Math.min(20, (Math.floor(lv / 4) + 1) * 4)) + '. Chosen so far: ' + r.abilities.length);
      list.appendChild(note);
      for (const ab of RPG5E.KALDRETH_ABILITIES) {
        const taken = r.abilities.filter(x => x === ab.id).length;
        const canPick = pendAbil > 0 && (ab.repeatable || taken === 0);
        const row = document.createElement('div');
        row.className = 'tavern-row';
        const info = document.createElement('div');
        info.className = 'tavern-info';
        info.innerHTML = '<strong>' + ab.name + (taken ? ' ×' + taken : '') + '</strong><small>' + ab.desc + '</small>';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cloud-btn tavern-act';
        btn.disabled = !canPick;
        btn.textContent = canPick ? 'Choose' : (taken && !ab.repeatable ? 'Learned' : 'Locked');
        btn.onclick = () => {
          r.abilities.push(ab.id);
          if (ward) ward.refreshStats();
          Levels.saveLocalCampaign(campaign);
          if (onChanged) onChanged();
          renderSheetModal(campaign, ward, onSwitchDifficulty, onChanged);
        };
        row.append(info, btn);
        list.appendChild(row);
      }
    } else if (activeTab === 'companions') {
      const rec = campaign.recruitedCompanions || [];
      const note = document.createElement('p');
      note.className = 'cloud-note';
      if (rec.length < 6) {
        note.textContent = 'Recruit all 6 companions (' + rec.length + '/6) to unlock Companion Special Ability picks every 2nd Character Level.';
      } else {
        note.textContent = pendComp > 0
          ? ('You have ' + pendComp + ' Companion Special Ability pick' + (pendComp > 1 ? 's' : '') + ' ready! Choose one companion ability below.')
          : ('All 6 companions recruited! Earn another Companion Special Ability pick every 2nd Character Level.');
      }
      list.appendChild(note);
      const manifest = Levels.getManifest();
      for (const cDef of (manifest && manifest.companions) || []) {
        const abils = RPG5E.COMPANION_ABILITIES[cDef.id] || [];
        const owned = r.companionAbilities[cDef.id] || [];
        const hdr = document.createElement('div');
        hdr.className = 'rpg-comp-hdr';
        hdr.textContent = cDef.name + ' — ' + cDef.title + (rec.includes(cDef.id) ? '' : ' (Not yet recruited)');
        list.appendChild(hdr);
        for (const ab of abils) {
          const has = owned.includes(ab.id);
          const canPick = pendComp > 0 && !has && rec.includes(cDef.id);
          const row = document.createElement('div');
          row.className = 'tavern-row';
          const info = document.createElement('div');
          info.className = 'tavern-info';
          info.innerHTML = '<strong>' + ab.name + '</strong><small>' + ab.desc + '</small>';
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'cloud-btn tavern-act';
          btn.disabled = !canPick;
          btn.textContent = has ? 'Learned' : (canPick ? 'Grant' : 'Locked');
          btn.onclick = () => {
            if (!r.companionAbilities[cDef.id]) r.companionAbilities[cDef.id] = [];
            r.companionAbilities[cDef.id].push(ab.id);
            if (ward) ward.refreshStats();
            Levels.saveLocalCampaign(campaign);
            if (onChanged) onChanged();
            renderSheetModal(campaign, ward, onSwitchDifficulty, onChanged);
          };
          row.append(info, btn);
          list.appendChild(row);
        }
      }
    } else if (activeTab === 'difficulty') {
      const note = document.createElement('p');
      note.className = 'cloud-note';
      note.textContent = 'Current difficulty: ' + RPG5E.getDifficulty(campaign.difficulty).label + '. Switching difficulty starts a fresh new game.';
      list.appendChild(note);
      for (const id of ['story', 'standard', 'planar']) {
        const d = RPG5E.DIFFICULTIES[id];
        const isCur = (campaign.difficulty || 'standard') === id;
        const row = document.createElement('div');
        row.className = 'tavern-row';
        const info = document.createElement('div');
        info.className = 'tavern-info';
        info.innerHTML = '<strong>' + d.label + '</strong><small>' + d.desc + '</small>';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cloud-btn tavern-act';
        btn.disabled = isCur;
        btn.textContent = isCur ? 'Active' : 'Switch (New Game)';
        btn.onclick = () => onSwitchDifficulty(id, true);
        row.append(info, btn);
        list.appendChild(row);
      }
    }

    body.appendChild(list);
  }

  return { renderTitleDifficulty, renderSpecialBar, updateHud5e, renderSheetModal };
})();
