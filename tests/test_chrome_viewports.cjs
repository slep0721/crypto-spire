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
    for (const vp of VIEWPORTS) {
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: vp.w, height: vp.h, deviceScaleFactor: 2, mobile: vp.mobile
      });
      await cdp.eval(`syncAppViewportHeight();`);
      await new Promise(r => setTimeout(r, 120));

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

      console.log(`[PASS] ${vp.name.padEnd(22)} | AES rings (4..16, solo/multi3/flank) | Tooltips (${tipRes.heroRect.l},${tipRes.heroRect.t}..${tipRes.heroRect.r},${tipRes.heroRect.b}) | Mingen Δx=${mingenRes.dxSigil}px | Wang+ OK`);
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
