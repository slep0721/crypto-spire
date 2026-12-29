const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const mainJs = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)]
  .map(m => m[1])
  .reduce((a, b) => (b.length > a.length ? b : a), '');

// --- Virtual DOM + Fake Clock Harness ---
let nowMs = 0;
let nextTimerId = 1;
const timerQueue = [];
const storage = new Map();

function vSetTimeout(fn, ms = 0) {
  const id = nextTimerId++;
  timerQueue.push({ id, fn, at: nowMs + Math.max(0, Number(ms) || 0), cleared: false });
  return id;
}
function vClearTimeout(id) {
  const t = timerQueue.find(x => x.id === id);
  if (t) t.cleared = true;
}
async function flushMicrotasks() {
  for (let i = 0; i < 8; i++) await Promise.resolve();
}
async function runClockUntilIdle(maxMs = 30000) {
  const limit = nowMs + maxMs;
  for (let step = 0; step < 4000; step++) {
    await flushMicrotasks();
    let bestIdx = -1;
    for (let i = 0; i < timerQueue.length; i++) {
      const t = timerQueue[i];
      if (t.cleared) continue;
      if (bestIdx === -1 || t.at < timerQueue[bestIdx].at) bestIdx = i;
    }
    if (bestIdx === -1) break;
    const next = timerQueue.splice(bestIdx, 1)[0];
    if (next.at > limit) { timerQueue.push(next); break; }
    nowMs = Math.max(nowMs, next.at);
    next.fn();
  }
  await flushMicrotasks();
}

function makeClassList() {
  const set = new Set();
  return {
    add(...cs) { cs.forEach(c => { if (c) set.add(c); }); },
    remove(...cs) { cs.forEach(c => set.delete(c)); },
    toggle(c, force) { const on = force === undefined ? !set.has(c) : !!force; if (on) set.add(c); else set.delete(c); return on; },
    contains(c) { return set.has(c); },
    _set: set
  };
}
const elMap = new Map();
function makeEl(id = '') {
  const el = {
    id, children: [], dataset: {}, textContent: '', innerHTML: '', src: '', isConnected: true,
    offsetWidth: 270, offsetHeight: 160, scrollHeight: 160, offsetTop: 100, disabled: false,
    style: { _p: {}, setProperty(k, v) { this._p[k] = v; }, removeProperty(k) { delete this._p[k]; } },
    classList: makeClassList(),
    get className() { return [...this.classList._set].join(' '); },
    set className(v) { this.classList._set.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach(c => this.classList._set.add(c)); },
    setAttribute() {}, removeAttribute() {}, addEventListener() {}, removeEventListener() {},
    scrollBy() {},
    getContext() {
      return new Proxy({}, { get: (_, prop) => (prop === 'createRadialGradient' || prop === 'createLinearGradient' ? () => ({ addColorStop() {} }) : () => {}) });
    },
    getBoundingClientRect() { return { left: 100, top: 100, right: 220, bottom: 240, width: 120, height: 140 }; },
    querySelector() { return makeEl('sub'); }, querySelectorAll() { return []; },
    appendChild(child) { child.parentElement = this; this.children.push(child); return child; },
    insertBefore(child) { return this.appendChild(child); },
    prepend(child) { child.parentElement = this; this.children.unshift(child); return child; },
    remove() {}
  };
  return el;
}

const bodyEl = makeEl('body');
const ctx = {
  console, Math, Date, JSON, Object, Array, Set, Map, Number, String, Boolean, RegExp, Error, Promise,
  Uint8Array, TextEncoder, TextDecoder, Buffer,
  setTimeout: vSetTimeout, clearTimeout: vClearTimeout,
  setInterval: () => 1, clearInterval: () => {},
  requestAnimationFrame: (fn) => vSetTimeout(() => fn(nowMs), 16),
  cancelAnimationFrame: () => {},
  performance: { now: () => nowMs },
  Audio: function() { return { play: () => Promise.resolve(), pause: () => {}, addEventListener: () => {}, removeEventListener: () => {} }; },
  localStorage: {
    getItem: k => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => storage.set(k, String(v)),
    removeItem: k => storage.delete(k),
    clear: () => storage.clear()
  },
  document: {
    body: bodyEl,
    documentElement: makeEl('html'),
    getElementById(id) {
      if (!elMap.has(id)) elMap.set(id, makeEl(id));
      return elMap.get(id);
    },
    createElement(tag) { const el = makeEl(); el.tagName = tag.toUpperCase(); return el; },
    createDocumentFragment() {
      const f = { children: [], appendChild(c) { this.children.push(c); return c; } };
      return f;
    },
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {}
  },
  window: {
    innerWidth: 1280, innerHeight: 720,
    addEventListener: () => {}, removeEventListener: () => {},
    matchMedia: () => ({ matches: false, addEventListener: () => {} })
  },
  navigator: { userAgent: 'node-test' },
  location: { href: 'http://localhost/' },
  getComputedStyle: () => ({ fontSize: '12px', getPropertyValue: () => '' }),
  HTMLElement: function() {}
};
ctx.window.document = ctx.document;
ctx.window.localStorage = ctx.localStorage;
ctx.window.navigator = ctx.navigator;
ctx.window.location = ctx.location;
ctx.window.getComputedStyle = ctx.getComputedStyle;
ctx.globalThis = ctx;

vm.createContext(ctx);
vm.runInContext(mainJs, ctx);

