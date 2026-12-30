const { spawn } = require('child_process');
const path = require('path');
const http = require('http');
const fs = require('fs');
const os = require('os');

const ROOT_DIR = path.resolve(__dirname, '..');
const CHROME_PATHS = [
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
].filter(Boolean);
const chromeBin = CHROME_PATHS.find(p => fs.existsSync(p));
if (!chromeBin) throw new Error('Neither Chrome nor Edge found');

// Minimal static server serving 通訊網路/ on ephemeral localhost port
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.wav': 'audio/wav',
  '.css': 'text/css',
  '.js': 'application/javascript'
};
function startServer() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      const filePath = path.join(ROOT_DIR, urlPath === '/' ? 'index.html' : urlPath);
      if (!filePath.startsWith(ROOT_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.writeHead(404); res.end('Not found'); return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve({ srv, port: srv.address().port }));
  });
}

class CDPClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve);
      this.ws.addEventListener('error', reject);
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      }
    });
  }
  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expression) {
    const r = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) {
      throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text || 'JS eval error');
    }
    return r.result.value;
  }
  close() { try { this.ws.close(); } catch (e) {} }
}

const VIEWPORTS = [
  { name: 'Desktop-1280x720',       w: 1280, h: 720,  mobile: false },
  { name: 'Desktop-1440x900',       w: 1440, h: 900,  mobile: false },
  { name: 'Tablet-768x1024',        w: 768,  h: 1024, mobile: true  },
  { name: 'Mobile-Port-390x844',    w: 390,  h: 844,  mobile: true  },
  { name: 'Mobile-Narrow-360x740',  w: 360,  h: 740,  mobile: true  },
  { name: 'Mobile-Land-844x390',    w: 844,  h: 390,  mobile: true  },
  { name: 'Mobile-Short-640x340',   w: 640,  h: 340,  mobile: true  }
];

