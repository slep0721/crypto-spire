#!/usr/bin/env node
'use strict';

/**
 * Verifies that the integrated root `index.html` opens cleanly directly via `file://`
 * (zero CORS issues, zero external module fetches), mounts the WebGL2/Canvas2D stage,
 * activates the StS2 Enchantment + Content Pack + HookBus + MultiStreamRng core,
 * loads real-person protected portraits from `assets/`, and preserves unprefixed
 * legacy `localStorage` keys.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { pathToFileURL } = require('node:url');

const ROOT = path.resolve(__dirname, '..', '..');
const chromeBin = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].find((p) => p && fs.existsSync(p));

if (!chromeBin) {
  console.error('Chrome/Edge binary not found. Set CHROME_PATH.');
  process.exit(1);
}

(async () => {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cs-opt-file-'));
  const port = 9455 + Math.floor(Math.random() * 200);
  const fileUrl = pathToFileURL(path.join(ROOT, 'index.html')).href;
  const chrome = spawn(
    chromeBin,
    [
      '--headless=new',
      '--no-sandbox',
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      '--autoplay-policy=no-user-gesture-required',
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${userDataDir}`,
      fileUrl,
    ],
    { stdio: 'ignore' }
  );

  try {
    let wsUrl = null;
    for (let i = 0; i < 60; i++) {
      try {
        const list = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
        const page = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
        if (page) {
          wsUrl = page.webSocketDebuggerUrl;
          break;
        }
      } catch {}
      await new Promise((r) => setTimeout(r, 150));
    }
    assert.ok(wsUrl, 'Timed out waiting for Chrome DevTools');

    const ws = new WebSocket(wsUrl);
    await new Promise((r) => ws.addEventListener('open', r, { once: true }));
    let seq = 0;
    const pending = new Map();
    const errors = [];

    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) {
        const { res, rej } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) rej(new Error(msg.error.message));
        else res(msg.result);
      } else if (msg.method === 'Runtime.exceptionThrown') {
        errors.push(
          `${msg.params.exceptionDetails.text} ${msg.params.exceptionDetails.exception?.description || ''}`.trim()
        );
      }
    });

    const send = (method, params = {}) =>
      new Promise((res, rej) => {
        const id = ++seq;
        pending.set(id, { res, rej });
        ws.send(JSON.stringify({ id, method, params }));
      });

    const evalJs = async (expression) => {
      const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) {
        throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      }
      return r.result.value;
    };

    await send('Runtime.enable');
    for (let i = 0; i < 60; i++) {
      const ready = await evalJs(
        "Boolean(window.CSOpt && window.CSOpt.renderer && window.CSOpt.getDiagnostics().backend !== 'unmounted')"
      );
      if (ready) break;
      await new Promise((r) => setTimeout(r, 100));
    }

    const report = await evalJs(`(async () => {
      const diag0 = window.CSOpt.getDiagnostics();
      const core0 = window.CSOpt.getCoreDiagnostics();
      const hasRelics = ['rel_lighter', 'rel_cannon', 'rel_royal_seal', 'rel_boomerang', 'rel_damper']
        .every((id) => Boolean(GAME_DATA.relics[id]));
      const hasWither = Boolean(GAME_DATA.cards.cur_wither);
      const hasEvents = ['ev_spire_textbook', 'ev_choices_choices', 'ev_yesterday_self', 'ev_hidden_forest']
        .every((id) => GAME_DATA.events.some((e) => e.id === id));
      const hudExists = Boolean(document.getElementById('cs-opt-hud'));
      const homeBtn = document.querySelector('#scr-home .home-menu-btn:not(.continue-item)');
      const homeBtnBorderRight = homeBtn ? getComputedStyle(homeBtn).borderRightWidth : 'missing';

      // Home settings: backup button visible + quality mode switchable
      openSettingsModal();
      const backupHomeVisible = getComputedStyle(document.getElementById('btn-set-backup')).display !== 'none';
      setGameQualityMode('eco');
      const ecoActive = window.CSOpt.getDiagnostics().quality === 'eco' &&
        document.querySelector('#settings-quality-box [data-quality-opt="eco"]')?.classList.contains('is-active');
      setGameQualityMode('high');
      const highRestored = window.CSOpt.getDiagnostics().quality === 'high';
      closeSettingsModal();

      // Start Lee boss benchmark (skip intro overlay if visible)
      const pendingBench = window.CSOpt.startPhase0Benchmark('des_lee_boss');
      for (let i = 0; i < 20; i++) {
        const skip = document.querySelector('#lee-chamber-intro-overlay .lee-chamber-intro-skip');
        if (skip && typeof skip.click === 'function') { skip.click(); break; }
        await new Promise((r) => setTimeout(r, 80));
      }
      await pendingBench;
      await new Promise((r) => setTimeout(r, 350));

      // Combat settings: backup button MUST be hidden
      openSettingsModal();
      const backupCombatHidden = getComputedStyle(document.getElementById('btn-set-backup')).display === 'none';
      closeSettingsModal();

      // Verify map retains original v1.6.0 style (no cs-opt-paper override)
      showScreen('scr-map');
      const mapHasOptPaper = Boolean(document.querySelector('.parchment-wrap.cs-opt-paper'));
      showScreen('scr-combat');

      const diagCombat = window.CSOpt.getDiagnostics();
      const stageActive = document.body.classList.contains('cs-opt-stage-active');
      const hostHidden = document.getElementById('cs-opt-stage-host')?.hidden;
      const leeActor = window.CSOpt.bridge.view?.actors?.find((a) => a.kind === 'enemy');
      const leePortraitLoaded = await new Promise((resolve) => {
        const img = new Image();
        img.onload = () => resolve(img.naturalWidth > 0);
        img.onerror = () => resolve(false);
        img.src = leeActor?.portraitSrc || '';
      });

      // Verify legacy localStorage keys are NOT isolated under cs_opt:
      localStorage.setItem('cs_test_compat_key', 'ok');
      const directKey = Storage.prototype.getItem.call(localStorage, 'cs_test_compat_key');
      localStorage.removeItem('cs_test_compat_key');

      // Verify enchantment API works live on a hand card
      const strike = G.combat?.hand?.find((c) => c.type === 'attack') || G.deck?.find((c) => c.type === 'attack');
      const enchRes = strike ? window.CSOpt.enchantments.enchantCard(strike, 'ench_vigor', 1) : { ok: false };

      return {
        protocol: location.protocol,
        backend: diag0.backend,
        combatBackend: diagCombat.backend,
        activeRigs: diagCombat.activeRigs,
        stageActive,
        hostHidden,
        hudExists,
        homeBtnBorderRight,
        backupHomeVisible,
        backupCombatHidden,
        ecoActive,
        highRestored,
        mapHasOptPaper,
        hasRelics,
        hasWither,
        hasEvents,
        activeHooks: core0.activeHooks,
        leePortraitSrc: leeActor?.portraitSrc,
        leePortraitLoaded,
        legacyKeyDirect: directKey === 'ok',
        enchantOk: Boolean(enchRes.ok),
      };
    })()`);

    ws.close();
    console.log(JSON.stringify({ report, errors }, null, 2));

    assert.equal(errors.length, 0, `Runtime errors on file://: ${errors.join('; ')}`);
    assert.equal(report.protocol, 'file:');
    assert.ok(report.backend === 'webgl2' || report.backend === 'canvas2d', `Unexpected backend: ${report.backend}`);
    assert.equal(report.stageActive, true);
    assert.equal(report.hostHidden, false);
    assert.equal(report.hudExists, false, 'Debug HUD should be hidden by default');
    assert.equal(report.homeBtnBorderRight, '0px', 'Home menu buttons should remain borderless');
    assert.equal(report.backupHomeVisible, true, 'Backup button should show on home settings');
    assert.equal(report.backupCombatHidden, true, 'Backup button should hide in combat settings');
    assert.equal(report.ecoActive, true, 'Quality mode eco switch failed');
    assert.equal(report.highRestored, true, 'Quality mode high restore failed');
    assert.equal(report.mapHasOptPaper, false, 'Map should use classic v1.6.0 style');
    assert.equal(report.hasRelics, true);
    assert.equal(report.hasWither, true);
    assert.equal(report.hasEvents, true);
    assert.ok(report.activeHooks > 0);
    assert.equal(report.leePortraitSrc, 'assets/boss_lee.png');
    assert.equal(report.leePortraitLoaded, true);
    assert.equal(report.legacyKeyDirect, true);
    assert.equal(report.enchantOk, true);
    console.log('[PASS] Integrated v1.6.0 file:// Chrome verification passed!');
  } finally {
    chrome.kill();
    try {
      fs.rmSync(userDataDir, { recursive: true, force: true });
    } catch {}
  }
})();