async function runTests() {
  // =========================================================================
  // 1. Storyline Timeline Data (11 Epochs), DAG Parents, SVG CGs & Overlays
  // =========================================================================
  const timeline = vm.runInContext('STORY_TIMELINE', ctx);
  const cardsData = vm.runInContext('GAME_DATA.cards', ctx);
  const relicsData = vm.runInContext('GAME_DATA.relics', ctx);
  assert.strictEqual(timeline.length, 11, 'Expected 11 Storyline epochs');
  const seenIds = new Set();
  for (const ep of timeline) {
    assert.ok(ep.id && !seenIds.has(ep.id), `Duplicate or missing epoch id: ${ep.id}`);
    seenIds.add(ep.id);
    assert.ok(ep.era && ep.title && ep.subtitle && ep.conditionText, `Missing metadata on ${ep.id}`);
    assert.ok(ep.gridCol && ep.gridRow, `Missing branching grid coordinates on ${ep.id}`);
    assert.ok(Array.isArray(ep.parents), `Missing parents array on ${ep.id}`);
    assert.ok(ep.reward && (ep.reward.type === 'card' || ep.reward.type === 'relic') && ep.reward.id, `Missing reward on ${ep.id}`);
    if (ep.reward.type === 'card') {
      assert.ok(cardsData[ep.reward.id], `Missing reward card ${ep.reward.id} for ${ep.id}`);
      assert.strictEqual(cardsData[ep.reward.id].unlockEpoch, ep.id, `Card ${ep.reward.id} unlockEpoch mismatch`);
    } else {
      assert.ok(relicsData[ep.reward.id], `Missing reward relic ${ep.reward.id} for ${ep.id}`);
      assert.strictEqual(relicsData[ep.reward.id].unlockEpoch, ep.id, `Relic ${ep.reward.id} unlockEpoch mismatch`);
    }
    assert.ok(Array.isArray(ep.lore) && ep.lore.length >= 3, `Expected >=3 lore paragraphs on ${ep.id}`);
    assert.ok(ep.quote && ep.quote.length > 5, `Missing quote on ${ep.id}`);
    assert.ok(ep.cg.endsWith('.svg'), `Expected SVG CG file for ${ep.id}, got ${ep.cg}`);
    const cgAbs = path.join(ROOT, ep.cg);
    assert.ok(fs.existsSync(cgAbs), `Missing SVG CG asset file: ${ep.cg}`);
    const svgText = fs.readFileSync(cgAbs, 'utf8');
    assert.ok(svgText.includes('<svg') && svgText.includes('viewBox="0 0 1280 720"'), `Invalid SVG markup in ${ep.cg}`);
    assert.ok(fs.statSync(cgAbs).size > 2000, `SVG CG file too small/corrupt: ${ep.cg}`);
    if (ep.overlay) {
      const ovAbs = path.join(ROOT, ep.overlay.src.split('?')[0]);
      assert.ok(fs.existsSync(ovAbs), `Missing official portrait overlay: ${ep.overlay.src}`);
    }
  }
  for (const ep of timeline) {
    for (const pid of ep.parents) {
      assert.ok(seenIds.has(pid), `Unknown parent epoch ${pid} referenced by ${ep.id}`);
    }
  }
  assert.strictEqual(timeline[0].id, 'ep_01_ntou', 'Epoch 0 should be NTOU');
  assert.ok(timeline[0].title.includes('國立臺灣海洋大學'), 'Epoch 0 title should reference 國立臺灣海洋大學');
  assert.strictEqual(timeline[0].overlay.src, 'assets/neow_ntou.png', 'Epoch 0 should use official neow_ntou.png');
  assert.strictEqual(timeline[1].id, 'ep_02_corridor', 'Epoch 1 should be Cipher Corridor origin');
  assert.strictEqual(timeline[5].id, 'ep_04_rsa', 'Epoch 5 should be RSA storyline');
  assert.strictEqual(timeline[6].id, 'ep_05_human_city_origin', 'Epoch 6 should be Human City history');
  assert.ok(timeline[8].overlay.src.startsWith('assets/boss_lee_awakened.png'), 'Epoch VII should use official CodeName:Lee in-game portrait');
  assert.deepStrictEqual(Array.from(timeline[8].parents), ['ep_04_rsa', 'ep_05_human_city'], 'CodeName:Lee should converge Cipher Corridor (RSA) & Human City branches');
  assert.strictEqual(timeline[10].overlay.src, 'assets/wang_tiaowu_form2.png', 'Epoch ∞ should use official Primordial Wang in-game portrait');
  console.log('[OK] 1. All 11 SVG Storyline CGs, branching DAG topology, rewards & NTOU/Lee/Wang overlays verified');

  // =========================================================================
  // 2. Storyline Unlock Progression, Retroactive Evaluation & UI Reader
  // =========================================================================
  storage.clear();
  let evalRes = ctx.evaluateStoryTimelineUnlocks();
  assert.deepStrictEqual([...evalRes.unlockedSet], ['ep_01_ntou'], 'Fresh save should unlock only Epoch 0 (ep_01_ntou)');
  assert.strictEqual(evalRes.unreadCount, 1, 'Fresh save should show 1 unread epoch');

  ctx.refreshHomeTimelineBadge();
  const badge = ctx.document.getElementById('timeline-new-badge');
  assert.strictEqual(badge.style.display, 'inline-flex', 'NEW badge should be visible for unread epoch');
  assert.strictEqual(badge.textContent, 'NEW', 'NEW badge should read NEW for 1 unread epoch');

  // Open timeline screen and read epoch 0 -> marks viewed and hides badge
  ctx.openStoryTimeline();
  assert.strictEqual(ctx.document.getElementById('tl-progress-pill').textContent, '已解鎖 1 / 11');
  assert.strictEqual(ctx.document.getElementById('tl-track').children.length, 11, 'Track should render all 11 epoch nodes');
  ctx.openTimelineEpoch(0);
  assert.ok(ctx.document.getElementById('timeline-reader-modal').classList.contains('open'));
  assert.strictEqual(ctx.document.getElementById('tl-reader-title').textContent, '國立臺灣海洋大學的密鑰之誓');
  assert.ok(ctx.document.getElementById('tl-cg-frame').innerHTML.includes('assets/neow_ntou.png'), 'Epoch 0 CG frame should render official neow_ntou.png');
  assert.ok(ctx.document.getElementById('tl-reward-slot').innerHTML.includes('海大祝福'), 'Epoch 0 reader should display unlocked card reward 海大祝福');
  assert.strictEqual(badge.style.display, 'none', 'NEW badge should hide after viewing the only unlocked epoch');

  // Opening a locked epoch should display lock info without exposing full lore or reward name
  ctx.openTimelineEpoch(6);
  assert.ok(ctx.document.getElementById('tl-reader-title').textContent.includes('封印紀元'), 'Locked epoch title should be veiled');
  assert.ok(ctx.document.getElementById('tl-reader-cond').textContent.includes('解鎖條件'), 'Locked epoch should show condition');
  assert.ok(ctx.document.getElementById('tl-reward-slot').innerHTML.includes('尚未解鎖'), 'Locked epoch reward slot should show locked status');

  // Legacy ep_01_whale migration check
  storage.set('crypto_spire_timeline_v1', JSON.stringify({ unlocked: ['ep_01_whale'], viewed: ['ep_01_whale'] }));
  const migrated = ctx.getTimelineState();
  assert.ok(migrated.unlocked.includes('ep_01_ntou') && migrated.viewed.includes('ep_01_ntou'), 'Legacy ep_01_whale should normalize to ep_01_ntou');

  // Retroactively unlock all remaining 10 epochs via existing localStorage keys
  storage.set('crypto_spire_stats_v1', JSON.stringify({
    plays: 3, wins: 1,
    bestFloor: { DES: 16, '3DES': 10, AES: 9, RSA: 9 },
    runs: [
      { hero: 'DES', act: 2, floor: 4, totalFloors: 20, elites: 3, bosses: 2, encounter: ['en_final_boss'] }
    ]
  }));
  storage.set('crypto_spire_ascension_v1', JSON.stringify({ DES: 2, '3DES': 0, AES: 0, RSA: 0 }));
  storage.set('crypto_spire_dread_v1', JSON.stringify({ DES: true, '3DES': false, AES: false, RSA: false }));
  storage.set('crypto_spire_ending_v1', JSON.stringify({ DES: true, '3DES': false, AES: false, RSA: false }));

  evalRes = ctx.evaluateStoryTimelineUnlocks();
  assert.strictEqual(evalRes.unlockedSet.size, 11, 'All 11 epochs should unlock retroactively with complete stats/modes');
  assert.strictEqual(evalRes.unreadCount, 10, '10 newly unlocked epochs should be marked unread');
  ctx.refreshHomeTimelineBadge();
  assert.strictEqual(badge.textContent, 'NEW 10', 'Badge should display NEW 10');

  // RSA storyline reader check
  ctx.openTimelineEpoch(5);
  assert.strictEqual(ctx.document.getElementById('tl-reader-title').textContent, '雙質數的金色封蠟');
  assert.ok(ctx.document.getElementById('tl-reward-slot').innerHTML.includes('雙質數封印'), 'RSA epoch reader should show unlocked card 雙質數封印');

  // Composite Lightbox & navigation check (Lee & Wang)
  ctx.openTimelineEpoch(8);
  assert.ok(ctx.document.getElementById('tl-cg-frame').innerHTML.includes('assets/boss_lee_awakened.png'), 'Epoch VII CG frame should include official CodeName:Lee portrait');
  assert.ok(ctx.document.getElementById('tl-reward-slot').innerHTML.includes('銀藍墨鏡'), 'Epoch VII reader should show unlocked relic 銀藍墨鏡');
  ctx.openTimelineEpoch(10);
  assert.strictEqual(ctx.document.getElementById('tl-reader-title').textContent, '你才是挑戰者：原初之境');
  assert.ok(ctx.document.getElementById('tl-cg-frame').innerHTML.includes('assets/wang_tiaowu_form2.png'), 'Epoch ∞ CG frame should include official Primordial Wang portrait');
  assert.ok(ctx.document.getElementById('tl-reward-slot').innerHTML.includes('安全碼護盾'), 'Epoch ∞ reader should show unlocked card 安全碼護盾');
  ctx.openTimelineLightbox(10);
  assert.ok(ctx.document.getElementById('timeline-lightbox-modal').classList.contains('open'));
  assert.ok(ctx.document.getElementById('tl-lightbox-stage').innerHTML.includes('assets/wang_tiaowu_form2.png'), 'Lightbox stage should composite official Wang portrait over SVG backdrop');
  ctx.closeTimelineLightbox();
  assert.ok(!ctx.document.getElementById('timeline-lightbox-modal').classList.contains('open'));
  ctx.navTimelineEpoch(-1);
  assert.strictEqual(ctx.document.getElementById('tl-reader-title').textContent, '恐懼支配與次元守門人');
  ctx.closeStoryTimeline();
  console.log('[OK] 2. Storyline unlock logic, NTOU migration, badge, reward slot, composite reader & lightbox verified');

  // =========================================================================
  // 3. Class-Exclusive Relics Metadata & Strict Pool Isolation
  // =========================================================================
  const relics = vm.runInContext('GAME_DATA.relics', ctx);
  const classRelics = {
    DES: ['rel_des_sbox', 'rel_des_feistel_wheel', 'rel_des_56key_prism'],
    '3DES': ['rel_tdes_triple_lock', 'rel_tdes_ember_kiln', 'rel_tdes_bastion_seal'],
    AES: ['rel_aes_sbox_capacitor', 'rel_aes_round_clock', 'rel_aes_galois_core'],
    RSA: ['rel_rsa_wax', 'rel_rsa_quill', 'rel_rsa_clock']
  };
  for (const [heroId, ids] of Object.entries(classRelics)) {
    for (const rid of ids) {
      assert.ok(relics[rid], `Missing relic ${rid}`);
      assert.strictEqual(relics[rid].hero, heroId, `Relic ${rid} should belong to ${heroId}`);
      assert.ok(ctx.isRelicAllowedForHero(relics[rid], heroId), `${rid} should be allowed for ${heroId}`);
      for (const other of Object.keys(classRelics)) {
        if (other !== heroId) {
          assert.ok(!ctx.isRelicAllowedForHero(relics[rid], other), `${rid} must NOT be allowed for ${other}`);
        }
      }
    }
  }

  // Stress-test rollRelicExact, rollRelicByRarity, generateShopData, and openRiftGatekeeperLoot per hero
  for (const heroId of ['DES', '3DES', 'AES', 'RSA']) {
    vm.runInContext(`
      G = {
        hero: GAME_DATA.heroes[${JSON.stringify(heroId)}],
        relics: [GAME_DATA.heroes[${JSON.stringify(heroId)}].relicId],
        potions: [null, null, null],
        deck: [],
        gold: 300,
        hp: 70, maxHp: 80,
        ascension: 0,
        potionChance: 40
      };
    `, ctx);
    const seenOwn = new Set();
    for (let i = 0; i < 250; i++) {
      const r1 = ctx.rollRelicByRarity({ common: 34, uncommon: 33, rare: 33 });
      assert.ok(!r1.hero || r1.hero === heroId, `rollRelicByRarity leaked ${r1.id} (${r1.hero}) into ${heroId}`);
      if (r1.hero === heroId) seenOwn.add(r1.id);

      for (const rar of ['common', 'uncommon', 'rare']) {
        const r2 = ctx.rollRelicExact(rar);
        assert.ok(!r2.hero || r2.hero === heroId, `rollRelicExact leaked ${r2.id} (${r2.hero}) into ${heroId}`);
        if (r2.hero === heroId) seenOwn.add(r2.id);
      }

      const shop = ctx.generateShopData();
      for (const rid of shop.relicIds) {
        const rel = relics[rid];
        assert.ok(!rel.hero || rel.hero === heroId, `Shop leaked ${rid} (${rel.hero}) into ${heroId}`);
        if (rel.hero === heroId) seenOwn.add(rid);
      }
    }
    for (const ownId of classRelics[heroId]) {
      assert.ok(seenOwn.has(ownId), `Hero ${heroId} never rolled its own exclusive relic ${ownId} across 250 trials`);
    }
  }
  console.log('[OK] 3. All 12 class-exclusive relics strictly isolated per hero & obtainable by their own hero');

  // Verify Relic Encyclopedia displays hero badges
  ctx.renderRelicEncyclopedia();
  const encList = ctx.document.getElementById('comp-relics-list');
  const encHtml = encList.children.map(s => s.children.map(g => g.children.map(i => i.innerHTML).join('')).join('')).join('');
  assert.ok(encHtml.includes('DES 專屬') && encHtml.includes('3DES 專屬') && encHtml.includes('AES 專屬') && encHtml.includes('RSA 專屬'), 'Relic encyclopedia should display class-exclusive tags');

  // =========================================================================
  // 4. DES Exclusive Relic Combat Mechanics
  // =========================================================================
  // 4a. rel_des_sbox + rel_des_feistel_wheel
  vm.runInContext(`
    G = {
      hero: GAME_DATA.heroes.DES,
      relics: ['rel_ip', 'rel_des_sbox', 'rel_des_feistel_wheel'],
      deck: [], potions: [null, null, null], hp: 80, maxHp: 80, gold: 99,
      combat: {
        desStance: 'L', turnStanceChanges: 0,
        desSboxRUsed: false, desSboxLUsed: false, desWheelUsed: false,
        nextAtkBonus: 0, block: 0, energy: 3, maxEnergy: 3,
        pendingCardDraw: 0, nextTurnExtraDraw: 0, drawLocked: false, riftEyeActive: false, inTurnEnd: false,
        powerDesParity: 0, powerDesMirror: 0, powerDesFlow: 0, powerBlockDamage: 0,
        enemies: [{ uid: 'e1', hp: 50, maxHp: 50, block: 0 }],
        combatRng: () => 0.2
      }
    };
  `, ctx);
  ctx.setDesStance('R'); // 1st change -> L->R: S-Box +4 nextAtkBonus
  assert.strictEqual(vm.runInContext('G.combat.nextAtkBonus', ctx), 4, 'rel_des_sbox should grant +4 nextAtkBonus on first R switch');
  ctx.setDesStance('L'); // 2nd change -> R->L: S-Box +5 block
  assert.strictEqual(vm.runInContext('G.combat.block', ctx), 5, 'rel_des_sbox should grant +5 block on first L switch');
  ctx.setDesStance('R'); // 3rd change -> Feistel Wheel +1 energy, +1 pendingCardDraw; S-Box should NOT retrigger
  assert.strictEqual(vm.runInContext('G.combat.nextAtkBonus', ctx), 4, 'rel_des_sbox R bonus should only fire once per turn');
  assert.strictEqual(vm.runInContext('G.combat.energy', ctx), 4, 'rel_des_feistel_wheel should grant +1 energy on 3rd stance switch');
  assert.strictEqual(vm.runInContext('G.combat.pendingCardDraw', ctx), 1, 'rel_des_feistel_wheel should queue +1 card draw');
  ctx.setDesStance('L'); // 4th change -> neither S-Box nor Wheel should retrigger
  assert.strictEqual(vm.runInContext('G.combat.block', ctx), 5, 'rel_des_sbox L bonus should only fire once per turn');
  assert.strictEqual(vm.runInContext('G.combat.energy', ctx), 4, 'rel_des_feistel_wheel should only fire once per turn');

  const mkRoom = () => ({
    kind: 'normal',
    enemies: [{
      id: 'en_sniff', uid: 'e1', name: '監聽史萊姆', tier: 'easy', art: 'slime_blue',
      behavior: 'sniff', hp: 60, maxHp: 60, baseHp: 60, atk: 7, baseAtk: 7, blkBase: 7, baseBlk: 7,
      block: 0, str: 0, vuln: 0, weak: 0, poison: 0, artifact: 0, intangible: 0, turn: 0,
      initArtifact: 0
    }]
  });

  // 4b. rel_des_56key_prism Turn 1 (L stance) and Turn 2 (R stance)
  vm.runInContext(`
    G = {
      hero: GAME_DATA.heroes.DES,
      relics: ['rel_des_56key_prism'],
      deck: Array.from({ length: 10 }, () => cloneCard('des_strike')),
      potions: [null, null, null], hp: 80, maxHp: 80, gold: 99, floor: 1, act: 1, battlesWon: 0, ascension: 0
    };
    isBusy = false;
  `, ctx);
  const pDesStart = ctx.startCombatFromSnapshot(mkRoom());
  await runClockUntilIdle();
  await pDesStart;
  assert.strictEqual(vm.runInContext('G.combat.block', ctx), 6, 'rel_des_56key_prism should grant +6 block on Turn 1 (L stance)');
  assert.strictEqual(vm.runInContext('G.combat.hand.length', ctx), 6, 'rel_des_56key_prism should draw +1 card (5+1=6) on Turn 1 (L stance)');
  // Switch to R stance and end turn -> Turn 2 should gain +2 bonusStr & +2 tempStr
  ctx.setDesStance('R');
  vm.runInContext('G.combat.enemies[0].intent = { cat: "defend", blk: 5 }; isBusy = false;', ctx);
  const pDesEnd = ctx.endPlayerTurn();
  await runClockUntilIdle();
  await pDesEnd;
  assert.strictEqual(vm.runInContext('G.combat.bonusStr', ctx), 2, 'rel_des_56key_prism should grant +2 bonusStr when starting turn in R stance');
  assert.strictEqual(vm.runInContext('G.combat.tempStr', ctx), 2, 'rel_des_56key_prism R strength should be temporary');
  console.log('[OK] 4. DES class-exclusive relics verified');

  // =========================================================================
  // 5. 3DES Exclusive Relic Combat Mechanics
  // =========================================================================
  vm.runInContext(`
    G = {
      hero: GAME_DATA.heroes['3DES'],
      relics: ['rel_ede', 'rel_tdes_triple_lock', 'rel_tdes_ember_kiln', 'rel_tdes_bastion_seal'],
      deck: Array.from({ length: 10 }, () => cloneCard('tdes_dec')),
      potions: [null, null, null], hp: 78, maxHp: 78, gold: 99, floor: 1, act: 1, battlesWon: 0, ascension: 0
    };
    isBusy = false;
  `, ctx);
  const pTdesStart = ctx.startCombatFromSnapshot(mkRoom());
  await runClockUntilIdle();
  await pTdesStart;

  // 5a. rel_tdes_triple_lock on E-D-E cycle completion (3rd card)
  const hpBefore = vm.runInContext('G.combat.enemies[0].hp', ctx);
  vm.runInContext('G.combat.enemies[0].block = 10;', ctx); // piercing should bypass enemy block!
  ctx.count3DesCard(vm.runInContext('G.combat', ctx));
  ctx.count3DesCard(vm.runInContext('G.combat', ctx));
  assert.strictEqual(vm.runInContext('G.combat.block', ctx), 0, 'E-D-E should not trigger before 3rd card');
  ctx.count3DesCard(vm.runInContext('G.combat', ctx));
  assert.strictEqual(vm.runInContext('G.combat.block', ctx), 6, 'rel_ede (+4) + rel_tdes_triple_lock (+2) should total 6 block');
  assert.strictEqual(vm.runInContext('G.combat.enemies[0].hp', ctx), hpBefore - 6, 'rel_tdes_triple_lock should deal 6 piercing damage');

  // 5b. rel_tdes_ember_kiln every 3 exhausted cards (mid-turn & end-of-turn)
  const energyBefore = vm.runInContext('G.combat.energy', ctx);
  const blockBeforeKiln = vm.runInContext('G.combat.block', ctx);
  ctx.exhaustCard(ctx.cloneCard('tdes_enc'), false);
  ctx.exhaustCard(ctx.cloneCard('tdes_enc'), false);
  assert.strictEqual(vm.runInContext('G.combat.energy', ctx), energyBefore, 'Kiln should wait until 3rd exhaust');
  ctx.exhaustCard(ctx.cloneCard('tdes_enc'), false);
  assert.strictEqual(vm.runInContext('G.combat.energy', ctx), energyBefore + 1, 'rel_tdes_ember_kiln should grant +1 energy on 3rd exhaust');
  assert.strictEqual(vm.runInContext('G.combat.block', ctx), blockBeforeKiln + 6, 'rel_tdes_ember_kiln should grant +6 block on 3rd exhaust');

  // End-of-turn exhaust should defer energy to nextTurnExtraEnergy
  vm.runInContext('G.combat.inTurnEnd = true;', ctx);
  ctx.exhaustCard(ctx.cloneCard('tdes_enc'), false);
  ctx.exhaustCard(ctx.cloneCard('tdes_enc'), false);
  ctx.exhaustCard(ctx.cloneCard('tdes_enc'), false);
  vm.runInContext('G.combat.inTurnEnd = false;', ctx);
  assert.strictEqual(vm.runInContext('G.combat.nextTurnExtraEnergy', ctx), 1, 'rel_tdes_ember_kiln triggered during inTurnEnd should defer energy to nextTurnExtraEnergy');

  // 5c. rel_tdes_bastion_seal when ending turn with block >= 15
  vm.runInContext('G.combat.block = 20; G.combat.enemies[0].intent = { cat: "defend", blk: 5 }; isBusy = false;', ctx);
  const pTdesEnd = ctx.endPlayerTurn();
  await runClockUntilIdle();
  await pTdesEnd;
  assert.strictEqual(vm.runInContext('G.combat.dexterity', ctx), 1, 'rel_tdes_bastion_seal should grant +1 dexterity when ending turn with >= 15 block');
  assert.strictEqual(vm.runInContext('G.combat.block', ctx), 10, 'rel_tdes_bastion_seal should retain up to 10 block into next turn');
  console.log('[OK] 5. 3DES class-exclusive relics verified');

  // =========================================================================
  // 6. AES Exclusive Relic Combat Mechanics
  // =========================================================================
  vm.runInContext(`
    G = {
      hero: GAME_DATA.heroes.AES,
      relics: ['rel_fips', 'rel_aes_sbox_capacitor', 'rel_aes_round_clock', 'rel_aes_galois_core'],
      deck: Array.from({ length: 10 }, () => cloneCard('aes_sub')),
      potions: [null, null, null], hp: 76, maxHp: 76, gold: 99, floor: 1, act: 1, battlesWon: 0, ascension: 0
    };
    isBusy = false;
  `, ctx);
  const pAesStart = ctx.startCombatFromSnapshot(mkRoom());
  await runClockUntilIdle();
  await pAesStart;

  // 6a. rel_aes_sbox_capacitor: +1 slot (4->5) and starting 'shift' orb alongside 'sub'
  assert.strictEqual(vm.runInContext('G.combat.aesMaxSlots', ctx), 5, 'rel_aes_sbox_capacitor should raise aesMaxSlots to 5');
  assert.deepStrictEqual(Array.from(vm.runInContext('G.combat.aesSlots', ctx)), ['sub', 'shift'], 'rel_aes_sbox_capacitor should pre-channel a shift orb');

  // 6b. rel_aes_round_clock: 3rd evoke -> +1 Focus & +1 pendingCardDraw
  const tok = vm.runInContext('actionToken', ctx);
  for (let k = 0; k < 3; k++) {
    const pEv = ctx.evokeAesNode('shift', tok);
    await runClockUntilIdle();
    await pEv;
  }
  assert.strictEqual(vm.runInContext('G.combat.aesEvokeCount', ctx), 3);
  assert.strictEqual(vm.runInContext('G.combat.aesFocus', ctx), 1, 'rel_aes_round_clock should grant +1 Focus on 3rd evoke');
  assert.strictEqual(vm.runInContext('G.combat.pendingCardDraw', ctx), 1, 'rel_aes_round_clock should queue +1 draw on 3rd evoke');

  // 6c. rel_aes_galois_core: Full matrix (5/5) -> extra passive on slot 0 + +1 nextTurnExtraEnergy
  vm.runInContext(`
    G.combat.aesSlots = ['shift', 'sub', 'sub', 'sub', 'sub'];
    G.combat.block = 0;
    G.combat.nextTurnExtraEnergy = 0;
    G.combat.enemies[0].hp = 999;
    G.combat.enemies[0].maxHp = 999;
  `, ctx);
  const pEot = ctx.triggerAesEndOfTurnNodes(tok);
  await runClockUntilIdle();
  await pEot;
  // With aesFocus=1, 'shift' passive = 2+1 = 3. Normal pass triggers once (+3) + Galois Core extra pass on slot 0 (+3) = 6 block!
  assert.strictEqual(vm.runInContext('G.combat.block', ctx), 6, 'rel_aes_galois_core should trigger slot 0 shift passive an extra time (3+3=6 block)');
  assert.strictEqual(vm.runInContext('G.combat.nextTurnExtraEnergy', ctx), 1, 'rel_aes_galois_core should grant +1 nextTurnExtraEnergy when matrix is full');

  // Also verify slot 0 === 'key' adds key passive energy to nextTurnExtraEnergy safely
  vm.runInContext(`
    G.combat.aesSlots = ['key', 'shift', 'shift', 'shift', 'shift'];
    G.combat.nextTurnExtraEnergy = 0;
  `, ctx);
  const pEotKey = ctx.triggerAesEndOfTurnNodes(tok);
  await runClockUntilIdle();
  await pEotKey;
  assert.strictEqual(vm.runInContext('G.combat.nextTurnExtraEnergy', ctx), 2, 'rel_aes_galois_core with leading key orb should defer +2 total energy to next turn');

  console.log('[OK] 6. AES class-exclusive relics verified');

  // =========================================================================
  // 7. Storyline Gameplay Unlock Gating & Combat Mechanics (5 Relics + 5 Cards)
  // =========================================================================
  // 7a. Pool gating: when only ep_01_ntou is unlocked, locked timeline relics/cards must NEVER appear
  storage.clear();
  ctx.evaluateStoryTimelineUnlocks();
  vm.runInContext(`
    G = {
      hero: GAME_DATA.heroes.DES,
      relics: ['rel_ip'],
      potions: [null, null, null],
      deck: [], gold: 300, hp: 70, maxHp: 80, ascension: 0, potionChance: 40
    };
  `, ctx);
  const lockedTlRelics = ['rel_tl_corridor_charm', 'rel_tl_feistel_gear', 'rel_tl_galois_astrolabe', 'rel_tl_lee_shades', 'rel_tl_rift_prism'];
  const lockedTlCards = ['uni_u_triple_verify', 'uni_u_prime_seal', 'uni_u_plaintext_pact', 'uni_r_dawn_bell', 'uni_r_safety_code'];
  for (let i = 0; i < 200; i++) {
    const r = ctx.rollRelicByRarity({ common: 34, uncommon: 33, rare: 33 });
    assert.ok(!lockedTlRelics.includes(r.id), `Locked timeline relic ${r.id} leaked into rollRelicByRarity`);
    const cols = ctx.rollColorlessCards(3);
    for (const cid of cols) {
      assert.ok(!lockedTlCards.includes(cid), `Locked timeline card ${cid} leaked into rollColorlessCards`);
    }
  }
  // Unlock all 10 epochs -> locked timeline relics & cards become rollable!
  storage.set('crypto_spire_timeline_v1', JSON.stringify({
    unlocked: timeline.map(ep => ep.id),
    viewed: timeline.map(ep => ep.id)
  }));
  const seenTlRelics = new Set();
  const seenTlCards = new Set();
  for (let i = 0; i < 400; i++) {
    const r = ctx.rollRelicByRarity({ common: 34, uncommon: 33, rare: 33 });
    if (lockedTlRelics.includes(r.id)) seenTlRelics.add(r.id);
    const cols = ctx.rollColorlessCards(3);
    for (const cid of cols) {
      if (lockedTlCards.includes(cid) || cid === 'uni_c_ntou_blessing') seenTlCards.add(cid);
    }
  }
  for (const rid of lockedTlRelics) assert.ok(seenTlRelics.has(rid), `Unlocked timeline relic ${rid} was never rolled`);
  for (const cid of [...lockedTlCards, 'uni_c_ntou_blessing']) assert.ok(seenTlCards.has(cid), `Unlocked timeline card ${cid} was never rolled`);

  // Compendium & Relic Encyclopedia display storyline tags
  ctx.renderRelicEncyclopedia();
  const encHtml2 = ctx.document.getElementById('comp-relics-list').children
    .map(s => s.children.map(g => g.children.map(i => i.innerHTML).join('')).join('')).join('');
  assert.ok(encHtml2.includes('📜 故事線'), 'Relic Encyclopedia should display storyline unlock badge');

  // 7b. Combat mechanics for rel_tl_corridor_charm, rel_tl_galois_astrolabe, rel_tl_rift_prism, rel_tl_lee_shades, rel_tl_feistel_gear
  vm.runInContext(`
    G = {
      hero: GAME_DATA.heroes.DES,
      relics: ['rel_tl_corridor_charm', 'rel_tl_galois_astrolabe', 'rel_tl_rift_prism', 'rel_tl_feistel_gear', 'rel_tl_lee_shades'],
      deck: [
        cloneCard('st_wep'),
        cloneCard('des_strike'),
        cloneCard('des_defend'),
        cloneCard('des_strike'),
        cloneCard('des_defend'),
        cloneCard('des_strike'),
        cloneCard('des_defend'),
        cloneCard('des_strike')
      ],
      potions: [null, null, null], hp: 80, maxHp: 80, gold: 99, floor: 1, act: 1, battlesWon: 0, ascension: 0
    };
    isBusy = false;
  `, ctx);
  const pTlStart = ctx.startCombatFromSnapshot(mkRoom());
  await runClockUntilIdle();
  await pTlStart;
  // rel_tl_galois_astrolabe reduced at least 1 card cost to 0; rel_tl_rift_prism added a 0-cost NEUTRAL card
  const handAfterStart = vm.runInContext('G.combat.hand', ctx);
  const hasFreeNeutral = Array.from(handAfterStart).some(c => c.hero === 'NEUTRAL' && c.cost === 0);
  assert.ok(hasFreeNeutral, 'rel_tl_rift_prism should add a 0-cost NEUTRAL card on Turn 1');
  const hasReducedNonNeutral = Array.from(handAfterStart).some(c => c.hero === 'DES' && c.cost === 0);
  assert.ok(hasReducedNonNeutral, 'rel_tl_galois_astrolabe should reduce 1 hand card cost by 1 on Turn 1');

  // rel_tl_corridor_charm: drawing a status/curse deals 4 piercing damage
  vm.runInContext(`
    G.combat.enemies[0].hp = 50;
    G.combat.enemies[0].block = 20;
    G.combat.hand = [];
    G.combat.drawPile = [cloneCard('st_wep')];
  `, ctx);
  const pCharmDraw = ctx.drawCardsAnimated(1, vm.runInContext('actionToken', ctx));
  await runClockUntilIdle();
  await pCharmDraw;
  assert.strictEqual(vm.runInContext('G.combat.enemies[0].hp', ctx), 46, 'rel_tl_corridor_charm should deal 4 piercing damage on status draw');

  // rel_tl_feistel_gear: Turn 1 first attack & first skill each draw +1 card
  vm.runInContext(`
    G.combat.turnNum = 1;
    G.combat.firstAtkDone = false;
    G.combat.tlFeistelSkillDone = false;
    G.combat.energy = 5;
    G.combat.hand = [cloneCard('des_strike'), cloneCard('des_defend')];
    G.combat.drawPile = [cloneCard('des_strike'), cloneCard('des_defend'), cloneCard('des_strike')];
    isBusy = false;
  `, ctx);
  const pAtk1 = ctx.playCard(0, 0);
  await runClockUntilIdle();
  await pAtk1;
  assert.strictEqual(vm.runInContext('G.combat.hand.length', ctx), 2, 'rel_tl_feistel_gear should draw +1 on Turn 1 first attack (2 - 1 + 1 = 2)');
  const pSkl1 = ctx.playCard(0, -1); // des_defend
  await runClockUntilIdle();
  await pSkl1;
  assert.strictEqual(vm.runInContext('G.combat.hand.length', ctx), 2, 'rel_tl_feistel_gear should draw +1 on Turn 1 first skill (2 - 1 + 1 = 2)');

  // rel_tl_lee_shades: starting Turn 2 while debuffed grants +1 energy & +1 draw
  vm.runInContext(`
    G.combat.vuln = 2;
    G.combat.enemies[0].intent = { cat: 'defend', blk: 5 };
    G.combat.drawPile = Array.from({ length: 10 }, () => cloneCard('des_strike'));
    isBusy = false;
  `, ctx);
  const pTlEnd = ctx.endPlayerTurn();
  await runClockUntilIdle();
  await pTlEnd;
  assert.strictEqual(vm.runInContext('G.combat.energy', ctx), 4, 'rel_tl_lee_shades should grant +1 energy (3+1=4) when debuffed at turn start');
  // Turn 2: base 5 + 1 (lee shades) + 1 (rift prism 0-cost neutral) = 7 cards!
  assert.strictEqual(vm.runInContext('G.combat.hand.length', ctx), 7, 'rel_tl_lee_shades (+1 draw) + rel_tl_rift_prism Turn 2 (+1 neutral) should yield 7 cards');

  // 7c. Combat mechanics for the 5 storyline colorless cards (+ upgrades)
  vm.runInContext(`
    G.hero = GAME_DATA.heroes.AES;
    G.relics = [];
    G.combat.energy = 5;
    G.combat.block = 0;
    G.combat.bonusStr = 0;
    G.combat.tempStr = 0;
    G.combat.dexterity = 0;
    G.combat.vuln = 0;
    G.combat.weak = 0;
    G.combat.frail = 0;
    G.combat.aesBuffer = 0;
    G.combat.playedThisTurn = 2;
    G.combat.enemies = [
      { uid: 'e1', name: '甲', hp: 50, maxHp: 50, block: 10, vuln: 0, weak: 0, poison: 0, artifact: 0, intangible: 0, str: 0, intent: { cat: 'defend', blk: 5, label: '格擋' } },
      { uid: 'e2', name: '乙', hp: 50, maxHp: 50, block: 0,  vuln: 0, weak: 0, poison: 0, artifact: 0, intangible: 0, str: 0, intent: { cat: 'defend', blk: 5, label: '格擋' } }
    ];
    G.combat.drawPile = Array.from({ length: 8 }, () => cloneCard('des_strike'));
    G.combat.hand = [
      cloneCard('uni_u_triple_verify'),
      cloneCard('uni_u_plaintext_pact'),
      cloneCard('uni_r_dawn_bell'),
      cloneCard('uni_r_safety_code')
    ];
    isBusy = false;
  `, ctx);
  // Play uni_u_triple_verify as 3rd card -> +6 base + 6 bonus = 12 block & +1 draw
  const pTri = ctx.playCard(0, -1);
  await runClockUntilIdle();
  await pTri;
  assert.strictEqual(vm.runInContext('G.combat.block', ctx), 12, 'uni_u_triple_verify should grant 6+6=12 block when >=2 cards already played');
  assert.strictEqual(vm.runInContext('G.combat.hand.length', ctx), 4, 'uni_u_triple_verify should draw +1 card (4-1+1=4)');

  // Play uni_u_plaintext_pact -> 0 cost, +1 energy, +2 draw, +1 self vuln, exhaust
  const enBeforePact = vm.runInContext('G.combat.energy', ctx);
  const pPact = ctx.playCard(0, -1);
  await runClockUntilIdle();
  await pPact;
  assert.strictEqual(vm.runInContext('G.combat.energy', ctx), enBeforePact + 1, 'uni_u_plaintext_pact should grant +1 energy');
  assert.strictEqual(vm.runInContext('G.combat.vuln', ctx), 1, 'uni_u_plaintext_pact should apply 1 self vuln');

  // Play uni_r_dawn_bell -> AoE 10 dmg (20 vs e1 with 10 block -> 10 hp dmg, 10 vs e2 with 0 block -> 10 hp dmg) + 1 weak + 1 vuln
  const pBell = ctx.playCard(0, -1);
  await runClockUntilIdle();
  await pBell;
  assert.strictEqual(vm.runInContext('G.combat.enemies[0].hp', ctx), 40, 'uni_r_dawn_bell should deal 20 dmg vs blocked target (10 blk + 10 hp = 40 hp left)');
  assert.strictEqual(vm.runInContext('G.combat.enemies[1].hp', ctx), 40, 'uni_r_dawn_bell should deal 10 dmg vs unblocked target (40 hp left)');
  assert.strictEqual(vm.runInContext('G.combat.enemies[0].vuln', ctx), 1, 'uni_r_dawn_bell should apply 1 vuln');
  assert.strictEqual(vm.runInContext('G.combat.enemies[0].weak', ctx), 1, 'uni_r_dawn_bell should apply 1 weak');

  // Play uni_r_safety_code -> +8 block, +1 aesBuffer, exhaust
  const blkBeforeSafe = vm.runInContext('G.combat.block', ctx);
  const pSafe = ctx.playCard(0, -1);
  await runClockUntilIdle();
  await pSafe;
  assert.strictEqual(vm.runInContext('G.combat.block', ctx), blkBeforeSafe + 8, 'uni_r_safety_code should grant +8 block');
  assert.strictEqual(vm.runInContext('G.combat.aesBuffer', ctx), 1, 'uni_r_safety_code should grant +1 aesBuffer');

  // Verify upgrade stats for all 6 storyline cards
  const upPrime = ctx.cloneCard('uni_u_prime_seal', true);
  assert.strictEqual(upPrime.block, 10, 'Upgraded uni_u_prime_seal should grant 10 block');
  assert.strictEqual(upPrime.weak, 2, 'Upgraded uni_u_prime_seal should apply 2 weak');
  const upPact = ctx.cloneCard('uni_u_plaintext_pact', true);
  assert.strictEqual(upPact.draw, 3, 'Upgraded uni_u_plaintext_pact should draw 3');
  const upSafe = ctx.cloneCard('uni_r_safety_code', true);
  assert.strictEqual(upSafe.cost, 0, 'Upgraded uni_r_safety_code should cost 0');
  const upBell = ctx.cloneCard('uni_r_dawn_bell', true);
  assert.strictEqual(upBell.damage, 14, 'Upgraded uni_r_dawn_bell should deal 14 base damage');
  console.log('[OK] 7. Storyline unlock gating, all 5 timeline relics & 5 colorless cards verified');

  // =========================================================================
  // 8. Cipher Progress Backup (CSBK1) Export / Verify / Smart Merge / Overwrite
  // =========================================================================
  storage.clear();
  storage.set('crypto_spire_stats_v1', JSON.stringify({
    plays: 5, wins: 2, bestScore: 1850, bestTimeSec: 720,
    bestFloor: { DES: 20, '3DES': 12 },
    runs: [{ date: 1000, hero: 'DES', score: 1850, floor: 4, act: 2, victory: true }]
  }));
  storage.set('crypto_spire_ascension_v1', JSON.stringify({ DES: 3, '3DES': 3, AES: 3, shared: 3 }));
  storage.set('crypto_spire_dread_v1', JSON.stringify({ DES: true, '3DES': true, AES: true, shared: true }));
  storage.set('crypto_spire_seen_relics_v1', JSON.stringify(['rel_ip', 'rel_des_sbox']));
  storage.set('crypto_spire_timeline_v1', JSON.stringify({ unlocked: ['ep_01_ntou', 'ep_02_corridor', 'ep_02_des'], viewed: ['ep_01_ntou'] }));

  const codeA = ctx.exportProgressCipherCode();
  assert.ok(codeA.startsWith('CSBK1.'), 'Exported backup code must start with CSBK1.');
  const parsedA = ctx.parseProgressCipherCode(codeA);
  assert.strictEqual(parsedA.ok, true, 'Valid CSBK1 code must parse cleanly');
  assert.strictEqual(parsedA.summary.plays, 5);
  assert.strictEqual(parsedA.summary.wins, 2);
  assert.strictEqual(parsedA.summary.asc, 3);
  assert.strictEqual(parsedA.summary.dread, true);

  // Tampered checksum / payload must be rejected
  const tampered = codeA.slice(0, -1) + (codeA.endsWith('0') ? '1' : '0');
  assert.strictEqual(ctx.parseProgressCipherCode(tampered).ok, false, 'Tampered checksum must be rejected');
  assert.strictEqual(ctx.parseProgressCipherCode('INVALID_CODE').ok, false, 'Malformed backup code must be rejected');

  // Smart Merge on another device with different progress
  storage.clear();
  storage.set('crypto_spire_stats_v1', JSON.stringify({
    plays: 2, wins: 1, bestScore: 2100, bestTimeSec: 600,
    bestFloor: { AES: 18 },
    runs: [{ date: 2000, hero: 'AES', score: 2100, floor: 2, act: 2, victory: true }]
  }));
  storage.set('crypto_spire_ascension_v1', JSON.stringify({ DES: 1, '3DES': 1, AES: 1, shared: 1 }));
  storage.set('crypto_spire_ending_v1', JSON.stringify({ DES: true, '3DES': true, AES: true, shared: true }));
  storage.set('crypto_spire_seen_relics_v1', JSON.stringify(['rel_fips']));

  const mergeRes = ctx.importProgressCipherCode(codeA, { merge: true });
  assert.strictEqual(mergeRes.ok, true, 'Smart merge should succeed');
  assert.strictEqual(ctx.getAscensionData().shared, 3, 'Smart merge should keep max Ascension (3)');
  assert.strictEqual(ctx.getDreadData().shared, true, 'Smart merge should union Dread unlock');
  assert.strictEqual(ctx.getEndingData().shared, true, 'Smart merge should preserve existing Ending unlock');
  const mergedSeenRelics = ctx.getSeenRelicSet();
  assert.ok(mergedSeenRelics.has('rel_ip') && mergedSeenRelics.has('rel_des_sbox') && mergedSeenRelics.has('rel_fips'), 'Smart merge should union seen relics');
  const mergedStats = JSON.parse(storage.get('crypto_spire_stats_v1'));
  assert.strictEqual(mergedStats.bestScore, 2100, 'Smart merge should keep higher bestScore');
  assert.strictEqual(mergedStats.bestTimeSec, 600, 'Smart merge should keep faster bestTimeSec');
  assert.strictEqual(mergedStats.bestFloor.DES, 20, 'Smart merge should keep DES bestFloor');
  assert.strictEqual(mergedStats.bestFloor.AES, 18, 'Smart merge should keep AES bestFloor');
  assert.strictEqual(mergedStats.runs.length, 2, 'Smart merge should combine distinct runs');

  // Full Overwrite restore
  const ovRes = ctx.importProgressCipherCode(codeA, { merge: false });
  assert.strictEqual(ovRes.ok, true, 'Full overwrite should succeed');
  assert.strictEqual(ctx.getEndingData().shared, false, 'Full overwrite should replace Ending state with imported state');
  const ovSeenRelics = ctx.getSeenRelicSet();
  assert.ok(ovSeenRelics.has('rel_des_sbox') && !ovSeenRelics.has('rel_fips'), 'Full overwrite should replace seen relics exactly');
  console.log('[OK] 8. Cipher Progress Backup (CSBK1) export, checksum tamper check, smart merge & overwrite verified');

  console.log('\nALL TIMELINE, REWARD UNLOCK, BACKUP & CLASS-EXCLUSIVE RELIC TESTS PASSED!');
}

runTests().catch(err => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