// Exercise the real SVG, both Canvas renderers, CSS transitions and cancellation.
async function checkArchive() {
  const check = (condition, message) => { if (!condition) throw new Error('Archive: ' + message); };
  showScreen('scr-select');
  selectHeroPreview('RSA');
  document.querySelector('.solo-route').click();
  document.querySelector('.solo-route').click();
  document.querySelector('.solo-route').click();
  embarkGame();
  check(G.hero.id === 'RSA' && G.act1Variant === 'archive', 'selection');
  G.floor = 1;
  await startCombatFromSnapshot(createEncounterRoomData('enemy',1,'en_ar_page'));
  const c = G.combat;
  check(document.querySelector('#scr-combat .theme-archive .archive-scene'), 'backdrop');
  const mechBar = document.getElementById('hero-mech-bar');
  check(mechBar && !mechBar.querySelector('.rsa-mode') && !mechBar.textContent.includes('破解'), 'hero bar hides exec counter by default');
  c.hand = [cloneCard('rsa_key')];
  renderCombat();
  await playCard(0,0);
  check(c.enemies[0].cipher === GAME_DATA.cards.rsa_key.cipher && c.enemies[0].hp === c.enemies[0].maxHp - GAME_DATA.cards.rsa_key.damage, 'attack + cipher');
  const cipherBar = document.querySelector(`#enemy-${c.enemies[0].uid} .unit-hp-cipher.show`);
  check(cipherBar && cipherBar.getBoundingClientRect().width > 0, 'cipher hp bar visible');
  const cipherBadge = document.querySelector(`#enemy-${c.enemies[0].uid} .mini-badge[data-icon-key="cipher"] svg`);
  check(cipherBadge && cipherBadge.getBoundingClientRect().width > 0, 'cipher enemy badge visible');
  c.enemies[0].cipher = c.enemies[0].hp;
  renderCombat();
  check(document.querySelector(`#enemy-${c.enemies[0].uid} .unit-hp-wrap.cipher-lethal`), 'cipher lethal glow');
  const hotLetters = document.querySelector('#hero-mech-bar .rsa-letters');
  check(hotLetters && hotLetters.textContent.includes('可破解') && hotLetters.getBoundingClientRect().width > 0, 'hot bar shows lethal hint');
  c.enemies[0].cipher = 3;
  renderCombat();
  await endPlayerTurn();
  c.energy = 20;
  c.hand = ['rsa_ink','rsa_bell','rsa_red','rsa_horizon','rsa_castle','rsa_aurora','rsa_moon','rsa_dawn','rsa_oath'].map(id => cloneCard(id));
  renderCombat();
  for (let i = 0; i < 9; i++) await playCard(0, -1);
  const rsaBadgeSvgs = new Set();
  for (const key of ['rsa_power_ward','rsa_power_sting','rsa_seal_pow','rsa_power_income','rsa_power_fort','rsa_power_aurora','rsa_power_quill','rsa_dawn_cipher','rsa_oath_cipher']) {
    const b = document.querySelector(`#hero-badges .mini-badge[data-icon-key="${key}"] svg`);
    check(b && b.getBoundingClientRect().width > 0 && b.getBoundingClientRect().height > 0, 'power badge ' + key);
    check(b && !b.innerHTML.includes('polygon points="16,3 27,16 16,29 5,16"'), key + ' uses dedicated icon instead of status.generic');
    if (b) rsaBadgeSvgs.add(b.innerHTML.replace(/csoi_\d+_/g, 'csoi_X_'));
  }
  check(rsaBadgeSvgs.size === 9, 'all 9 RSA hero status badges render distinct SVGs');
  c.hand = [cloneCard('rsa_answer')];
  c.energy = 3;
  const drawBefore = c.drawPile.length;
  const answerPromise = playCard(0, -1);
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  const injWraps = document.querySelectorAll('.inject-card-wrap');
  check(injWraps.length === 2 && !!document.querySelector('.inject-card-wrap .idp-draw'), 'rsa_answer triggers pile-insert animation');
  await answerPromise;
  check(c.drawPile.length === drawBefore + 2 && document.querySelectorAll('.inject-card-wrap').length === 0, 'rsa_answer completes pile insert and cleans up');
  // Verify hand-full injectStatusCard overflows visually to discard pile
  c.hand = Array.from({ length: HAND_LIMIT }, () => cloneCard('rsa_guard'));
  renderCombat();
  const discBefore = c.discardPile.length;
  const fullHandInj = injectStatusCard('st_wep', 'hand', document.getElementById('hero-unit'), actionToken);
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  const fullPill = document.querySelector('.inject-card-wrap .inject-dest-pill');
  check(fullPill && fullPill.classList.contains('idp-discard') && fullPill.textContent.includes('棄牌堆'), 'full-hand inject switches pill to discard pile');
  await fullHandInj;
  check(c.discardPile.length === discBefore + 1 && c.hand.length === HAND_LIMIT && document.querySelectorAll('.inject-card-wrap').length === 0, 'full-hand inject lands in discard pile and cleans up');
  c.archiveSealTurn = 1;
  renderCombat();
  const sealBadgeEl = document.querySelector('#hero-badges .mini-badge[data-icon-key="archive_seal"]');
  const sealSvg = sealBadgeEl?.querySelector('svg');
  check(sealBadgeEl && sealBadgeEl.classList.contains('mb-archive-seal') && sealBadgeEl.textContent.includes('-1') && sealSvg && sealSvg.getBoundingClientRect().width > 0 && sealSvg.getBoundingClientRect().height > 0, 'archive_seal hero badge visible');
  check(!sealSvg.innerHTML.includes('polygon points="16,3 27,16 16,29 5,16"'), 'archive_seal uses dedicated icon instead of status.generic');
  showHeroHoverInfo(document.getElementById('hero-unit'), false);
  check(document.getElementById('sts-info-popup').textContent.includes('封頁'), 'archive_seal hero hover info');
  hideInfoPopup();
  c.archiveSealTurn = 0;
  renderCombat();
  check(!document.querySelector('#hero-badges .mini-badge[data-icon-key="archive_seal"]'), 'archive_seal hero badge cleared');
  const enemy = c.enemies[0];
  const unit = document.getElementById('enemy-' + enemy.uid);
  const sprite = unit.querySelector(':scope > svg');
  for (const name of ['mirror','dial','author','jailer','keeper','past','future']) {
    const behavior = 'ar_' + name;
    const art = behavior + (name === 'mirror' ? '_RSA' : '');
    unit.querySelector(':scope > svg').outerHTML = getEnemySpriteSVG(art);
    const actor = {...enemy, behavior, art, mirrorRole:'RSA', turn:0};
    for (let turn=0; turn<4; turn++) {
      rollEnemyIntent(actor);
      playArchiveAction(actor, actor.intent, unit, turn);
      const effect = unit.querySelector('.archive-action');
      check(effect?.getAnimations().length, behavior + ' ' + actor.intent.cat);
      effect.getAnimations()[0].finish();
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      check(!unit.querySelector('.archive-action'), behavior + ' cleanup');
    }
  }
  unit.querySelector(':scope > svg').replaceWith(sprite);

  // Act 3 void dimension must restore the original SVG backdrop & Rift Gatekeeper bespoke debuff icons.
  G.endingMode = true;
  G.act = 3;
  G.floor = 3;
  await startCombatFromSnapshot(createEncounterRoomData('rift_boss', 3));
  const voidSvg = document.querySelector('#scr-combat .dungeon-scene.theme-void > .dungeon-bg-svg-void');
  check(voidSvg && getComputedStyle(voidSvg).display === 'block' && voidSvg.getBoundingClientRect().width > 0, 'Act 3 void SVG backdrop visible');
  check(document.getElementById('cs-opt-stage-host')?.hidden === true && !document.body.classList.contains('cs-opt-stage-active'), 'Act 3 hides canvas stage');
  const heroSvgVoid = document.querySelector('#hero-sprite svg');
  check(heroSvgVoid && getComputedStyle(heroSvgVoid).visibility === 'visible', 'Act 3 hero SVG visible');
  check(CSOpt.icons.mapStatusKey('rift_mouth') === 'status.rift_mouth'
    && CSOpt.icons.mapStatusKey('rift_eye') === 'status.rift_eye'
    && CSOpt.icons.mapStatusKey('rift_hand') === 'status.rift_hand', 'rift status icons map to bespoke keys');
  const riftMouthSvg = document.querySelector('#hero-badges .mini-badge[data-icon-key="rift_mouth"] svg');
  check(riftMouthSvg && riftMouthSvg.getBoundingClientRect().width >= 17 && riftMouthSvg.innerHTML.includes('#ff2a6d'), 'rift_mouth bespoke icon rendered');

  G.act = 2;
  G.combat.kind = 'final_boss';
  G.combat.enemies[0].hp = 0;
  winCombat();
  const room = document.getElementById('dev-room');
  check(room.open, 'Lee choice');
  exitToTitle(false);
  loadSavedGame();
  check(room.open && G.hero.id === 'RSA' && G.act1Variant === 'archive', 'reload');
  document.querySelector('#dev-actions button').click();
  check(G.relics.includes('rel_source_note') && document.querySelector('#dev-scene svg'), 'souvenir');
  for (const tab of document.querySelectorAll('#dev-tabs button')) {
    tab.click();
    check(document.querySelector('#dev-scene svg') && document.getElementById('dev-story').textContent, 'developer notes');
  }
  document.querySelector('#dev-note').value = '<b>登塔者</b>';
  document.querySelector('#dev-actions button').click();
  document.querySelector('#dev-actions button:last-child').click();
  check(!room.open && G.lootState.postLeeEnding, 'continue');
  exitToTitle(true);
  openStoryTimeline();
  const review = document.getElementById('dev-review');
  check(!review.hidden, 'unlock');
  review.click();
  check(room.open, 'replay');
  document.querySelector('#dev-actions button:last-child').click();
  closeStoryTimeline();
  soloRoute = 'random';
  previewHeroId = 'DES';
  embarkGame();
  check(document.getElementById('neow-speech').textContent.includes('<b>登塔者</b>') &&
    !localStorage.getItem(DEV_NOTE_KEY), 'plain text letter');
  exitToTitle(true);
}

