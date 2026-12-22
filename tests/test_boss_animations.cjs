const fs = require('fs');
const vm = require('vm');
const assert = require('assert');

const html = fs.readFileSync(require('path').resolve(__dirname, '..', 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
const mainJs = scripts.reduce((a, b) => (b.length > a.length ? b : a), '');

let nowMs = 0;
let nextTimerId = 1;
const timerQueue = [];
const spawned = [];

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
    id, children: [], dataset: {}, textContent: '', innerHTML: '', isConnected: true,
    offsetWidth: 100, offsetHeight: 40, offsetTop: 100, disabled: false, _removed: false,
    style: { _p: {}, setProperty(k, v) { this._p[k] = v; }, removeProperty(k) { delete this._p[k]; } },
    classList: makeClassList(),
    get className() { return [...this.classList._set].join(' '); },
    set className(v) { this.classList._set.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach(c => this.classList._set.add(c)); },
    setAttribute() {}, removeAttribute() {}, addEventListener() {}, removeEventListener() {},
    getBoundingClientRect() { return { left: 100, top: 100, width: 120, height: 140 }; },
    querySelector() { return makeEl(); }, querySelectorAll() { return []; },
    appendChild(child) {
      child.parentElement = this;
      this.children.push(child);
      if (this === bodyEl && (child.classList.contains('boss-skill-cutin') || child.classList.contains('boss-field-fx') || child.classList.contains('boss-attack-fx'))) {
        spawned.push(child);
      }
      return child;
    },
    remove() { this._removed = true; }
  };
  return el;
}

let reducedMotion = false;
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
    matchMedia: (q) => ({ matches: q.includes('reduced-motion') ? reducedMotion : false, addEventListener: () => {} })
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

