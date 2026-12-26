#!/usr/bin/env python3
"""
Permanent Playwright mobile + desktop regression suite for Kaldreth's Big Adventure.
Covers:
  1. Modal scrollability & HUD z-index/hiding across 5e Sheet (all tabs), Tavern, and Leaderboard
  2. Mid-map Tavern/Camp enter -> interact -> exit -> free movement -> level completion round-trip (Map 3 & Map 5)
  3. Sight-blocking doors: 0 doors on outdoor Map 1, clean dungeon door + subtle shroud + Perception + tap-to-open on Map 5
  4. Hidden/optional stashes never block level completion (all 28 maps, 4/5 save reload, bonus stash, last sneaky mob)
  5. Zero console errors, zero page errors, zero failed network requests
  6. SecUnit independent movement: separates from Cog in exploration & combat, engages on its own, respects closed sight doors
  7. Cog sprite has no baked-in SecUnit (single independent SecUnit)
  8. Autosave writes automatically and restores the exact run after a full reload
"""
import json
import os
import sys
from playwright.sync_api import sync_playwright

URL = os.environ.get("KALDRETH_URL", "https://kaldreth-preview.pages.dev/?qa=1")
OUT_DIR = "/workspace/kaldreth-verify"
os.makedirs(OUT_DIR, exist_ok=True)