async function checkLeeChamber() {
  const check = (ok, msg) => { if (!ok) throw new Error('Lee: ' + msg); };
  const frame = () => new Promise(requestAnimationFrame);
  const overlay = document.getElementById('lee-chamber-intro-overlay');
  const screen = document.getElementById('scr-combat');
  const canvas = document.getElementById('lee-fx-canvas');
  const clean = () => !leeChamberIntro && getComputedStyle(overlay).display === 'none'
    && !screen.classList.contains('lee-intro-combat-fade') && !screen.classList.contains('is-revealing');
  const errors = [];
  const capture = e => errors.push(e.message);
  window.addEventListener('error', capture);
  previewHeroId = 'DES';
  embarkGame();
  G.act = 2;
  const room = createEncounterRoomData('final_boss');
  const sprites = buildLeeFxSprites();
  check(sprites.glyphsP1[0].width === 264 && sprites.glyphsP2[0].height === 84 &&
    sprites.brazierGlowP1.width === 256 && sprites.nodeGlowRed.width === 96 &&
    sprites.sparkHaloGold.width === 64, 'sprite buffers');
  const run = startCombatFromSnapshot(room);
  const scene = screen.querySelector('.theme-final-lee');
  check(scene?.querySelector('.dungeon-bg-svg-lee.lee-v2-bg-svg .v2-eclipse-breathe'), 'v2 scene');
  check(leeChamberIntro?.playing && getComputedStyle(screen).opacity === '0' &&
    getComputedStyle(overlay).position === 'fixed' && isBusy, 'covered before first paint');
  const started = performance.now();
  while (leeChamberIntro?.playing && performance.now() - started < 7500) await frame();
  const introVid = document.getElementById('lee-chamber-intro-video');
  check(performance.now() - started > 4500 && overlay.classList.contains('is-fading') &&
    screen.classList.contains('is-revealing') && !G.combat.hand.length, '5s intro video before opening');
  check(introVid && introVid.videoWidth === 1920 && introVid.videoHeight === 1080, '1080p intro video loaded');
  check(bgmCurrentKey === 'boss_lee' && !bgmAudioPool.boss_lee.paused, 'Lee BGM playing');
  await run;
  check(clean() && !isBusy && G.combat.hand.length && getComputedStyle(screen).opacity === '1', 'opening cleanup');
  check(canvas.width > 0 && canvas.width <= Math.min(2560, canvas.parentElement.clientWidth * 2), 'DPR cap');
  G.combat.enemies[0].art = 'boss_final_awakened';
  syncDungeonBackdrops();
  await frame();
  await frame();
  check(leeFxPhase2 && scene.classList.contains('lee-phase2'), 'phase two');
  showScreen('scr-map');
  check(!leeFxRaf, 'background RAF stopped');
  window.__CRYPTO_SPIRE_APK__ = true;
  const skipped = startCombatFromSnapshot({ ...room, kind: 'boss' });
  await frame();
  check(overlay.classList.contains('is-low-power') && canvas.width > 0 && canvas.width <= Math.min(1280, canvas.parentElement.clientWidth), 'low power');
  const skip = overlay.querySelector('.lee-chamber-intro-skip');
  const rect = skip.getBoundingClientRect();
  check(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2) === skip, 'skip reachable');
  skip.click();
  await new Promise(r => setTimeout(r, 180));
  const ovMidOp = +getComputedStyle(overlay).opacity;
  check(ovMidOp > 0 && ovMidOp < 1, 'overlay mid-darken opacity ' + ovMidOp);
  await new Promise(r => setTimeout(r, 260));
  const scrMidOp = +getComputedStyle(screen).opacity;
  check(scrMidOp > 0 && scrMidOp < 1, 'screen mid-reveal opacity ' + scrMidOp);
  await skipped;
  check(clean() && !isBusy && G.combat.hand.length, 'skip cleanup');
  delete window.__CRYPTO_SPIRE_APK__;
  document.documentElement.classList.remove('is-native-apk');
  const quiet = startCombatFromSnapshot({ ...room, _mpQuietRestore: true });
  check(clean() && !MP.introWaiter, 'quiet restore');
  await quiet;
  for (const cancel of [() => actionToken++, () => showScreen('scr-map'), () => exitToTitle(false)]) {
    const aborted = startCombatFromSnapshot(room);
    cancel();
    await aborted;
    check(clean() && !isBusy, 'cancel cleanup');
  }
  window.removeEventListener('error', capture);
  check(!errors.length, errors.join(', '));
}