(async () => {
  // 1. Ensure full-screen center cut-ins for non-Lee/non-Wang/non-Mingen bosses are REMOVED
  assert(!html.includes('.boss-skill-cutin'), 'Full-screen .boss-skill-cutin CSS must be removed');
  assert.strictEqual(vm.runInContext(`typeof playBossSkillCutin`, ctx), 'undefined', 'playBossSkillCutin must be removed');
  assert.strictEqual(vm.runInContext(`typeof playLeeTransformation`, ctx), 'function', 'Lee transformation must be kept');
  assert.strictEqual(vm.runInContext(`typeof playWangFinalBossIntro`, ctx), 'function', 'Wang transformation must be kept');
  assert.strictEqual(vm.runInContext(`typeof playMingenAwakening`, ctx), 'function', 'Mingen transformation must be kept');
  console.log('PASS 1: Full-screen boss cut-ins removed; Lee/Wang/Mingen transformations preserved');

  // 2. Check all 17 localized on-unit / field effects render + self-remove (no dimmed full-screen overlay)
  const fieldKeys = [
    'colossus_overdrive', 'colossus_clamp', 'colossus_stagger',
    'mitm_phase',
    'ddos_flood', 'ddos_charge', 'ddos_critical', 'ddos_burst',
    'inq_rollback', 'inq_interrogate', 'inq_barrier',
    'auto_steam', 'auto_overdrive',
    'sun_charge', 'moon_veil', 'moon_whisper', 'twin_eclipse'
  ];
  for (const k of fieldKeys) {
    spawned.length = 0;
    const anchor = makeEl('anchor');
    ctx.__anchor = anchor;
    vm.runInContext(`playBossFieldEffect('${k}', __anchor, actionToken);`, ctx);
    await runClockUntilIdle();
    assert.strictEqual(spawned.length, 1, `Field FX ${k} must append 1 overlay`);
    assert(spawned[0].className.includes('boss-field-' + k), `Field FX ${k} class mismatch`);
    assert(spawned[0]._removed, `Field FX ${k} must self-remove`);
  }
  console.log('PASS 2: All 11 boss field effects render and clean up');

  // 3. Check beginBossAttackAnimation covers all 7 non-Lee/non-Wang bosses and returns null for Lee & Wang
  const bossAtkCases = [
    { behavior: 'boss', intent: { cat: 'attack', nuke: true } },
    { behavior: 'boss', intent: { cat: 'attack', hits: 2 } },
    { behavior: 'boss_mitm', intent: { cat: 'attack', nuke: true } },
    { behavior: 'boss_mitm', intent: { cat: 'attack', hits: 2 } },
    { behavior: 'boss_ddos', intent: { cat: 'attack', hits: 3 } },
    { behavior: 'hc_boss_inquisitor', intent: { cat: 'attack', nuke: true } },
    { behavior: 'hc_boss_inquisitor', intent: { cat: 'attack', hits: 3 } },
    { behavior: 'hc_boss_automaton', intent: { cat: 'attack', automatonDischarge: true, nuke: true } },
    { behavior: 'hc_boss_automaton', intent: { cat: 'attack', hits: 2 } },
    { behavior: 'hc_boss_twin_sun', intent: { cat: 'attack', nuke: true } },
    { behavior: 'hc_boss_twin_sun', intent: { cat: 'attack', hits: 2 } },
    { behavior: 'hc_boss_twin_moon', intent: { cat: 'attack', hits: 2 } }
  ];
  for (const c of bossAtkCases) {
    spawned.length = 0;
    ctx.__tc = c;
    ctx.__target = makeEl('hero-unit');
    const p = vm.runInContext(`(async () => {
      const a = beginBossAttackAnimation(__tc, __tc.intent, __target);
      if (!a) return false;
      await a.waitForImpact(0);
      await a.finish();
      return true;
    })()`, ctx);
    await runClockUntilIdle();
    assert.strictEqual(await p, true, `Attack FX missing for ${c.behavior}`);
    assert.strictEqual(spawned.length, 1, `Attack FX must spawn 1 node for ${c.behavior}`);
    assert(spawned[0]._removed, `Attack FX must remove after finish for ${c.behavior}`);
  }
  assert.strictEqual(vm.runInContext(`beginBossAttackAnimation({ behavior: 'final_boss' }, { cat: 'attack' }, __target)`, ctx), null, 'Lee must NOT use generic boss attack FX');
  assert.strictEqual(vm.runInContext(`beginBossAttackAnimation({ behavior: 'boss_primordial_wang' }, { cat: 'attack' }, __target)`, ctx), null, 'Wang must NOT use generic boss attack FX');
  console.log('PASS 3: All 7 non-Lee/non-Wang boss attack animations work; Lee & Wang untouched');

  // 4. Check persistent visual state toggling before/after effects
  const u = makeEl('enemy-test');
  ctx.__u = u;
  vm.runInContext(`
    syncBossVisualStates({ behavior: 'boss', hp: 100, bruteForce: 0 }, __u);
  `, ctx);
  assert(!u.classList.contains('boss-colossus-overdrive'));
  vm.runInContext(`syncBossVisualStates({ behavior: 'boss', hp: 100, bruteForce: 2 }, __u);`, ctx);
  assert(u.classList.contains('boss-colossus-overdrive'));
  vm.runInContext(`syncBossVisualStates({ behavior: 'boss_mitm', hp: 100, intangible: 1 }, __u);`, ctx);
  assert(u.classList.contains('boss-mitm-phase') && !u.classList.contains('boss-colossus-overdrive'));
  vm.runInContext(`syncBossVisualStates({ behavior: 'boss_ddos', hp: 0, coreBurstTurn: 4, coreProtocol: 10 }, __u);`, ctx);
  assert(u.classList.contains('boss-ddos-critical') && !u.classList.contains('boss-ddos-active'));
  vm.runInContext(`syncBossVisualStates({ behavior: 'hc_boss_inquisitor', hp: 70, _inqSanctified: true }, __u);`, ctx);
  assert(u.classList.contains('boss-inq-sanctified'));
  vm.runInContext(`syncBossVisualStates({ behavior: 'hc_boss_automaton', hp: 100, clockCharge: 3 }, __u);`, ctx);
  assert(u.classList.contains('boss-auto-charge-3'));
  vm.runInContext(`syncBossVisualStates({ behavior: 'hc_boss_automaton', hp: 100, clockCharge: 0, _autoOverheated: true }, __u);`, ctx);
  assert(u.classList.contains('boss-auto-overheated') && !u.classList.contains('boss-auto-charge-3'));
  vm.runInContext(`syncBossVisualStates({ behavior: 'hc_boss_twin_sun', hp: 80, _eclipseAwakened: true }, __u);`, ctx);
  assert(u.classList.contains('boss-twin-eclipse'));
  vm.runInContext(`syncBossVisualStates({ behavior: 'hc_boss_twin_moon', hp: 80, _eclipseAwakened: true }, __u);`, ctx);
  assert(u.classList.contains('boss-twin-eclipse'));
  console.log('PASS 4: All persistent boss state classes toggle accurately before/after effects');

  // 5. Check hitEnemy triggers colossus_stagger, ddos_critical, and twin_eclipse
  spawned.length = 0;
  vm.runInContext(`
    popUnitText = () => {};
    G = { hero: { id: 'DES' }, hp: 80, maxHp: 80, relics: [], combat: { turnNum: 2, enemyTurnVuln: null, enemies: [] } };
    const col = { uid: 'c1', id: 'en_boss', name: 'Col', behavior: 'boss', hp: 100, maxHp: 100, block: 0, str: 4, bruteForce: 2, bruteDamage: 70, bruteThreshold: 76, weak: 0, vuln: 0, poison: 0, artifact: 0, intangible: 0, intent: {} };
    hitEnemy(col, 20, true);
    const ddos = { uid: 'd1', id: 'en_boss_ddos', name: 'DDoS', behavior: 'boss_ddos', hp: 10, maxHp: 100, block: 0, str: 0, coreProtocol: 16, weak: 0, vuln: 0, poison: 0, artifact: 0, intangible: 0, intent: {} };
    hitEnemy(ddos, 20, true);
    const sun = { uid: 's1', id: 'en_hc_boss_twin_sun', name: '索爾', behavior: 'hc_boss_twin_sun', hp: 10, maxHp: 86, block: 0, str: 0, weak: 0, vuln: 0, poison: 0, artifact: 0, intangible: 0, intent: {} };
    const moon = { uid: 'm1', id: 'en_hc_boss_twin_moon', name: '露娜', behavior: 'hc_boss_twin_moon', hp: 80, maxHp: 82, block: 0, str: 0, weak: 0, vuln: 0, poison: 0, artifact: 0, intangible: 0, intent: {} };
    G.combat.enemies = [sun, moon];
    hitEnemy(sun, 20, true);
  `, ctx);
  assert(spawned.some(el => el.className.includes('boss-field-colossus_stagger')), 'hitEnemy must trigger colossus_stagger');
  assert(spawned.some(el => el.className.includes('boss-field-ddos_critical')), 'hitEnemy must trigger localized ddos_critical');
  assert(spawned.some(el => el.className.includes('boss-field-twin_eclipse')), 'hitEnemy must trigger localized twin_eclipse');
  await runClockUntilIdle();
  assert(spawned.every(el => el._removed), 'All hitEnemy-triggered boss animations must clean up');
  console.log('PASS 5: hitEnemy triggers localized colossus_stagger, ddos_critical, and twin_eclipse cleanly');

  console.log('\nALL 5 BOSS ANIMATION TEST SUITES PASSED!');
})().catch(err => {
  console.error(err);
  process.exit(1);
});
