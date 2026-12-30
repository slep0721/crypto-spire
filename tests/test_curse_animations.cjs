const fs = require('fs');
const vm = require('vm');
const assert = require('assert');

const html = fs.readFileSync(require('path').resolve(__dirname, '..', 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
const mainJs = scripts.reduce((a, b) => (b.length > a.length ? b : a), '');

let nowMs = 0;
let nextTimerId = 1;
const timerQueue = [];
const events = [];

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
  for (let step = 0; step < 3000; step++) {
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

function makeClassList(el) {
  const set = new Set();
  return {
    add(...cs) {
      cs.forEach(c => {
        if (!c) return;
        set.add(c);
        if (el._isWrap && ['show', 'flare', 'flying', 'returning'].includes(c)) {
          events.push({
            type: 'wrap:' + c,
            cls: el.className,
            pill: el.innerHTML,
            at: nowMs,
            hp: vm.runInContext('G ? G.hp : null', ctx),
            maxHp: vm.runInContext('G ? G.maxHp : null', ctx),
            weak: vm.runInContext('G && G.combat ? G.combat.weak : null', ctx),
            frail: vm.runInContext('G && G.combat ? G.combat.frail : null', ctx),
            cheater: vm.runInContext('G && G.combat ? !!G.combat.cheaterMode : null', ctx),
            discardLen: vm.runInContext('G && G.combat ? G.combat.discardPile.length : null', ctx)
          });
        }
      });
    },
    remove(...cs) { cs.forEach(c => set.delete(c)); },
    toggle(c, force) { const on = force === undefined ? !set.has(c) : !!force; if (on) set.add(c); else set.delete(c); return on; },
    contains(c) { return set.has(c); },
    _set: set
  };
}

const elMap = new Map();
const bodyChildren = [];
function makeEl(id = '') {
  const el = {
    id, children: [], dataset: {}, textContent: '', innerHTML: '', isConnected: true,
    offsetWidth: 100, offsetHeight: 40, offsetTop: 100, disabled: false,
    _isWrap: false, _removed: false,
    style: { _p: {}, setProperty(k, v) { this._p[k] = v; } },
    get className() { return [...this.classList._set].join(' '); },
    set className(v) {
      this.classList._set.clear();
      String(v || '').split(/\s+/).filter(Boolean).forEach(c => this.classList._set.add(c));
      if (this.classList._set.has('burn-trigger-wrap')) this._isWrap = true;
    },
    setAttribute() {}, removeAttribute() {}, addEventListener() {}, removeEventListener() {},
    getBoundingClientRect() { return { left: 100, top: 100, width: 100, height: 100 }; },
    querySelector() { return null; }, querySelectorAll() { return []; },
    appendChild(child) {
      child.parentElement = this;
      this.children.push(child);
      if (this === bodyEl && child._isWrap) bodyChildren.push(child);
      return child;
    },
    remove() {
      this._removed = true;
      if (this._isWrap) events.push({ type: 'wrap:remove', at: nowMs });
    }
  };
  el.classList = makeClassList(el);
  return el;
}

const bodyEl = makeEl('body');
const ctx = {
  console, Math, Date, JSON, Object, Array, Set, Map, Number, String, Boolean, RegExp, Error, Promise,
  setTimeout: vSetTimeout,
  clearTimeout: vClearTimeout,
  setInterval: () => 1, clearInterval: () => {},
  requestAnimationFrame: (fn) => vSetTimeout(() => fn(nowMs), 16),
  cancelAnimationFrame: () => {},
  performance: { now: () => nowMs },
  Audio: function() { return { play: () => Promise.resolve(), pause: () => {}, addEventListener: () => {}, removeEventListener: () => {} }; },
  Image: function() { return {}; },
  localStorage: { getItem: () => null, setItem: () => {} },
  location: { protocol: 'http:' },
  navigator: { userAgent: '', standalone: false },
  window: {
    innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1,
    addEventListener: () => {}, removeEventListener: () => {},
    matchMedia: () => ({ matches: false, addEventListener: () => {} })
  },
  document: {
    body: bodyEl, documentElement: makeEl('html'), visibilityState: 'visible',
    getElementById: (id) => { if (!elMap.has(id)) elMap.set(id, makeEl(id)); return elMap.get(id); },
    createElement: () => makeEl(), createDocumentFragment: () => makeEl(),
    querySelector: () => null, querySelectorAll: () => [], addEventListener: () => {}, removeEventListener: () => {}
  }
};
ctx.window.document = ctx.document;
ctx.window.navigator = ctx.navigator;
ctx.window.location = ctx.location;
ctx.globalThis = ctx;

vm.createContext(ctx);
vm.runInContext(mainJs, ctx);

function setupCombat(handIds, drawIds = [], opts = {}) {
  events.length = 0;
  bodyChildren.length = 0;
  timerQueue.length = 0;
  nowMs = 0;
  vm.runInContext(`
    actionToken++;
    isBusy = false;
    fastModeEnabled = false;
    renderCombat = () => {};
    updateTopBar = () => {};
    queueCardTextFit = () => {};
    popUnitText = (el, txt) => { __popTexts.push({ txt, at: performance.now() }); };
    spawnSlashVFX = (el, color) => { __slashes.push({ color, at: performance.now() }); };
    pulseAura = (el, cls) => { __auras.push({ cls, at: performance.now() }); };
    showHeroEffectAnim = (title, sub) => { __heroAnims.push({ title, sub, at: performance.now() }); };
    showEnding = (v) => { __endings.push(v); };
    G = {
      hero: { id: 'DES', name: 'DES' },
      hp: ${opts.hp ?? 60},
      maxHp: ${opts.maxHp ?? 80},
      relics: [],
      deck: [],
      combat: {
        kind: 'normal', turnNum: 1, energy: 3, block: ${opts.block ?? 0},
        weak: ${opts.weak ?? 0}, frail: ${opts.frail ?? 0}, vuln: 0, poison: 0,
        artifact: ${opts.artifact ?? 0}, intangible: ${opts.intangible ?? 0},
        aesRetainHand: ${opts.retainAll ? 'true' : 'false'},
        aesSlots: [], aesMaxSlots: 4,
        enemies: [{ uid: 1, id: 'en_dummy', name: 'Dummy', hp: 50, maxHp: 50, block: 0, weak: 0, vuln: 0, poison: 0 }],
        hand: ${JSON.stringify(handIds)}.map(id => cloneCard(id)),
        drawPile: ${JSON.stringify(drawIds)}.map(id => cloneCard(id)),
        discardPile: [], exhaustPile: [],
        playedThisTurn: 0, tempStr: 0, bonusStr: 0, nextAtkBonus: 0,
        combatDrawnCount: 0, powerTdesQuarantine: 0, packetBufferUsed: false
      }
    };
  `, Object.assign(ctx, { __popTexts: [], __slashes: [], __auras: [], __heroAnims: [], __endings: [] }));
}

(async () => {
  assert(html.includes('.idp-curse'), 'CSS .idp-curse missing');
  assert(html.includes('.burn-trigger-wrap.is-curse.flare .sts-card'), 'CSS curse flare missing');
  assert(html.includes('.burn-trigger-wrap.returning'), 'CSS returning missing');

  // Test 1: cur_latency (curse_weak) -> shows BEFORE applying weak, flares & applies, then flies to discard once
  setupCombat(['cur_latency']);
  vm.runInContext(`resolveEndTurnCurses(G.combat, actionToken, { retainAll: false });`, ctx);
  await runClockUntilIdle();
  const show1 = events.find(e => e.type === 'wrap:show');
  const flare1 = events.find(e => e.type === 'wrap:flare');
  const fly1 = events.find(e => e.type === 'wrap:flying');
  assert(show1 && flare1 && fly1, 'Test 1: missing show/flare/flying events');
  assert(show1.cls.includes('is-curse'), 'Test 1: wrapper must include is-curse');
  assert.strictEqual(show1.weak, 0, 'Test 1: weak must NOT be applied before flare!');
  assert.strictEqual(flare1.weak, 0, 'Test 1: flare triggers visually right before applying Weak');
  assert.strictEqual(fly1.weak, 1, 'Test 1: weak must be applied during flare before flying away');
  assert.strictEqual(vm.runInContext('G.combat.hand.length', ctx), 0, 'Test 1: card removed from hand');
  assert.strictEqual(vm.runInContext('G.combat.discardPile.length', ctx), 1, 'Test 1: card pushed to discard exactly once');
  assert(bodyChildren.every(c => c._removed), 'Test 1: wrapper must be cleaned up');
  console.log('PASS Test 1: cur_latency animates before applying Weak and flies to discard');

  // Test 2: cur_integrity_break (curse_frail) blocked by Artifact
  setupCombat(['cur_integrity_break'], [], { artifact: 1 });
  vm.runInContext(`resolveEndTurnCurses(G.combat, actionToken, { retainAll: false });`, ctx);
  await runClockUntilIdle();
  assert.strictEqual(vm.runInContext('G.combat.frail', ctx), 0, 'Test 2: Artifact must block Frail');
  assert.strictEqual(vm.runInContext('G.combat.artifact', ctx), 0, 'Test 2: Artifact consumed');
  assert(ctx.__popTexts.some(p => p.txt.includes('人工製品抵禦')), 'Test 2: Artifact message displayed');
  assert(ctx.__auras.some(a => a.cls === 'aura-pulse-gold'), 'Test 2: Gold aura pulse on Artifact block');
  console.log('PASS Test 2: cur_integrity_break animates and Artifact blocks cleanly');

  // Test 3: cur_heat_damage (curse_damage) — both unblocked and blocked
  setupCombat(['cur_heat_damage'], [], { hp: 50, block: 0 });
  vm.runInContext(`resolveEndTurnCurses(G.combat, actionToken, { retainAll: false });`, ctx);
  await runClockUntilIdle();
  const show3 = events.find(e => e.type === 'wrap:show');
  assert.strictEqual(show3.hp, 50, 'Test 3a: HP must NOT drop before flare');
  assert.strictEqual(vm.runInContext('G.hp', ctx), 48, 'Test 3a: HP drops by 2 after flare');
  assert(ctx.__slashes.some(s => s.color === '#fb923c'), 'Test 3a: orange heat slash VFX');

  setupCombat(['cur_heat_damage'], [], { hp: 50, block: 3 });
  vm.runInContext(`resolveEndTurnCurses(G.combat, actionToken, { retainAll: false });`, ctx);
  await runClockUntilIdle();
  assert.strictEqual(vm.runInContext('G.hp', ctx), 50, 'Test 3b: block prevents heat damage');
  assert.strictEqual(vm.runInContext('G.combat.block', ctx), 1, 'Test 3b: block reduced from 3 to 1');
  console.log('PASS Test 3: cur_heat_damage animates before damage / block');

  // Test 4: Two cur_residual_load + 1 normal + 1 st_corrupt (= 4 cards total)
  // BOTH cur_residual_load must snapshot handCount=4 and deal 4 each (total -8 HP), with ZERO double discard!
  setupCombat(['cur_residual_load', 'cur_residual_load', 'des_strike', 'st_corrupt'], [], { hp: 50 });
  vm.runInContext(`resolveEndTurnCurses(G.combat, actionToken, { retainAll: false });`, ctx);
  await runClockUntilIdle();
  const flares4 = events.filter(e => e.type === 'wrap:flare');
  const flies4 = events.filter(e => e.type === 'wrap:flying');
  assert.strictEqual(flares4.length, 2, 'Test 4: both residual curses must animate');
  assert.strictEqual(flares4[0].hp, 50, 'Test 4: first residual has not dealt damage before flare');
  assert.strictEqual(flies4[0].hp, 46, 'Test 4: first residual deals 4 (50->46)');
  assert.strictEqual(flares4[1].hp, 46, 'Test 4: second residual has not dealt damage before its flare');
  assert.strictEqual(flies4[1].hp, 42, 'Test 4: second residual ALSO deals snapshotted 4 (46->42)');
  assert.strictEqual(vm.runInContext('G.combat.hand.length', ctx), 2, 'Test 4: strike + st_corrupt remain in hand');
  assert.strictEqual(vm.runInContext('G.combat.discardPile.length', ctx), 2, 'Test 4: exactly 2 curses discarded');
  console.log('PASS Test 4: Multiple cur_residual_load snapshot hand count and animate sequentially');

  // Test 5: retainAll (aesRetainHand) -> curse returns to hand instead of discard pile
  setupCombat(['cur_latency'], [], { retainAll: true });
  vm.runInContext(`resolveEndTurnCurses(G.combat, actionToken, { retainAll: true });`, ctx);
  await runClockUntilIdle();
  assert(events.some(e => e.type === 'wrap:returning'), 'Test 5: retained curse uses returning animation');
  assert(!events.some(e => e.type === 'wrap:flying'), 'Test 5: retained curse must NOT fly to discard');
  assert.strictEqual(vm.runInContext('G.combat.hand.length', ctx), 1, 'Test 5: retained curse stays in hand');
  assert.strictEqual(vm.runInContext('G.combat.discardPile.length', ctx), 0, 'Test 5: retained curse NOT discarded');
  console.log('PASS Test 5: Retained curse returns to hand cleanly without discarding');

  // Test 6: cur_cheater drawn via drawCardsAnimated -> animates BEFORE cheaterMode -> true (non-ethereal, eternal, single-turn enemy 1.25x, player 1x)
  setupCombat([], ['des_strike', 'cur_cheater'], { hp: 70, maxHp: 80 });
  const cheaterCardDef = vm.runInContext(`GAME_DATA.cards.cur_cheater`, ctx);
  assert.strictEqual(cheaterCardDef.ethereal, false, 'Test 6: cur_cheater must have ethereal = false');
  assert.strictEqual(cheaterCardDef.eternal, true, 'Test 6: cur_cheater must keep eternal = true');
  assert(!cheaterCardDef.desc.includes('41') && cheaterCardDef.desc.includes('本回合') && cheaterCardDef.desc.includes('1.25 倍') && !cheaterCardDef.desc.includes('虛無') && cheaterCardDef.desc.includes('永恆'), 'Test 6: cur_cheater desc updated');
  const dmgBefore = vm.runInContext(`calcDmg(10, G.combat.enemies[0])`, ctx);
  vm.runInContext(`drawCardsAnimated(2, actionToken);`, ctx);
  await runClockUntilIdle();
  const show6 = events.find(e => e.type === 'wrap:show');
  const flare6 = events.find(e => e.type === 'wrap:flare');
  const ret6 = events.find(e => e.type === 'wrap:returning');
  assert(show6 && flare6 && ret6, 'Test 6: cur_cheater must show -> flare -> return');
  assert(show6.pill.includes('抽牌觸發'), 'Test 6: pill shows 抽牌觸發');
  assert.strictEqual(show6.cheater, false, 'Test 6: cheaterMode must NOT activate before flare!');
  assert.strictEqual(show6.maxHp, 80, 'Test 6: maxHp must stay 80 before flare!');
  assert.strictEqual(flare6.cheater, false, 'Test 6: flare begins right before activating Cheater Mode');
  assert.strictEqual(ret6.cheater, true, 'Test 6: cheaterMode activates during flare before returning');
  assert.strictEqual(vm.runInContext('G.maxHp', ctx), 80, 'Test 6: cur_cheater must NOT change maxHp');
  assert.strictEqual(vm.runInContext('G.hp', ctx), 70, 'Test 6: cur_cheater must NOT change hp');
  assert.strictEqual(vm.runInContext('calcDmg(10, G.combat.enemies[0])', ctx), dmgBefore, 'Test 6: player damage must NOT be doubled in cheaterMode');
  const enemyHits6 = vm.runInContext(`(() => {
    const en = { uid: 9, id: 'en_t', hp: 50, maxHp: 50, str: 0, weak: 0, vuln: 0, intent: { cat: 'attack', baseDamage: 10, hits: 1 } };
    return getEnemyAttackHits(en, G.combat);
  })()`, ctx);
  assert.strictEqual(enemyHits6[0], 12, 'Test 6: enemy attack damage must be 1.25x (floor(10 * 1.25) = 12)');
  const poisonDmg6 = vm.runInContext(`(() => {
    const en = { uid: 9, id: 'en_t', hp: 50, maxHp: 50, poison: 10, weak: 0, intangible: 0, safetyCode: 0, invincibleCap: 0 };
    return calcUpcomingEnemyPoisonDmg(en, G.combat);
  })()`, ctx);
  assert.strictEqual(poisonDmg6, 10, 'Test 6: enemy poison damage must NOT be doubled in cheaterMode');
  assert.strictEqual(vm.runInContext('G.combat.hand.length', ctx), 2, 'Test 6: both cards drawn into hand');
  assert.strictEqual(vm.runInContext('G.combat.discardPile.length', ctx), 0, 'Test 6: cur_cheater stays in hand');
  assert.strictEqual(vm.runInContext(`isCardEthereal(G.combat.hand.find(c => c.id === 'cur_cheater'))`, ctx), false, 'Test 6: cur_cheater must not be ethereal at end of turn');
  assert(bodyChildren.every(c => c._removed), 'Test 6: wrapper removed');
  // Test 6a: cheaterMode clears after enemy turn ends (only applies to the turn drawn)
  vm.runInContext(`
    G.combat.enemies = [];
    resolveEnemyActions(G.combat, actionToken, [], []);
  `, ctx);
  await runClockUntilIdle();
  assert.strictEqual(vm.runInContext('G.combat.cheaterMode', ctx), false, 'Test 6a: cheaterMode must reset to false after enemy turn finishes');
  const enemyHitsNextTurn = vm.runInContext(`(() => {
    const en = { uid: 9, id: 'en_t', hp: 50, maxHp: 50, str: 0, weak: 0, vuln: 0, intent: { cat: 'attack', baseDamage: 10, hits: 1 } };
    return getEnemyAttackHits(en, G.combat);
  })()`, ctx);
  assert.strictEqual(enemyHitsNextTurn[0], 10, 'Test 6a: enemy attack damage returns to 1x after cheaterMode expires');
  // Test 6b: court_innocent option discloses cur_cheater, permanently sets maxHp = 41 and clamps hp = min(hp, 41)
  const courtEv = vm.runInContext(`GAME_DATA.events.find(e => e.id === 'ev_assembly_court')`, ctx);
  const innocentOpt = courtEv && courtEv.opts.find(o => o.a === 'court_innocent');
  assert(innocentOpt && innocentOpt.s.includes('作弊者'), 'Test 6b: ev_assembly_court innocent option must disclose cur_cheater');
  vm.runInContext(`
    showEventResult = (msg) => { __lastEventMsg = msg; };
    playCardUpgradeAnim = null;
    spawnCardToDeckFly = null;
    markCardsSeen = () => {};
    G = { hero: { id: 'DES' }, hp: 70, maxHp: 80, relics: [], deck: [cloneCard('des_strike')], combat: null };
    runEventAction('court_innocent');
  `, Object.assign(ctx, { __lastEventMsg: '' }));
  assert.strictEqual(vm.runInContext('G.maxHp', ctx), 41, 'Test 6b: court_innocent must set maxHp to 41');
  assert.strictEqual(vm.runInContext('G.hp', ctx), 41, 'Test 6b: court_innocent must clamp hp to 41');
  assert(vm.runInContext(`G.relics.includes('rel_classmate_pencilcase')`, ctx), 'Test 6b: pencilcase relic granted');
  assert(vm.runInContext(`G.deck[0].upgraded`, ctx), 'Test 6b: existing deck card upgraded');
  assert(vm.runInContext(`G.deck.some(c => c.id === 'cur_cheater')`, ctx), 'Test 6b: cur_cheater added to deck');
  assert(ctx.__lastEventMsg.includes('最大生命值變為 41') && ctx.__lastEventMsg.includes('作弊者'), 'Test 6b: result message mentions maxHp 41 and cur_cheater');
  console.log('PASS Test 6: cur_cheater animates on draw (single-turn enemy 1.25x, non-ethereal, eternal, resets after enemy turn) & court_innocent discloses cur_cheater and sets maxHp=41');

  // Test 7: Lethal curse stops subsequent curses in hand
  setupCombat(['cur_residual_load', 'cur_latency', 'des_strike'], [], { hp: 2 });
  vm.runInContext(`resolveEndTurnCurses(G.combat, actionToken, { retainAll: false });`, ctx);
  await runClockUntilIdle();
  assert.strictEqual(events.filter(e => e.type === 'wrap:flare').length, 1, 'Test 7: second curse must not trigger after lethal');
  assert.strictEqual(vm.runInContext('G.hp', ctx), 0, 'Test 7: HP is 0');
  assert.strictEqual(vm.runInContext('G.combat.weak', ctx), 0, 'Test 7: cur_latency did not apply after death');
  console.log('PASS Test 7: Lethal curse halts remaining end-turn curses cleanly');

  // Test 8: Mid-animation abort (actionToken++) cleans up wrapper and skips effect
  setupCombat(['cur_latency']);
  vm.runInContext(`resolveEndTurnCurses(G.combat, actionToken, { retainAll: false });`, ctx);
  // Advance 100ms (during show, before flare at 260ms)
  const firstIdx = timerQueue.findIndex(t => !t.cleared && t.at <= 100);
  if (firstIdx >= 0) { const t = timerQueue.splice(firstIdx, 1)[0]; nowMs = t.at; t.fn(); }
  vm.runInContext(`actionToken++;`, ctx);
  await runClockUntilIdle();
  assert.strictEqual(vm.runInContext('G.combat.weak', ctx), 0, 'Test 8: aborted curse must NOT apply Weak');
  assert.strictEqual(vm.runInContext('G.combat.discardPile.length', ctx), 0, 'Test 8: aborted curse must NOT discard');
  assert(bodyChildren.every(c => c._removed), 'Test 8: aborted wrapper must be removed');
  console.log('PASS Test 8: Mid-animation abort removes wrapper and skips effect');

  console.log('\nALL 8 CURSE ANIMATION TESTS PASSED!');
})().catch(err => {
  console.error('Events:', events);
  console.error(err);
  process.exit(1);
});