async function waitForDevTools(port, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json`);
      if (res.ok) {
        const list = await res.json();
        const page = list.find(t => t.type === 'page' && t.webSocketDebuggerUrl);
        if (page) return page.webSocketDebuggerUrl;
      }
    } catch (e) {}
    await new Promise(r => setTimeout(r, 150));
  }
  throw new Error('Timed out waiting for Chrome DevTools');
}

(async () => {
  const { srv, port } = await startServer();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cs-cdp-'));
  const debugPort = 9333 + Math.floor(Math.random() * 400);
  const chrome = spawn(chromeBin, [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    '--autoplay-policy=no-user-gesture-required',
    `--remote-debugging-port=${debugPort}`,
    `--user-data-dir=${userDataDir}`,
    `http://127.0.0.1:${port}/index.html`
  ], { stdio: ['ignore', 'pipe', 'pipe'] });
  let chromeErr = '';
  chrome.stderr.on('data', d => { chromeErr += d.toString(); });
  chrome.on('exit', code => { if (code) chromeErr += `\n[chrome exited ${code}]`; });

  let cdp = null;
  const failures = [];
  try {
    const wsUrl = await waitForDevTools(debugPort);
    cdp = new CDPClient(wsUrl);
    await cdp.ready;
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    // Wait until page loaded & GAME_DATA ready
    for (let i = 0; i < 40; i++) {
      const ready = await cdp.eval(`typeof GAME_DATA !== 'undefined' && typeof renderCombat === 'function'`);
      if (ready) break;
      await new Promise(r => setTimeout(r, 100));
    }

    if (process.argv.includes('--coop')) {
      await require('./helpers/coop_browser.cjs')(cdp);
      return;
    }
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1366, height: 768, deviceScaleFactor: 2, mobile: false
    });
    await cdp.eval(`(${checkArchive.toString()})()`);
    console.log('[PASS] Archive, RSA turn, Lee choice, reload, letter and replay');
    await cdp.eval(`(${checkLeeChamber.toString()})()`);
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 360, height: 740, deviceScaleFactor: 3, mobile: true
    });
    await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await cdp.eval(`(async () => {
      previewHeroId = 'DES';
      embarkGame();
      G.act = 2;
      const pending = startCombatFromSnapshot(createEncounterRoomData('final_boss'));
      const overlay = document.getElementById('lee-chamber-intro-overlay');
      const skip = overlay.querySelector('.lee-chamber-intro-skip');
      const rect = skip.getBoundingClientRect();
      const moon = document.querySelector('#scr-combat .v2-eclipse-breathe');
      if (!overlay.classList.contains('is-low-power') || getComputedStyle(moon).animationName !== 'none' ||
          document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2) !== skip) {
        throw new Error('Lee reduced motion or portrait skip failed');
      }
      skip.click();
      exitToTitle(false);
      await pending;
      if (isBusy || leeChamberIntro || leeFxRaf || !overlay.classList.contains('is-hidden')) {
        throw new Error('Lee fade persisted after exit');
      }
    })()`);
    await cdp.send('Emulation.setEmulatedMedia', { features: [] });
    console.log('[PASS] Lee v2 scene, intro, crossfade, skip, restore, reduced motion and cancellation');
    for (const vp of VIEWPORTS) {
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: vp.w, height: vp.h, deviceScaleFactor: 2, mobile: vp.mobile
      });
      await cdp.eval(`syncAppViewportHeight();`);
      await new Promise(r => setTimeout(r, 120));

      const selectionIssues = await cdp.eval(`(async () => {
        showScreen('scr-select');
        const problems = [];
        const rect = id => document.getElementById(id).getBoundingClientRect();
        for (const id of ['RSA','DES','3DES','AES']) {
          selectHeroPreview(id);
          if (id === 'RSA') await new Promise(r => setTimeout(r, 310));
          const info = document.querySelector('.solo-bio').getBoundingClientRect();
          const bar = rect('sel-asc-row'), row = rect('stone-row');
          if (info.bottom > bar.top || Math.abs(info.left - bar.left) > 1 || bar.bottom > innerHeight ||
              !info.height || !bar.height || row.left < 0 || row.right > innerWidth + 1 ||
              (bar.bottom > row.top && bar.right > row.left && row.right > bar.left)) {
            problems.push({id, info, bar, row});
          }
        }
        clearHeroPreview();
        return problems;
      })()`);
      if (selectionIssues.length) failures.push(`Selection ${vp.name}: ${JSON.stringify(selectionIssues)}`);

      // --- TEST A: AES Circular Orb Ring across 4, 6, 8, 10, 12, 16 slots & 1-enemy / 3-enemy / flank layouts ---
      for (const mode of ['solo', 'multi3', 'flank']) {
        const slotCounts = mode === 'solo' ? [4, 6, 8, 10, 12, 16] : [4, 8, 12];
        for (const maxS of slotCounts) {
          const res = await cdp.eval(`(async () => {
            previewHeroId = 'AES';
            embarkGame();
            G.relics = ['rel_fips', 'rel_ca', 'rel_iv', 'rel_wing_boots'];
            G.wingBootsCharges = 2;
            updateTopBar();
            const mkEn = (id, name, flank) => ({
              ...getEnemyTmpl(id), uid: id + '_' + Math.random().toString(36).slice(2,6),
              name, hp: 50, maxHp: 50, atk: 8, blkBase: 6, block: 0, str: 0, vuln: 0, weak: 0, poison: 0,
              artifact: 0, intangible: 0, turn: 0, flank: flank || null,
              intent: { cat: 'attack', baseDamage: 8, hits: 1, icon: '⚔️', label: '8', tip: 'attack' }
            });
            const enemies = '${mode}' === 'multi3'
              ? [mkEn('en_hc_thug', '黑巷打手'), mkEn('en_hc_pickpocket', '街巷竊密賊'), mkEn('en_hc_crier', '假訊號手')]
              : '${mode}' === 'flank'
              ? [mkEn('en_lee_left', 'Lee之左手', 'left'), mkEn('en_lee_right', 'Lee之右手', 'right')]
              : [mkEn('en_hc_pickpocket', '街巷竊密賊')];
            const roomData = { kind: '${mode}' === 'flank' ? 'elite' : 'normal', enemies, combatSeed: 123 };
            startCombatFromSnapshot(roomData);
            const C = G.combat;
            C.aesMaxSlots = ${maxS};
            const types = ['sub', 'shift', 'mix', 'key'];
            C.aesSlots = Array.from({ length: ${maxS} }, (_, i) => types[i % 4]);
            renderCombat();
            await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
            layoutAesOrbRing();

            const vw = window.innerWidth, vh = window.innerHeight;
            const hpRect = document.getElementById('hero-hp-wrap').getBoundingClientRect();
            const topRect = document.getElementById('sts-topbar').getBoundingClientRect();
            const slots = Array.from(document.querySelectorAll('#hero-mech-bar .aes-slot'));
            const rects = slots.map(s => {
              const r = s.getBoundingClientRect();
              return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, cx: r.left + r.width/2, cy: r.top + r.height/2, w: r.width };
            });
            let outOfBounds = [];
            let hpOverlaps = [];
            let orbOverlaps = [];
            for (let i = 0; i < rects.length; i++) {
              const r = rects[i];
              if (r.left < -1 || r.right > vw + 1 || r.top < topRect.bottom - 2 || r.bottom > vh + 1) {
                outOfBounds.push({ i, r, vw, vh, topB: topRect.bottom });
              }
              if (r.bottom > hpRect.top + 4) {
                hpOverlaps.push({ i, orbBottom: r.bottom, hpTop: hpRect.top });
              }
              for (let j = i + 1; j < rects.length; j++) {
                const d = Math.hypot(r.cx - rects[j].cx, r.cy - rects[j].cy);
                if (d < r.w * 0.78) {
                  orbOverlaps.push({ i, j, d: Math.round(d), w: Math.round(r.w) });
                }
              }
            }
            return {
              count: rects.length, orbW: rects[0]?.w || 0,
              css0: slots[0]?.style.cssText || '',
              heroId: G?.hero?.id, mbCls: document.getElementById('hero-mech-bar').className,
              scr: currentScreenId,
              outOfBounds, hpOverlaps, orbOverlaps: orbOverlaps.slice(0, 3)
            };
          })()`);

          if (res.count !== maxS || res.outOfBounds.length || res.hpOverlaps.length || res.orbOverlaps.length) {
            failures.push(`AES-Ring ${vp.name} ${mode} slots=${maxS}: ${JSON.stringify(res)}`);
          }
        }
      }

      // --- TEST B: Long-press / Hover Info Popup clamping (Hero with 8 buffs & Wang with 6+ cards) ---
      const tipRes = await cdp.eval(`(async () => {
        const C = G.combat;
        C.vuln = 99; C.weak = 99; C.frail = 99; C.bonusStr = 4; C.dexterity = 3; C.aesFocus = 5;
        C.aesFullFocus = 2; C.aesBuffer = 2; C.aesLoop = 1; C.aesEcho = 1; C.riftHandPenalty = true;
        renderCombat();
        const vw = window.innerWidth, vh = window.innerHeight;
        const heroEl = document.getElementById('hero-unit');
        showHeroHoverInfo(heroEl, false);
        const hr = document.getElementById('sts-info-popup').getBoundingClientRect();
        hideInfoPopup();

        // Enemy with maximum info cards (Primordial Wang)
        const wang = {
          ...getEnemyTmpl('en_primordial_wang'), uid: 'wang_t', hp: 666, maxHp: 666,
          atk: 45, blkBase: 0, block: 0, str: 99, vuln: 2, weak: 2, poison: 12, artifact: 1, intangible: 1,
          safetyCode: 6, invincibleCap: 133, invincibleLeft: 133,
          intent: { cat: 'attack', baseDamage: 45, hits: 1, skillName: '離散之拳', icon: '⚔️', label: '45' }
        };
        G.combat.enemies = [wang];
        renderCombat();
        const wEl = document.getElementById('enemy-' + wang.uid);
        showEnemyHoverInfo(wang, wEl);
        const wr = document.getElementById('sts-info-popup').getBoundingClientRect();
        hideInfoPopup();

        return {
          vw, vh,
          heroRect: { l: Math.round(hr.left), r: Math.round(hr.right), t: Math.round(hr.top), b: Math.round(hr.bottom) },
          wangRect: { l: Math.round(wr.left), r: Math.round(wr.right), t: Math.round(wr.top), b: Math.round(wr.bottom) },
          heroOk: hr.left >= 0 && hr.top >= 0 && hr.right <= vw + 1 && hr.bottom <= vh + 1 && hr.width > 50 && hr.height > 40,
          wangOk: wr.left >= 0 && wr.top >= 0 && wr.right <= vw + 1 && wr.bottom <= vh + 1 && wr.width > 50 && wr.height > 40
        };
      })()`);
      if (!tipRes.heroOk || !tipRes.wangOk) {
        failures.push(`InfoPopup ${vp.name}: ${JSON.stringify(tipRes)}`);
      }

      // --- TEST C: Mingen Turn 1 -> Turn 2 Awakening Animation Alignment ---
      const mingenRes = await cdp.eval(`(async () => {
        const mingen = {
          ...getEnemyTmpl('en_elite_kpa'), uid: 'm_test', name: '名恩獵手', isMingenVariant: true,
          mingenAwake: false, hp: 120, maxHp: 120, atk: 20, blkBase: 0, block: 0, str: 0,
          vuln: 0, weak: 0, poison: 0, artifact: 0, intangible: 0, turn: 1,
          intent: { cat: 'sleep', icon: '💤', label: '沉睡', tip: '沉睡中' }
        };
        G.combat.enemies = [mingen];
        renderCombat();
        // Start Mingen awakening and sample mid-animation geometry (do not await full finish yet)
        const p = playMingenAwakening(mingen, actionToken);
        await new Promise(r => setTimeout(r, 260));
        const ov = document.querySelector('.mingen-transformation');
        const vw = window.innerWidth, vh = window.innerHeight;
        const center = vw / 2;
        const measure = sel => {
          const el = ov?.querySelector(sel);
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return { cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: r.width, h: r.height, left: r.left, right: r.right, top: r.top, bottom: r.bottom };
        };
        const stage = measure('.mingen-tf-stage');
        const sigil = measure('.mingen-tf-sigil');
        const wave = measure('.mingen-tf-wave');
        const oldImg = measure('.mingen-tf-old');
        const newWrap = measure('.mingen-tf-new-wrap');
        const glint = measure('.mingen-tf-glint');
        // Abort cleanly
        actionToken++;
        await p;
        const dxStage = stage ? Math.abs(stage.cx - center) : 999;
        const dxSigil = (sigil && stage) ? Math.abs(sigil.cx - stage.cx) : 999;
        const dxWave = (wave && stage) ? Math.abs(wave.cx - stage.cx) : 999;
        const dxOld = (oldImg && stage) ? Math.abs(oldImg.cx - stage.cx) : 999;
        const dxNew = (newWrap && stage) ? Math.abs(newWrap.cx - stage.cx) : 999;
        const glintInside = !!(glint && newWrap && glint.cx >= newWrap.left && glint.cx <= newWrap.right && glint.cy >= newWrap.top && glint.cy <= newWrap.bottom);
        return {
          dxStage: +dxStage.toFixed(1), dxSigil: +dxSigil.toFixed(1), dxWave: +dxWave.toFixed(1),
          dxOld: +dxOld.toFixed(1), dxNew: +dxNew.toFixed(1), glintInside,
          ratioNew: newWrap ? +(newWrap.w / Math.max(1, newWrap.h)).toFixed(3) : 0
        };
      })()`);
      if (mingenRes.dxStage > 4 || mingenRes.dxSigil > 4 || mingenRes.dxWave > 4 || mingenRes.dxOld > 4 || mingenRes.dxNew > 4 || !mingenRes.glintInside) {
        failures.push(`MingenAlign ${vp.name}: ${JSON.stringify(mingenRes)}`);
      }

      // --- TEST D: Wang Challenger+ Animation Rendering ---
      const wangChpRes = await cdp.eval(`(async () => {
        const wang = {
          ...getEnemyTmpl('en_primordial_wang'), uid: 'wang_c', hp: 666, maxHp: 666,
          atk: 45, blkBase: 0, block: 0, str: 0, vuln: 0, weak: 0, poison: 0, artifact: 0, intangible: 0,
          safetyCode: 6, invincibleCap: 133, invincibleLeft: 133,
          intent: { cat: 'attack', baseDamage: 45, hits: 1, skillName: '離散之拳', icon: '⚔️', label: '45' }
        };
        G.combat.enemies = [wang];
        renderCombat();
        const bEl = document.getElementById('enemy-' + wang.uid);
        const hEl = document.getElementById('hero-unit');
        const p = playWangChallengerPlusAnimation(bEl, hEl, actionToken);
        await new Promise(r => setTimeout(r, 240));
        const fx = document.querySelector('.wang-chp-fx');
        const vw = window.innerWidth, vh = window.innerHeight;
        const banner = fx?.querySelector('.wang-chp-banner')?.getBoundingClientRect();
        const beamCount = fx?.querySelectorAll('.wang-chp-beam').length || 0;
        const stampCount = fx?.querySelectorAll('.wang-chp-stamp').length || 0;
        actionToken++;
        await p;
        const cleaned = !document.querySelector('.wang-chp-fx');
        return {
          beamCount, stampCount, cleaned,
          bannerInBounds: !!(banner && banner.left >= -2 && banner.right <= vw + 2 && banner.top >= 0 && banner.bottom <= vh)
        };
      })()`);
      if (wangChpRes.beamCount !== 3 || wangChpRes.stampCount !== 3 || !wangChpRes.cleaned || !wangChpRes.bannerInBounds) {
        failures.push(`WangChallenger+ ${vp.name}: ${JSON.stringify(wangChpRes)}`);
      }

      // --- TEST E: Co-op & Mobile RWD (items 8..12) ---
      const coopRwdRes = await cdp.eval(`(async () => {
        const overlaps = (a, b) => a && b && a.left < b.right - 0.5 && a.right > b.left + 0.5 && a.top < b.bottom - 0.5 && a.bottom > b.top + 0.5;
        const issues = [];
        const prevMp = { roomCode: MP.roomCode, room: MP.room, playerId: MP.playerId, isHost: MP.isHost, connected: MP.connected, players: MP.players, turnReadyMap: MP.turnReadyMap, votes: MP.votes, chestOffer: MP.chestOffer, chestPicks: MP.chestPicks };
        try {
          MP.roomCode = 'TEST'; MP.playerId = 'p1'; MP.isHost = true; MP.connected = true;
          MP.room = { code:'TEST', status:'lobby', maxPlayers:4, settings:{ ascension:0, act1Variant:'random', dreadMode:false, endingMode:false } };
          MP.players = [
            { playerId:'p1', name:'房主超長暱稱A', heroId:'AES', isHost:true, online:true, ready:true, state:{ hp:60, maxHp:80, block:10, alive:true, statusSummary:[{ id:'poodle', val:6 }] } },
            { playerId:'p2', name:'隊友小明', heroId:'DES', isHost:false, online:true, ready:true, state:{ hp:55, maxHp:75, block:5, alive:true, statusSummary:[{ id:'poodle', val:6 }] } },
            { playerId:'p3', name:'隊友小華', heroId:'3DES', isHost:false, online:true, ready:false, state:{ hp:70, maxHp:85, block:0, alive:true } },
            { playerId:'p4', name:'隊友阿強', heroId:'RSA', isHost:false, online:true, ready:true, state:{ hp:40, maxHp:78, block:0, alive:true } },
          ];
          MP.turnReadyMap = { p1:false, p2:true, p3:false, p4:true };
          previewHeroId = 'AES';
          embarkGame();
          G.isMultiplayer = true;
          G.relics = ['rel_fips', 'rel_ca', 'rel_iv', 'rel_wing_boots', 'rel_rsa', 'rel_pen_nib', 'rel_shuriken', 'rel_kunai', 'rel_anchor', 'rel_horn_cleat', 'rel_vajra', 'rel_odd_mushroom'];
          updateTopBar();

          // 8 & 9: 4-player combat bar vs relic bar + AES 4/8/12/16 orb ring vs allies
          const mkEn = (id, name, flank) => ({
            ...getEnemyTmpl(id), uid: id + '_' + Math.random().toString(36).slice(2,6),
            name, hp: 50, maxHp: 50, atk: 8, blkBase: 6, block: 0, str: 0, vuln: 0, weak: 0, poison: 0,
            artifact: 0, intangible: 0, turn: 0, flank: flank || null,
            intent: { cat: 'attack', baseDamage: 8, hits: 1, icon: '⚔️', label: '8', tip: 'attack' }
          });
          for (const mode of ['solo', 'multi3', 'flank']) {
            const enemies = mode === 'multi3'
              ? [mkEn('en_hc_thug', '打手'), mkEn('en_hc_pickpocket', '竊密賊'), mkEn('en_hc_crier', '假訊號')]
              : mode === 'flank'
              ? [mkEn('en_lee_left', '左手', 'left'), mkEn('en_lee_right', '右手', 'right')]
              : [mkEn('en_hc_pickpocket', '竊密賊')];
            startCombatFromSnapshot({ kind: mode === 'flank' ? 'elite' : 'normal', enemies, combatSeed: 321 });
            if (mode === 'flank') G.combat.pet = { hp: 6, maxHp: 6, name: '黑貴賓' };
            for (const maxS of [4, 8, 12, 16]) {
              G.combat.aesMaxSlots = maxS;
              G.combat.aesSlots = Array.from({ length: maxS }, (_, i) => ['sub','shift','mix','key'][i % 4]);
              renderCombat();
              mpRenderCombatBar();
              await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
              if (mode === 'solo' && maxS === 4) {
                Object.assign(MP.players[1].state, {handIds:['des_mp_trace+'], deckIds:['des_mp_trace+'], relicIds:G.relics});
                document.querySelector('#mp-combat-bar [data-ally-id="p2"]').click();
                const inspect = document.getElementById('mp-inspector');
                const body = document.getElementById('mp-inspect-body');
                const rect = inspect.getBoundingClientRect();
                if (!inspect.open || rect.left < 0 || rect.right > innerWidth || rect.top < 0 || rect.bottom > innerHeight ||
                    body.scrollWidth > body.clientWidth + 1 || !body.innerText.includes('追跡切割+')) issues.push('ally-inspector-clipped');
                body.querySelector('summary').click();
                mpHandleServerMessage({ type:'PLAYER_STATE_UPDATE', playerId:'p2', state:{...MP.players[1].state, hp:47} });
                if (!body.innerText.includes('47/75') || !body.querySelector('details[open]')) issues.push('inspector-stale');
                mpCloseInspector();
              }
              layoutAesOrbRing();
              const topR = document.getElementById('sts-topbar').getBoundingClientRect();
              const relR = document.getElementById('sts-relic-bar').getBoundingClientRect();
              const cbR = document.getElementById('mp-combat-bar').getBoundingClientRect();
              const hpR = document.getElementById('hero-hp-wrap').getBoundingClientRect();
              const stageR = document.getElementById('battle-stage').getBoundingClientRect();
              if (overlaps(cbR, relR)) issues.push('combat-bar overlaps relic-bar (' + mode + ')');
              if (stageR.top < cbR.bottom - 1) issues.push('stage-under-cb (' + mode + ' ' + Math.round(stageR.top) + '<' + Math.round(cbR.bottom) + ')');
              const allyRs = [...document.querySelectorAll('#battle-stage .party-ally')].map(el => el.getBoundingClientRect());
              allyRs.forEach((ar, idx) => {
                if (ar.top < cbR.bottom - 1) issues.push('ally' + idx + '-under-cb (' + mode + ' ' + Math.round(ar.top) + '<' + Math.round(cbR.bottom) + ')');
              });
              if (mode === 'flank' && maxS === 16) {
                const a1Act = document.querySelector('#battle-stage .party-ally[data-position="1"] .party-action');
                if (a1Act) {
                  a1Act.textContent = '格擋 +8';
                  const actR = a1Act.getBoundingClientRect();
                  if (actR.top < cbR.bottom - 1) issues.push('ally1-action-under-cb (' + Math.round(actR.top) + '<' + Math.round(cbR.bottom) + ')');
                  a1Act.textContent = '';
                }
                const petEl = document.getElementById('combat-pet');
                const rightEn = document.querySelector('.enemy-unit[data-flank="right"]')?.getBoundingClientRect();
                const leftEn = document.querySelector('.enemy-unit[data-flank="left"]')?.getBoundingClientRect();
                if (petEl && petEl.offsetWidth && overlaps(petEl.getBoundingClientRect(), rightEn)) issues.push('hero-pet-overlaps-right-flank');
                document.querySelectorAll('#battle-stage .party-ally .party-pet').forEach((pp, idx) => {
                  const pr = pp.getBoundingClientRect();
                  if (pr.width > 0 && overlaps(pr, leftEn)) issues.push('ally' + idx + '-pet-overlaps-left-flank');
                });
              }
              const orbRs = [...document.querySelectorAll('#hero-mech-bar .aes-slot')].map(el => el.getBoundingClientRect());
              for (let i = 0; i < orbRs.length; i++) {
                const o = orbRs[i];
                if (o.left < -1 || o.right > window.innerWidth + 1 || o.top < topR.bottom - 1 || o.bottom > hpR.top + 3) {
                  issues.push('aes-oob ' + mode + ' s=' + maxS + ' i=' + i);
                }
                if (overlaps(o, cbR)) issues.push('aes-cb ' + mode + ' s=' + maxS + ' i=' + i);
                for (let j = i + 1; j < orbRs.length; j++) {
                  const d = Math.hypot((o.left + o.right - orbRs[j].left - orbRs[j].right) / 2, (o.top + o.bottom - orbRs[j].top - orbRs[j].bottom) / 2);
                  if (d < o.width * 0.78) {
                    issues.push('aes-self-ov ' + mode + ' s=' + maxS + ' d=' + Math.round(d) + ' w=' + Math.round(o.width));
                    break;
                  }
                }
                for (let j = 0; j < allyRs.length; j++) {
                  if (overlaps(o, allyRs[j])) issues.push('aes-ally ' + mode + ' s=' + maxS + ' i=' + i + ' a=' + j);
                }
              }
            }
          }

          // 10: Shared chest panel must stay below topbar & relic bar, and inside viewport (B1 + B2)
          showScreen('scr-chest');
          syncAppViewportHeight();
          if (document.documentElement.style.getPropertyValue('--mp-cb-bottom')) issues.push('stale-mp-cb-bottom-on-chest');
          const topR2 = document.getElementById('sts-topbar').getBoundingClientRect();
          const inlineTopbarH = document.documentElement.style.getPropertyValue('--topbar-h');
          if (inlineTopbarH && Math.abs(parseFloat(inlineTopbarH) - topR2.bottom) > 1.5) {
            issues.push('stale-topbar-h:' + inlineTopbarH + '!=' + Math.round(topR2.bottom));
          }
          MP.chestOffer = { nodeId:'n1', goldAmt:40, relicIds:['rel_fips','rel_ca','rel_iv','rel_wing_boots'] };
          MP.chestPicks = { p1:'rel_fips' };
          mpOpenChestPicker();
          await new Promise(r => requestAnimationFrame(r));
          const relR2 = document.getElementById('sts-relic-bar').getBoundingClientRect();
          const chestR = document.getElementById('mp-chest-panel').getBoundingClientRect();
          if (chestR.top < topR2.bottom - 0.5) issues.push('chest-under-topbar ' + Math.round(chestR.top) + '<' + Math.round(topR2.bottom));
          if (overlaps(chestR, relR2)) issues.push('chest-overlaps-relic-bar ' + Math.round(chestR.top) + '<' + Math.round(relR2.bottom));
          if (chestR.bottom > window.innerHeight + 0.5) issues.push('chest-bottom-clipped ' + Math.round(chestR.bottom) + '>' + window.innerHeight);
          document.getElementById('mp-chest-panel').hidden = true;

          // 11: Lantern merchant portrait layout
          G.potions = ['pot_tainted', null, null];
          enterMerchant({ nodeId:'n_m', isWangShop:false, redeemed:false }, false);
          await new Promise(r => requestAnimationFrame(r));
          if (window.innerWidth <= 640 && window.innerHeight > window.innerWidth) {
            const fd = getComputedStyle(document.querySelector('.market-encounter')).flexDirection;
            const dw = document.querySelector('.market-dialog').getBoundingClientRect().width;
            if (fd !== 'column') issues.push('merchant-flex=' + fd);
            if (dw < Math.min(440, window.innerWidth * 0.9) - 2) issues.push('merchant-dlg-narrow=' + Math.round(dw));
          }

          // 12a: Lobby bottom controls pinned inside viewport
          showScreen('scr-mp-lobby');
          mpRenderLobby();
          await new Promise(r => requestAnimationFrame(r));
          const startR = document.getElementById('mp-btn-start').getBoundingClientRect();
          const readyR = document.getElementById('mp-btn-ready').getBoundingClientRect();
          if (startR.top < 0 || startR.bottom > window.innerHeight + 1 || startR.height === 0) issues.push('lobby-start-out-of-view');
          if (readyR.top < 0 || readyR.bottom > window.innerHeight + 1 || readyR.height === 0) issues.push('lobby-ready-out-of-view');

          const lobbyParts = ['#mp-btn-start', '#mp-btn-ready', '#mp-room-view .mp-ribbon-left',
            '#mp-room-code-badge', '.mp-squad-head', '#mp-player-grid', '#mp-btn-invite',
            '#mp-hero-info-card', '#mp-asc-capsule', '#mp-stone-row'];
          const boxes = lobbyParts.map(sel => document.querySelector(sel).getBoundingClientRect());
          boxes.forEach((box, i) => {
            if (!box.width || !box.height || box.left < -0.5 || box.top < -0.5 ||
                box.right > innerWidth + 0.5 || box.bottom > innerHeight + 0.5) {
              issues.push('lobby-out-of-view:' + lobbyParts[i]);
            }
            for (let j = 0; j < i; j++) {
              if (overlaps(box, boxes[j])) issues.push('lobby-overlap:' + lobbyParts[i] + '/' + lobbyParts[j]);
            }
          });
          const bio=boxes[lobbyParts.indexOf('#mp-hero-info-card')], asc=boxes[lobbyParts.indexOf('#mp-asc-capsule')];
          if (Math.abs(bio.left - asc.left) > 1 || asc.top < bio.bottom || asc.top-bio.bottom > 12) {
            issues.push('lobby-difficulty-not-below-bio');
          }
          if (document.querySelectorAll('#mp-stone-row .stone-btn svg').length !== 4 ||
              document.querySelectorAll('.mp-stone-pips .mp-pip svg').length !== MP.players.length ||
              !document.querySelector('.mp-pip.is-me.is-ready') || !document.querySelector('.mp-pip.is-ally')) {
            issues.push('lobby-missing-stones-or-pips');
          }
          if (!document.getElementById('btn-fs-float').classList.contains('hide')) issues.push('lobby-fullscreen-visible');

          // 12b: 4-player map bar buttons never clipped & single-row on desktop (B4)
          showScreen('scr-map');
          MP.votes = { p1: Object.keys(G.map.nodes)[0] };
          mpRenderMapBar();
          await new Promise(r => requestAnimationFrame(r));
          const mapBarR = document.getElementById('mp-map-bar').getBoundingClientRect();
          if (window.innerWidth >= 1024 && mapBarR.height > 52) {
            issues.push('map-bar-wrapped-desktop:h=' + Math.round(mapBarR.height));
          }
          document.querySelectorAll('#mp-map-bar .mp-map-right button').forEach(b => {
            const br = b.getBoundingClientRect();
            if (br.left < mapBarR.left - 1 || br.right > mapBarR.right + 1 || br.right > window.innerWidth + 1 || br.bottom > window.innerHeight + 1) {
              issues.push('map-btn-clipped:' + b.textContent.trim());
            }
          });
          document.getElementById('btn-return-loot').hidden = false;
          await new Promise(r => requestAnimationFrame(r));
          if (overlaps(document.getElementById('btn-return-loot').getBoundingClientRect(), document.getElementById('mp-map-bar').getBoundingClientRect())) {
            issues.push('map-return-loot-overlaps-bar');
          }
          document.getElementById('btn-return-loot').hidden = true;
        } finally {
          Object.assign(MP, prevMp);
          document.getElementById('mp-combat-bar').hidden = true;
          document.getElementById('mp-map-bar').hidden = true;
          document.getElementById('mp-chest-panel').hidden = true;
          if (G) G.isMultiplayer = false;
          syncMpCombatBarLayout();
        }
        return issues;
      })()`);
      if (coopRwdRes.length) {
        failures.push(`CoopRWD ${vp.name}: ${coopRwdRes.slice(0, 6).join('; ')}`);
      }

      console.log(`[PASS] ${vp.name.padEnd(22)} | AES rings (4..16, solo/multi3/flank) | Tooltips (${tipRes.heroRect.l},${tipRes.heroRect.t}..${tipRes.heroRect.r},${tipRes.heroRect.b}) | Mingen Δx=${mingenRes.dxSigil}px | Wang+ OK | CoopRWD ${coopRwdRes.length ? 'FAIL' : 'OK'}`);
    }

    // B1 post-loop check: exitToTitle clears inline --topbar-h and --mp-cb-bottom
    const b1ExitRes = await cdp.eval(`(() => {
      previewHeroId = 'AES'; embarkGame();
      document.documentElement.style.setProperty('--topbar-h', '46px');
      exitToTitle(false);
      return {
        topbarH: document.documentElement.style.getPropertyValue('--topbar-h'),
        cbBottom: document.documentElement.style.getPropertyValue('--mp-cb-bottom'),
        chestTop: document.documentElement.style.getPropertyValue('--chest-top')
      };
    })()`);
    if (b1ExitRes.topbarH || b1ExitRes.cbBottom || b1ExitRes.chestTop) {
      failures.push(`B1 exitToTitle stale CSS vars: ${JSON.stringify(b1ExitRes)}`);
    }

    if (failures.length > 0) {
      console.error('\nFAILURES DETECTED:');
      failures.forEach(f => console.error('  -', f));
      process.exitCode = 1;
    } else {
      console.log('\nALL 7 REAL-CHROME MULTI-VIEWPORT TESTS PASSED WITH ZERO OVERFLOW & ZERO MISALIGNMENT!');
    }
  } catch (e) {
    if (chromeErr) console.error('CHROME STDERR:', chromeErr.slice(0, 1200));
    throw e;
  } finally {
    if (cdp) cdp.close();
    try { chrome.kill(); } catch (e) {}
    srv.closeAllConnections();
    srv.close();
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch (e) {}
  }
})().catch(err => {
  console.error('CDP TEST ERROR:', err);
  process.exit(1);
});