def run_viewport(p, name, vp, is_mobile, take_shots=False):
    browser = p.chromium.launch(headless=True)
    context = browser.new_context(viewport=vp, has_touch=is_mobile, is_mobile=is_mobile)
    page = context.new_page()

    console_errors = []
    page_errors = []
    failed_reqs = []

    page.on("console", lambda msg: console_errors.append(msg.text) if msg.type == "error" else None)
    page.on("pageerror", lambda err: page_errors.append(str(err)))
    page.on("requestfailed", lambda req: failed_reqs.append(f"{req.url} {req.failure}"))
    page.on("response", lambda res: failed_reqs.append(f"HTTP {res.status} {res.url}") if res.status >= 400 and "/api/auth" not in res.url else None)

    page.goto(URL, wait_until="networkidle")
    page.wait_for_function("() => Boolean(window.__qa && typeof Telemetry !== 'undefined')")

    results = {"viewport": name, "checks": {}}

    # ------------------------------------------------------------------
    # CHECK 1: Map 1 (Hive Ward outdoor street) cleanliness — 0 sight doors, 0 UNSEEN CHAMBER
    # ------------------------------------------------------------------
    map1 = page.evaluate("""async () => {
        window.__qa.switchDifficulty('planar', false);
        await window.__qa.start(0, null);
        const w = window.__qa.ward;
        // Boost XP to Lv 6 so Cleave Q & Lunge R appear in #specBar (matching Curtis's screenshot)
        w.campaign.xp = 2600;
        w.campaign.partyLevel = 6;
        w.p.partyLevel = 6;
        w.campaign.recruitedCompanions = ['dargath','kaedryn','thorne','cog','ocosc','one-of-many'];
        if (w.refreshStats) w.refreshStats();
        return {
            order: w.level.order,
            sightDoors: (w.sightDoors || []).length,
            mode: window.__qa.mode,
            hasUnseenText: document.body.innerText.includes('UNSEEN CHAMBER'),
        };
    }""")
    page.wait_for_timeout(450)
    assert map1["sightDoors"] == 0, f"[{name}] Map 1 should have 0 sightDoors, got {map1['sightDoors']}"
    assert not map1["hasUnseenText"], f"[{name}] Found UNSEEN CHAMBER text in DOM"
    if take_shots:
        page.screenshot(path=f"{OUT_DIR}/fix_map1_clean.png")
    results["checks"]["map1_clean"] = map1

    # ------------------------------------------------------------------
    # CHECK 2: 5e Sheet modal scroll, touch-action, HUD hiding/z-index, and Close/Resume
    # ------------------------------------------------------------------
    # Confirm #specBar is visible during play first
    spec_playing = page.evaluate("""() => {
        const sb = document.getElementById('specBar');
        return sb ? { hidden: sb.hidden, count: sb.querySelectorAll('button').length, display: getComputedStyle(sb).display } : null;
    }""")
    assert spec_playing and spec_playing["count"] >= 2, f"[{name}] Expected >=2 special attack buttons in #specBar, got {spec_playing}"

    # Open 5e Sheet via #charBtn
    page.locator("#charBtn").click()
    page.wait_for_timeout(250)

    modal_hud_check = page.evaluate("""() => {
        const shade = document.getElementById('shade');
        const panel = document.getElementById('panel');
        const sb = document.getElementById('specBar');
        const rp = document.getElementById('rollPill');
        const shadeZ = parseInt(getComputedStyle(shade).zIndex || '0', 10);
        const sbStyle = sb ? getComputedStyle(sb) : null;
        const sbRect = sb ? sb.getBoundingClientRect() : { width: 0, height: 0 };
        const primary = document.getElementById('primary');
        const pRect = primary.getBoundingClientRect();
        return {
            shadeHidden: shade.hidden,
            shadeZ,
            specDisplay: sbStyle ? sbStyle.display : 'none',
            specVisibleArea: sbRect.width * sbRect.height,
            rollDisplay: rp ? getComputedStyle(rp).display : 'none',
            panelOverflow: getComputedStyle(panel).overflow,
            primaryVisible: pRect.bottom <= window.innerHeight + 1 && pRect.top >= 0 && pRect.height > 20,
            primaryText: primary.textContent.trim(),
        };
    }""")
    assert not modal_hud_check["shadeHidden"], f"[{name}] 5e Sheet modal did not open"
    assert modal_hud_check["specVisibleArea"] == 0, f"[{name}] #specBar still visible over modal: {modal_hud_check}"
    assert modal_hud_check["shadeZ"] >= 20, f"[{name}] #shade z-index too low: {modal_hud_check['shadeZ']}"
    assert modal_hud_check["primaryVisible"], f"[{name}] Resume button cut off outside viewport: {modal_hud_check}"

    # Test every tab of 5e Sheet: Attacks, Abilities, Companions, Difficulty
    tab_results = {}
    for tab_label in ["Abilities", "Companions", "Difficulty", "Attacks"]:
        tab_btn = page.locator("#rpgBody .tavern-tab", has_text=tab_label)
        tab_btn.click()
        page.wait_for_timeout(150)

        scroll_info = page.evaluate("""() => {
            const box = document.getElementById('rpgBlock');
            const cs = getComputedStyle(box);
            const before = box.scrollTop;
            const overflows = box.scrollHeight > box.clientHeight + 4;
            if (overflows) {
                box.scrollTop = box.scrollHeight;
            }
            const after = box.scrollTop;
            const rows = box.querySelectorAll('.tavern-row');
            const lastRow = rows.length ? rows[rows.length - 1] : null;
            const boxRect = box.getBoundingClientRect();
            const lastRect = lastRow ? lastRow.getBoundingClientRect() : null;
            const lastInView = lastRect ? (lastRect.bottom <= boxRect.bottom + 4 && lastRect.top >= boxRect.top - 4) : true;
            const primaryRect = document.getElementById('primary').getBoundingClientRect();
            return {
                overflowY: cs.overflowY,
                touchAction: cs.touchAction,
                scrollHeight: box.scrollHeight,
                clientHeight: box.clientHeight,
                overflows,
                before,
                after,
                rows: rows.length,
                lastInView,
                primaryInView: primaryRect.bottom <= window.innerHeight + 1,
            };
        }""")
        assert "pan-y" in scroll_info["touchAction"], f"[{name}] {tab_label} touch-action blocks scrolling: {scroll_info}"
        if scroll_info["overflows"]:
            assert scroll_info["after"] > scroll_info["before"], f"[{name}] {tab_label} failed to scroll: {scroll_info}"
            assert scroll_info["lastInView"], f"[{name}] {tab_label} last row not visible after scroll: {scroll_info}"
        assert scroll_info["primaryInView"], f"[{name}] {tab_label} Resume button not in viewport"
        tab_results[tab_label] = scroll_info

        if take_shots and tab_label == "Abilities":
            # Scroll partway down so screenshot proves scroll works + Resume button visible + zero HUD overlap
            page.evaluate("() => { const b = document.getElementById('rpgBlock'); b.scrollTop = Math.min(140, b.scrollHeight); }")
            page.wait_for_timeout(100)
            page.screenshot(path=f"{OUT_DIR}/fix_5e_sheet_scroll.png")

    # Click Resume (#primary) to verify 5e Sheet actually closes and resumes play
    page.locator("#primary").click()
    page.wait_for_timeout(200)
    after_rpg_close = page.evaluate("() => ({ mode: window.__qa.mode, shadeHidden: document.getElementById('shade').hidden })")
    assert after_rpg_close["mode"] == "play" and after_rpg_close["shadeHidden"], f"[{name}] 5e Sheet failed to close: {after_rpg_close}"
    results["checks"]["5e_sheet"] = {"hud": modal_hud_check, "tabs": tab_results, "closed": after_rpg_close}

    # Test Leaderboard modal z-index & scroll
    page.evaluate("() => window.__qa.overlay('board')")
    page.wait_for_timeout(200)
    board_ok = page.evaluate("""() => {
        const sb = document.getElementById('specBar');
        const bb = document.getElementById('boardBlock');
        return {
            specArea: sb ? sb.getBoundingClientRect().width * sb.getBoundingClientRect().height : 0,
            overflowY: getComputedStyle(bb).overflowY,
            touchAction: getComputedStyle(bb).touchAction,
        };
    }""")
    assert board_ok["specArea"] == 0 and board_ok["overflowY"] in ("auto", "scroll"), f"[{name}] Leaderboard check failed: {board_ok}"
    page.locator("#close").click()
    page.wait_for_timeout(150)
    results["checks"]["leaderboard"] = board_ok

    # ------------------------------------------------------------------
    # CHECK 3: Mid-map Tavern / Camp round-trip (Map 3 & Map 5)
    # ------------------------------------------------------------------
    tavern_results = {}
    for map_idx, label in [(2, "map3_lantern_market"), (4, "map5_belgroth_tombs")]:
        setup = page.evaluate("""async (idx) => {
            await window.__qa.start(idx, null);
            const w = window.__qa.ward;
            // Clear nearby enemies so we are out of combat and can enter tavern/camp
            for (const e of w.enemies) {
                if (Math.hypot(e.x - w.door.x, e.y - w.door.y) < 320) { e.hp = 0; w.p.kills++; }
            }
            w.lastCombatT = -999;
            w.p.x = w.door.x;
            w.p.y = w.door.y;
            return { door: w.door, tavern: w.level.tavern?.name };
        }""", map_idx)
        page.wait_for_timeout(250)

        # Enter tavern (tap #doorBtn on mobile, press KeyE on desktop)
        if is_mobile:
            door_btn = page.locator("#doorBtn")
            door_btn.wait_for(state="visible", timeout=3000)
            door_btn.dispatch_event("pointerdown")
        else:
            page.keyboard.press("KeyE")
        page.wait_for_timeout(250)

        in_tavern = page.evaluate("""() => {
            const sb = document.getElementById('specBar');
            const tb = document.getElementById('tavernBlock');
            const before = tb.scrollTop;
            if (tb.scrollHeight > tb.clientHeight + 4) tb.scrollTop = tb.scrollHeight;
            return {
                mode: window.__qa.mode,
                shadeHidden: document.getElementById('shade').hidden,
                heading: document.getElementById('heading').textContent,
                specArea: sb ? sb.getBoundingClientRect().width * sb.getBoundingClientRect().height : 0,
                overflows: tb.scrollHeight > tb.clientHeight + 4,
                scrolled: tb.scrollTop > before,
                touchAction: getComputedStyle(tb).touchAction,
            };
        }""")
        assert in_tavern["mode"] == "pause" and not in_tavern["shadeHidden"], f"[{name}] {label} failed to enter tavern: {in_tavern}"
        assert in_tavern["specArea"] == 0, f"[{name}] {label} #specBar visible over tavern!"
        if in_tavern["overflows"]:
            assert in_tavern["scrolled"], f"[{name}] {label} tavern failed to scroll: {in_tavern}"

        # Switch to Buy Goods tab inside tavern
        page.locator("#tavernBody .tavern-tab", has_text="Buy Goods").click()
        page.wait_for_timeout(150)

        # Exit tavern via #primary ("Return to ...")
        page.locator("#primary").click()
        page.wait_for_timeout(250)

        after_exit = page.evaluate("""() => {
            const w = window.__qa.ward;
            const p = w.p;
            const startX = p.x, startY = p.y;
            const blockedNow = w.blocked(p.x, p.y, p.r);
            // Simulate moving in all 4 directions to guarantee not stuck & not re-entering tavern
            const moves = {};
            for (const [dir, dx, dy] of [['R',1,0],['L',-1,0],['D',0,1],['U',0,-1]]) {
                const bx = p.x, by = p.y;
                for (let i = 0; i < 12; i++) w.update(1/60, { dx, dy, tap: false, use: false, heal: false, item: null, attack: false });
                moves[dir] = Math.round(Math.hypot(p.x - bx, p.y - by));
            }
            return {
                mode: window.__qa.mode,
                shadeHidden: document.getElementById('shade').hidden,
                hudInert: document.getElementById('hud').inert,
                doorCooldown: w.doorCooldown,
                blockedNow,
                moves,
                movedDirs: Object.values(moves).filter(v => v >= 5).length,
            };
        }""")
        assert after_exit["mode"] == "play" and after_exit["shadeHidden"] and not after_exit["hudInert"], f"[{name}] {label} stuck after leaving tavern: {after_exit}"
        assert not after_exit["blockedNow"], f"[{name}] {label} player blocked after leaving tavern: {after_exit}"
        assert after_exit["movedDirs"] >= 3, f"[{name}] {label} player could not move freely after leaving tavern: {after_exit}"

        # Verify level can still be completed cleanly (not soft-locked!)
        win_check = page.evaluate("""() => {
            const w = window.__qa.ward;
            for (const e of w.enemies) { e.hp = 0; }
            w.p.kills = w.goalEnemyCount();
            for (const b of w.boxes) { b.opened = true; }
            w.p.looted = w.boxes.length;
            for (let i = 0; i < 10; i++) w.update(0.15, { dx: 0, dy: 0 });
            return { finish: w.finish, ready: w.ready };
        }""")
        assert win_check["finish"] == "won", f"[{name}] {label} level victory soft-locked after tavern exit: {win_check}"
        tavern_results[label] = {"entered": in_tavern, "after_exit": after_exit, "win": win_check}

    results["checks"]["tavern_roundtrip"] = tavern_results

    # ------------------------------------------------------------------
    # CHECK 4 (mod25): Solid Walled-Off Sight-Blocking Door (Map 5 Belgroth Tombs)
    # ------------------------------------------------------------------
    door_setup = page.evaluate("""async () => {
        await window.__qa.start(4, null);
        if (window.__qa.mode === 'cutscene') window.__qa.skip();
        const w = window.__qa.ward;
        w.active = true;
        const sd = (w.sightDoors || [])[0];
        if (!sd) return { count: 0 };
        const inRoom = (pt) => pt.x >= sd.room.x && pt.x <= sd.room.x + sd.room.w && pt.y >= sd.room.y && pt.y <= sd.room.y + sd.room.h;
        // Clear mobs OUTSIDE the room so Kaldreth can test the door cleanly; keep mobs INSIDE alive to verify obscuration!
        for (const e of w.enemies) {
            if (!inRoom(e)) e.hp = 0;
        }
        // Place Kaldreth directly west (outside) of the vertical door
        w.p.x = sd.x - 32;
        w.p.y = sd.y + sd.h / 2;
        // Physically try to walk straight EAST through the closed door for 25 frames!
        for (let i = 0; i < 25; i++) w.update(0.05, { dx: 1, dy: 0 });
        const blockedStraightX = Math.round(w.p.x);
        const enteredStraight = inRoom(w.p);
        // Physically try to walk AROUND the door (north & east, then south & east) along the wall
        w.p.x = sd.x - 32; w.p.y = sd.y - 80;
        for (let i = 0; i < 30; i++) w.update(0.05, { dx: 1, dy: -0.3 });
        const enteredAroundNorth = inRoom(w.p);
        w.p.x = sd.x - 32; w.p.y = sd.y + sd.h + 120;
        for (let i = 0; i < 30; i++) w.update(0.05, { dx: 1, dy: 0.3 });
        const enteredAroundSouth = inRoom(w.p);

        // Position Kaldreth cleanly right outside the closed door for prompt + screenshot
        w.p.x = sd.x - 24;
        w.p.y = sd.y + sd.h / 2;
        for (let i = 0; i < 4; i++) w.update(0.05, { dx: 0, dy: 0 });

        const roomEnemies = w.enemies.filter(e => e.hp > 0 && inRoom(e));
        const roomChests = w.boxes.filter(b => inRoom(b));
        return {
            count: w.sightDoors.length,
            doorId: sd.id,
            doorName: sd.name,
            openedBefore: sd.opened,
            shroudAlphaBefore: sd.shroudAlpha,
            blockedStraightX,
            doorLeftX: sd.x,
            enteredStraight,
            enteredAroundNorth,
            enteredAroundSouth,
            roomEnemiesCount: roomEnemies.length,
            roomEnemiesAllShrouded: roomEnemies.every(e => w.isShrouded(e.x, e.y)),
            roomEnemiesAllIdle: roomEnemies.every(e => !e.wake),
            roomChestsCount: roomChests.length,
            roomChestsAllShrouded: roomChests.every(b => w.isShrouded(b.x, b.y)),
        };
    }""")
    page.wait_for_timeout(450)
    assert door_setup["count"] >= 1, f"[{name}] Map 5 should have a sight-blocking door"
    assert not door_setup["openedBefore"] and door_setup["shroudAlphaBefore"] >= 0.99, f"[{name}] Door should start closed & opaque: {door_setup}"
    assert not door_setup["enteredStraight"] and door_setup["blockedStraightX"] <= door_setup["doorLeftX"], f"[{name}] Player walked THROUGH closed door! {door_setup}"
    assert not door_setup["enteredAroundNorth"] and not door_setup["enteredAroundSouth"], f"[{name}] Player walked AROUND closed door! {door_setup}"
    assert door_setup["roomEnemiesCount"] >= 1 and door_setup["roomEnemiesAllShrouded"] and door_setup["roomEnemiesAllIdle"], f"[{name}] Room enemies not obscured/idle: {door_setup}"
    assert door_setup["roomChestsCount"] >= 1 and door_setup["roomChestsAllShrouded"], f"[{name}] Room chests not obscured: {door_setup}"

    near_door_state = page.evaluate("""() => {
        const w = window.__qa.ward;
        const sd = w.sightDoors[0];
        const rp = document.getElementById('revivePill');
        return {
            clueChecked: sd.clueChecked,
            nearSightDoor: Boolean(w.nearSightDoor),
            pillHidden: rp.hidden,
            pillText: rp.textContent,
            pillMode: rp.dataset.mode,
        };
    }""")
    assert near_door_state["clueChecked"], f"[{name}] Perception check did not run near dungeon door"
    assert near_door_state["nearSightDoor"] and not near_door_state["pillHidden"], f"[{name}] Contextual door prompt missing: {near_door_state}"
    if take_shots:
        page.screenshot(path=f"{OUT_DIR}/solid_door_closed.png")

    # Open the door via contextual pill tap (mobile) or KeyE (desktop)
    if is_mobile:
        page.locator("#revivePill").dispatch_event("pointerdown")
    else:
        page.keyboard.press("KeyE")
    page.wait_for_timeout(650)

    after_open = page.evaluate("""() => {
        const w = window.__qa.ward;
        const sd = w.sightDoors[0];
        const inRoom = (pt) => pt.x >= sd.room.x && pt.x <= sd.room.x + sd.room.w && pt.y >= sd.room.y && pt.y <= sd.room.y + sd.room.h;
        // Walk Kaldreth straight EAST through the opened doorway into d.room!
        for (let i = 0; i < 35; i++) w.update(0.05, { dx: 1, dy: 0 });
        const enteredAfterOpen = inRoom(w.p);
        const pxAfter = Math.round(w.p.x);
        const snap = w.serialize();
        return {
            opened: sd.opened,
            shroudAlpha: sd.shroudAlpha,
            enteredAfterOpen,
            pxAfter,
            roomLeftX: sd.room.x,
            savedOpenedDoors: snap.openedDoors || [],
        };
    }""")
    assert after_open["opened"] and after_open["shroudAlpha"] <= 0.05, f"[{name}] Dungeon door did not open/fade cleanly: {after_open}"
    assert after_open["enteredAfterOpen"], f"[{name}] Kaldreth could not walk into d.room after opening door: {after_open}"
    assert door_setup["doorId"] in after_open["savedOpenedDoors"], f"[{name}] Opened door ID not saved in snapshot: {after_open}"
    page.wait_for_timeout(200)
    if take_shots:
        page.screenshot(path=f"{OUT_DIR}/solid_door_open.png")
    results["checks"]["dungeon_door"] = {"setup": door_setup, "near": near_door_state, "after_open": after_open}


    # ------------------------------------------------------------------
    # CHECK 5 (mod24): hidden / optional stashes never block level completion
    # ------------------------------------------------------------------
    hidden_results = {}
    # 5a: every map — open only the non-hidden chests + defeat all required enemies -> level clears
    all_maps = page.evaluate("""async () => {
        const out = [];
        for (let i = 0; i < 28; i++) {
            await window.__qa.start(i, null);
            if (window.__qa.mode === 'cutscene') window.__qa.skip();
            const w = window.__qa.ward;
            const hidden = w.boxes.filter(b => b.hidden || b.optional);
            for (const e of w.enemies) if (!e.temporary) e.hp = 0;
            for (const b of w.boxes) if (!(b.hidden || b.optional)) b.opened = true;
            w.p.looted = w.boxes.filter(b => b.opened).length;
            w.p.hp = Math.max(1, w.p.hp);
            for (let k = 0; k < 6; k++) w.update(0.1, { dx: 0, dy: 0 });
            out.push({ map: i + 1, boxes: w.boxes.length, hidden: hidden.length, hiddenOptional: hidden.every(b => b.optional),
                       required: w.requiredChestCount(), reqLooted: w.requiredLooted(), finish: w.finish,
                       hud: document.getElementById('loot').textContent });
        }
        return out;
    }""")
    page.wait_for_timeout(300)
    all_maps[-1]["hud"] = page.evaluate("() => document.getElementById('loot').textContent")
    for m in all_maps:
        assert m["hiddenOptional"], f"[{name}] map {m['map']} hidden chest not optional: {m}"
        assert m["required"] == m["boxes"] - m["hidden"] and m["required"] >= 1, f"[{name}] required chest count wrong: {m}"
        assert m["finish"] == "won", f"[{name}] map {m['map']} soft-locked by hidden chest: {m}"
        if m is all_maps[-1]:
            assert m["hud"] == f"{m['required']}/{m['required']}", f"[{name}] HUD counter wrong: {m}"
    hidden_results["all_maps_hidden_count"] = sum(m["hidden"] for m in all_maps)
    hidden_results["all_maps_cleared"] = sum(1 for m in all_maps if m["finish"] == "won")

    # 5b: Curtis's 4/5 save — reload a snapshot with 9/9 kills and 4 visible chests opened, hidden 5th unopened
    save_reload = page.evaluate("""async () => {
        await window.__qa.start(2, null);
        if (window.__qa.mode === 'cutscene') window.__qa.skip();
        let w = window.__qa.ward;
        const hiddenIdx = w.boxes.findIndex(b => b.hidden);
        for (const e of w.enemies) if (!e.temporary) e.hp = 0;
        w.boxes.forEach((b, i) => { b.opened = i !== hiddenIdx; });
        w.p.looted = w.boxes.filter(b => b.opened).length;
        const snap = JSON.parse(JSON.stringify(w.serialize()));
        const before = { order: w.level.order, hiddenIdx, boxes: w.boxes.length, looted: w.p.looted };
        await window.__qa.start(2, snap);
        if (window.__qa.mode === 'cutscene') window.__qa.skip();
        w = window.__qa.ward;
        const restored = { looted: w.p.looted, opened: w.boxes.filter(b => b.opened).length,
                           hiddenStillUnopened: !w.boxes[hiddenIdx].opened, hiddenStillHidden: Boolean(w.boxes[hiddenIdx].hidden) };
        return { before, restored };
    }""")
    page.wait_for_timeout(900)
    after_reload = page.evaluate("""() => {
        const w = window.__qa.ward;
        return { finish: w.finish, mode: window.__qa.mode, hudLoot: document.getElementById('loot').textContent,
                 hudKills: document.getElementById('kills').textContent, required: w.requiredChestCount() };
    }""")
    assert save_reload["before"]["hiddenIdx"] >= 0, f"[{name}] Map 3 should have a hidden chest: {save_reload}"
    assert save_reload["restored"]["hiddenStillUnopened"] and save_reload["restored"]["hiddenStillHidden"], f"[{name}] restore changed hidden chest: {save_reload}"
    assert after_reload["finish"] == "won", f"[{name}] reloaded 4/5 save did not unlock completion: {after_reload}"
    assert after_reload["hudLoot"] == "4/4", f"[{name}] HUD after reload should read 4/4: {after_reload}"
    if take_shots:
        page.screenshot(path=f"{OUT_DIR}/mod24_save_reload_unlock.png")
    hidden_results["save_reload"] = {"save": save_reload, "after": after_reload}

    # 5c: finding & opening the hidden stash gives bonus feedback and never shows 5/4
    bonus = page.evaluate("""async () => {
        await window.__qa.start(2, null);
        if (window.__qa.mode === 'cutscene') window.__qa.skip();
        const w = window.__qa.ward;
        const hb = w.boxes.find(b => b.hidden);
        w.active = true;
        // keep one required enemy alive so the level does not end mid-check
        const alive = w.enemies.find(e => !e.temporary);
        for (const e of w.enemies) if (!e.temporary && e !== alive) e.hp = 0;
        for (const b of w.boxes) if (!(b.hidden || b.optional)) b.opened = true;
        w.p.looted = w.boxes.filter(b => b.opened).length;
        w.finish = '';
        // stand on the hidden stash: it reveals even without a Perception success
        w.p.x = hb.x; w.p.y = hb.y + 30;
        for (let k = 0; k < 4; k++) w.update(0.05, { dx: 0, dy: 0 });
        const revealed = Boolean(hb.revealed);
        w.near = hb;
        const opened = w.loot();
        for (let k = 0; k < 3; k++) w.update(0.05, { dx: 0, dy: 0 });
        const words = (w.words || []).map(x => x.msg || '').join(' | ');
        return { revealed, opened, openedFlag: hb.opened, words, hud: document.getElementById('loot').textContent,
                 required: w.requiredChestCount(), bonusLooted: w.bonusLooted(), finish: w.finish, looted: w.p.looted };
    }""")
    page.wait_for_timeout(300)
    bonus["hud"] = page.evaluate("() => document.getElementById('loot').textContent")
    assert bonus["revealed"] and bonus["opened"] and bonus["openedFlag"], f"[{name}] hidden stash could not be found/opened: {bonus}"
    assert "Hidden Stash!" in bonus["words"], f"[{name}] missing Hidden Stash feedback: {bonus}"
    assert bonus["hud"] == "4/4", f"[{name}] bonus stash broke HUD counter: {bonus}"
    hidden_results["bonus_stash"] = bonus

    # 5d: sneaky mob that is the last required foe reveals itself (never stuck at 8/9)
    sneaky = page.evaluate("""async () => {
        await window.__qa.start(2, null);
        if (window.__qa.mode === 'cutscene') window.__qa.skip();
        const w = window.__qa.ward;
        w.active = true;
        const s = w.enemies.find(e => e.sneaky && !e.temporary);
        if (!s) return { hasSneaky: false };
        s.revealed = false;
        for (const e of w.enemies) if (!e.temporary && e !== s) e.hp = 0;
        for (let k = 0; k < 4; k++) w.update(0.05, { dx: 0, dy: 0 });
        const revealedAsLast = Boolean(s.revealed);
        s.hp = 0;
        for (const b of w.boxes) if (!(b.hidden || b.optional)) b.opened = true;
        w.p.looted = w.boxes.filter(b => b.opened).length;
        for (let k = 0; k < 6; k++) w.update(0.1, { dx: 0, dy: 0 });
        return { hasSneaky: true, revealedAsLast, finish: w.finish };
    }""")
    assert sneaky["hasSneaky"] and sneaky["revealedAsLast"], f"[{name}] last sneaky mob stayed hidden: {sneaky}"
    assert sneaky["finish"] == "won", f"[{name}] level not cleared after last sneaky mob: {sneaky}"
    hidden_results["sneaky_last"] = sneaky
    results["checks"]["hidden_optional"] = hidden_results

    # ------------------------------------------------------------------
    # CHECK 6 (mod26): SecUnit moves independently of Cog (own steering, not tethered/orbiting Cog)
    # ------------------------------------------------------------------
    sec = page.evaluate("""async () => {
        window.__qa.switchDifficulty('planar', false);
        await window.__qa.start(8, null);
        if (window.__qa.mode === 'cutscene') window.__qa.skip();
        const w = window.__qa.ward;
        w.campaign.recruitedCompanions = ['dargath','kaedryn','thorne','cog'];
        w.campaign.activeCompanions = ['cog'];
        w.syncCompanions();
        const su = w.secUnit, cog = w.companions.find(c => c.id === 'cog'), p = w.p;
        if (!su || !cog) return { spawned: false };
        const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
        // Exploration: walk right; SecUnit should take point / flank on its own, away from Cog.
        for (let i = 0; i < 90; i++) w.update(1 / 30, { dx: 1, dy: 0 });
        for (let i = 0; i < 60; i++) w.update(1 / 30, {});
        const exploreSep = d(su, cog);
        // Combat: wake a revealed enemy; SecUnit should leave Cog and engage on its own.
        const foes = w.enemies.filter(e => e.hp > 0 && !(e.sneaky && !e.revealed) && !w.isShrouded(e.x, e.y));
        foes.sort((a, b) => d(a, p) - d(b, p));
        const foe = foes[0];
        // Put that foe ~170px from Kaldreth on the side away from Cog, and make sure it is awake & revealed.
        if (foe) {
            const side = cog.x > p.x ? -1 : 1;
            foe.x = p.x + side * 170; foe.y = p.y + 20; foe.wake = true; foe.revealed = true; foe.sneaky = false;
            if (w.blocked(foe.x, foe.y, 8)) { foe.x = p.x; foe.y = p.y + 170; }
        }
        const foeStart = foe ? [Math.round(foe.x), Math.round(foe.y)] : null;
        let maxCombatSep = 0, minFoeDist = Infinity, suPath = 0, prev = { x: su.x, y: su.y };
        for (let i = 0; i < 180; i++) {
            w.update(1 / 30, {});
            maxCombatSep = Math.max(maxCombatSep, d(su, cog));
            const live = w.enemies.filter(e => e.hp > 0);
            if (live.length) minFoeDist = Math.min(minFoeDist, ...live.map(e => d(su, e)));
            suPath += d(su, prev); prev = { x: su.x, y: su.y };
        }
        // Closed sight door: SecUnit must never enter a shrouded chamber (Map 5)
        await window.__qa.start(4, null);
        if (window.__qa.mode === 'cutscene') window.__qa.skip();
        const w5 = window.__qa.ward;
        w5.campaign.recruitedCompanions = ['dargath','kaedryn','thorne','cog'];
        w5.campaign.activeCompanions = ['cog'];
        w5.syncCompanions();
        const sd = (w5.sightDoors || [])[0];
        let enteredClosed = false;
        if (sd && w5.secUnit) {
            const s5 = w5.secUnit;
            if (sd.orientation === 'horizontal') { s5.x = sd.cx; s5.y = sd.y - 30; w5.p.x = sd.cx; w5.p.y = sd.y - 100; }
            else { s5.x = sd.x - 30; s5.y = sd.cy; w5.p.x = sd.x - 100; w5.p.y = sd.cy; }
            for (let i = 0; i < 300; i++) { w5.update(1 / 30, {}); if (!sd.opened && w5.isShrouded(s5.x, s5.y)) enteredClosed = true; }
        }
        return { spawned: true, foeStart, exploreSep: Math.round(exploreSep), maxCombatSep: Math.round(maxCombatSep),
                 minFoeDist: Math.round(minFoeDist), suPath: Math.round(suPath), enteredClosed, doorClosed: sd ? !sd.opened : null };
    }""")
    assert sec.get("spawned"), f"[{name}] Cog + SecUnit did not spawn: {sec}"
    assert sec["exploreSep"] >= 45, f"[{name}] SecUnit stayed glued to Cog while exploring: {sec}"
    assert sec["maxCombatSep"] >= 90, f"[{name}] SecUnit did not separate from Cog in combat: {sec}"
    assert sec["minFoeDist"] <= 70, f"[{name}] SecUnit never closed to melee range on its own: {sec}"
    assert not sec["enteredClosed"], f"[{name}] SecUnit entered a shrouded chamber behind a closed door: {sec}"
    results["checks"]["secunit_independent"] = sec

    # ------------------------------------------------------------------
    # CHECK 7 (mod27): Cog sprite has no baked-in SecUnit; exactly one (independent) SecUnit entity
    # ------------------------------------------------------------------
    dup = page.evaluate("""async () => {
        await window.__qa.start(2, null);
        if (window.__qa.mode === 'cutscene') window.__qa.skip();
        const w = window.__qa.ward;
        w.campaign.recruitedCompanions = ['dargath','cog'];
        w.campaign.activeCompanions = ['cog'];
        w.syncCompanions();
        const img = Art.pics.comp_cog0, m = Art.meta.comp_cog;
        // Count opaque pixels in the left third vs the rest: the old 46px-wide sprite had the grey mastiff on the left.
        const g = img.getContext('2d');
        const d = g.getImageData(0, 0, img.width, img.height).data;
        let minX = img.width, maxX = -1;
        for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) {
            if (d[(y * img.width + x) * 4 + 3] > 0) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); }
        }
        // Steel-grey mastiff colours that belonged to the baked-in SecUnit
        let greyDogPx = 0;
        for (let i = 0; i < d.length; i += 4) {
            const [r, gg, b, a] = [d[i], d[i+1], d[i+2], d[i+3]];
            if (a > 0 && Math.abs(r - 0x9a) < 6 && Math.abs(gg - 0xa9) < 6 && Math.abs(b - 0xbc) < 6) greyDogPx++;
        }
        return { cogSpriteW: img.width, metaW: m.w, contentW: maxX - minX + 1, greyDogPx,
                 secUnitEntities: w.secUnit ? 1 : 0, secUnitSprite: Boolean(Art.pics.secunit0 && Art.pics.secunit1),
                 cogActive: w.companions.some(c => c.id === 'cog') };
    }""")
    assert dup["cogActive"] and dup["secUnitEntities"] == 1, f"[{name}] Cog/SecUnit not both present: {dup}"
    assert dup["cogSpriteW"] <= 34 and dup["contentW"] <= 30, f"[{name}] Cog sprite still carries a baked-in SecUnit: {dup}"
    assert dup["greyDogPx"] == 0, f"[{name}] Cog sprite still contains the grey SecUnit mastiff pixels: {dup}"
    assert dup["secUnitSprite"], f"[{name}] independent SecUnit sprite missing: {dup}"
    if take_shots:
        page.evaluate("""() => { const w = window.__qa.ward; const cog = w.companions.find(c => c.id === 'cog');
            if (cog && w.secUnit) { w.secUnit.x = cog.x - 64; w.secUnit.y = cog.y + 6; w.secUnit.face = 1; } }""")
        page.wait_for_timeout(500)
        page.screenshot(path=f"{OUT_DIR}/single_secunit.png")
    results["checks"]["single_secunit"] = dup

    # ------------------------------------------------------------------
    # CHECK 8 (mod27): autosave happens automatically and restores the exact run after a full reload
    # ------------------------------------------------------------------
    page.evaluate("() => { try { localStorage.removeItem(Autosave.KEY); } catch {} }")
    page.evaluate("""async () => {
        await window.__qa.start(4, null);
        if (window.__qa.mode === 'cutscene') window.__qa.skip();
        const w = window.__qa.ward;
        for (let i = 0; i < 45; i++) w.update(1 / 30, { dx: 1, dy: 0 });
        // Open a chest if one exists so loot state is part of the restore check.
        if (w.boxes && w.boxes.length) { w.boxes[0].opened = true; w.p.looted = Math.max(w.p.looted, 1); }
    }""")
    page.wait_for_timeout(2600)   # no manual Save click: debounce + poll must write on their own
    auto = page.evaluate("""() => {
        const o = Autosave.readLocal();
        const w = window.__qa.ward;
        return { wrote: Boolean(o), writes: Autosave.stats.localWrites, reason: o && o.reason,
                 snap: o && { lvl: o.snapshot.levelId, x: o.snapshot.p.x, y: o.snapshot.p.y, hp: o.snapshot.p.hp,
                              gold: o.snapshot.p.gold, xp: o.snapshot.p.xp, boxes: o.snapshot.boxes.map(b => b.opened),
                              doors: o.snapshot.openedDoors || [] },
                 live: { lvl: w.level.id, x: Math.round(w.p.x * 100) / 100, y: Math.round(w.p.y * 100) / 100 } };
    }""")
    assert auto["wrote"] and auto["writes"] >= 1, f"[{name}] autosave did not write during gameplay: {auto}"
    page.evaluate("() => window.dispatchEvent(new Event('pagehide'))")
    auto["snap"] = page.evaluate("""() => { const s = Autosave.readLocal().snapshot; return { lvl: s.levelId, x: s.p.x, y: s.p.y, hp: s.p.hp,
        gold: s.p.gold, xp: s.p.xp, boxes: s.boxes.map(b => b.opened), doors: s.openedDoors || [] }; }""")
    page.reload(wait_until="networkidle")
    page.wait_for_function("() => Boolean(window.__qa && typeof Autosave !== 'undefined')")
    page.wait_for_timeout(1200)
    btn = page.evaluate("() => ({ hidden: document.getElementById('resumeBtn').hidden, src: (Autosave.pickLatest() || {}).src })")
    assert not btn["hidden"], f"[{name}] Continue button missing after reload: {btn}"
    assert btn["src"] == "local-autosave", f"[{name}] Continue did not pick the autosave: {btn}"
    page.click("#resumeBtn")
    page.wait_for_function("() => window.__qa.ward && window.__qa.mode !== 'title'")
    restored = page.evaluate("""() => { const w = window.__qa.ward; return { lvl: w.level.id, x: w.p.x, y: w.p.y, hp: w.p.hp,
        gold: w.p.gold, xp: w.p.xp, boxes: w.boxes.map(b => b.opened), doors: w.sightDoors.filter(d => d.opened).map(d => d.id) }; }""")
    exp = auto["snap"]
    same = (restored["lvl"] == exp["lvl"] and abs(restored["x"] - exp["x"]) < 0.01 and abs(restored["y"] - exp["y"]) < 0.01
            and restored["hp"] == exp["hp"] and restored["gold"] == exp["gold"] and restored["xp"] == exp["xp"]
            and restored["boxes"] == exp["boxes"] and restored["doors"] == exp["doors"])
    assert same, f"[{name}] reload did not restore the autosaved run: expected {exp}, got {restored}"
    if take_shots:
        page.screenshot(path=f"{OUT_DIR}/autosave_restored.png")
    results["checks"]["autosave"] = {"auto": auto, "continue": btn, "restored": restored}

    results["console_errors"] = console_errors
    results["page_errors"] = page_errors
    results["failed_reqs"] = failed_reqs
    browser.close()

    assert not console_errors, f"[{name}] Console errors: {console_errors}"
    assert not page_errors, f"[{name}] Page errors: {page_errors}"
    assert not failed_reqs, f"[{name}] Failed requests: {failed_reqs}"
    return results


def main():
    all_res = []
    with sync_playwright() as p:
        all_res.append(run_viewport(p, "phone_390x844", {"width": 390, "height": 844}, True, take_shots=True))
        all_res.append(run_viewport(p, "phone_360x800", {"width": 360, "height": 800}, True, take_shots=False))
        all_res.append(run_viewport(p, "desktop_1280x800", {"width": 1280, "height": 800}, False, take_shots=False))

    out_json = f"{OUT_DIR}/mobile_regression_results.json"
    with open(out_json, "w") as f:
        json.dump(all_res, f, indent=2)
    print(f"ALL 3 VIEWPORTS PASSED! Results saved to {out_json}")
    for r in all_res:
        print(f"  - {r['viewport']}: 0 console errors, 0 page errors, 0 failed reqs, checks={list(r['checks'].keys())}")


if __name__ == "__main__":
    main()
