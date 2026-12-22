const fs = require('fs');
const vm = require('vm');
const assert = require('assert');

const html = fs.readFileSync(require('path').resolve(__dirname, '..', 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
const mainJs = scripts.reduce((a, b) => (b.length > a.length ? b : a), '');

function makeClassList(el) {
  const set = new Set();
  return {
    add(...cs) { cs.forEach(c => { if (c) set.add(c); }); el._syncClass(); },
    remove(...cs) { cs.forEach(c => set.delete(c)); el._syncClass(); },
    toggle(c, force) {
      const on = force === undefined ? !set.has(c) : !!force;
      if (on) set.add(c); else set.delete(c);
      el._syncClass();
      return on;
    },
    contains(c) { return set.has(c); },
    _set: set
  };
}

function makeEl(id = '', rect = { left: 100, top: 100, width: 100, height: 100 }) {
  const el = {
    id,
    children: [],
    dataset: {},
    style: {
      _props: {},
      setProperty(k, v) { this._props[k] = v; },
      getPropertyValue(k) { return this._props[k] || ''; }
    },
    textContent: '',
    innerHTML: '',
    isConnected: true,
    offsetWidth: 100,
    _rect: rect,
    _attrs: {},
    get className() { return [...this.classList._set].join(' '); },
    set className(v) {
      this.classList._set.clear();
      String(v || '').split(/\s+/).filter(Boolean).forEach(c => this.classList._set.add(c));
    },
    _syncClass() {},
    setAttribute(k, v) { this._attrs[k] = String(v); },
    removeAttribute(k) { delete this._attrs[k]; },
    appendChild(child) {
      child.parentElement = this;
      this.children.push(child);
      if (child.id) elMap.set(child.id, child);
      return child;
    },
    remove() {
      if (this.parentElement) {
        const i = this.parentElement.children.indexOf(this);
        if (i >= 0) this.parentElement.children.splice(i, 1);
      }
      this.isConnected = false;
    },
    getBoundingClientRect() { return this._rect; },
    addEventListener() {},
    querySelector(sel) {
      if (sel.includes('data-slot-idx')) {
        const m = sel.match(/data-slot-idx="(\d+)"/);
        if (m) return this.children.find(c => c._attrs['data-slot-idx'] === m[1]) || null;
      }
      if (sel.startsWith('.')) {
        const cls = sel.slice(1);
        return this.children.find(c => c.classList.contains(cls)) || null;
      }
      return null;
    },
    querySelectorAll() { return []; }
  };
  el.classList = makeClassList(el);
  return el;
}

const elMap = new Map();
const bodyEl = makeEl('body', { left: 0, top: 0, width: 1280, height: 720 });
const heroUnit = makeEl('hero-unit', { left: 160, top: 260, width: 150, height: 180 });
const heroSprite = makeEl('hero-sprite', { left: 175, top: 280, width: 120, height: 140 });
const heroMechBar = makeEl('hero-mech-bar', { left: 140, top: 230, width: 220, height: 28 });
for (let i = 0; i < 4; i++) {
  const s = makeEl('', { left: 140 + i * 54, top: 230, width: 50, height: 24 });
  s.className = 'mech-pip aes-slot';
  s.setAttribute('data-slot-idx', String(i));
  heroMechBar.appendChild(s);
}
const energyOrb = makeEl('energy-orb', { left: 40, top: 580, width: 64, height: 64 });
const heroHpWrap = makeEl('hero-hp-wrap');
const heroHpFill = makeEl('hero-hp-fill');
const heroHpPoison = makeEl('hero-hp-poison');
const heroHpTxt = makeEl('hero-hp-txt');
const enemyEl1 = makeEl('enemy-e1', { left: 820, top: 260, width: 140, height: 170 });
const enemyEl2 = makeEl('enemy-e2', { left: 1000, top: 260, width: 140, height: 170 });

[heroUnit, heroSprite, heroMechBar, energyOrb, heroHpWrap, heroHpFill, heroHpPoison, heroHpTxt, enemyEl1, enemyEl2]
  .forEach(e => elMap.set(e.id, e));

const ctx = {
  console, Math, Date, JSON, Object, Array, Set, Map, Number, String, Boolean, RegExp, Error, Promise,
  setTimeout: (fn, ms) => { if ((ms || 0) <= 200) fn(); return 1; },
  clearTimeout: () => {},
  setInterval: () => 1,
  clearInterval: () => {},
  requestAnimationFrame: (fn) => fn(),
  cancelAnimationFrame: () => {},
  performance: { now: () => 0 },
  localStorage: { getItem: () => null, setItem: () => {} },
  Audio: function() { return { play: () => Promise.resolve(), pause: () => {}, addEventListener: () => {}, currentTime: 0, volume: 0, loop: false }; },
  Image: function() { return {}; },
  location: { protocol: 'http:' },
  navigator: { userAgent: '', standalone: false },
  window: { innerWidth: 1280, innerHeight: 720, addEventListener: () => {}, matchMedia: () => ({ matches: false, addEventListener: () => {} }) },
  document: {
    body: bodyEl,
    documentElement: makeEl('html'),
    getElementById: (id) => {
      if (elMap.has(id)) return elMap.get(id);
      if (id === 'aes-vfx-layer') return null;
      const stub = makeEl(id, { left: 0, top: 0, width: 100, height: 40 });
      elMap.set(id, stub);
      return stub;
    },
    createElement: () => makeEl(),
    createDocumentFragment: () => makeEl(),
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {}
  }
};
ctx.window.document = ctx.document;
ctx.window.navigator = ctx.navigator;
ctx.window.location = ctx.location;
ctx.globalThis = ctx;

vm.createContext(ctx);
vm.runInContext(mainJs, ctx);
vm.runInContext('renderCombat = () => {};', ctx);

(async () => {
  // 1. Test HTML & CSS presence
  assert(html.includes('id="hero-hp-poison"'), 'hero-hp-poison missing from HTML');
  assert(html.includes('<div class="unit-hp-poison"></div>'), 'enemy unit-hp-poison missing from template');
  assert(html.includes('data-slot-idx="${i}"'), 'aes slot data-slot-idx missing');
  assert(html.includes('.unit-hp-poison'), 'CSS .unit-hp-poison missing');
  assert(html.includes('.aes-beam-wrap'), 'CSS .aes-beam-wrap missing');
  assert(html.includes('.aes-shift-dome'), 'CSS .aes-shift-dome missing');
  assert(html.includes('.aes-arc-orb'), 'CSS .aes-arc-orb missing');
  assert(html.includes('.poison-splash-vfx'), 'CSS .poison-splash-vfx missing');
  assert(html.includes('.aes-key-burst'), 'CSS .aes-key-burst missing');

  // 2. Test Erosion HP bar math & classes
  vm.runInContext(`G = { hp: 50, maxHp: 76, relics: [], hero: { id: 'AES' }, combat: {
    cheaterMode: false, powerTdesExploitWeakness: 0, intangible: 0, poison: 0,
    aesFocus: 0, aesMaxSlots: 4, aesSlots: ['sub','shift','mix','key'],
    aesFirstEvokeDone: false, block: 0, energy: 3, enemies: []
  } }; actionToken = 1;`, ctx);

  const r1 = vm.runInContext(`(() => {
    const e = { hp: 40, maxHp: 50, poison: 15, weak: 0, intangible: 0, safetyCode: 0, invincibleCap: 0, invincibleLeft: 0 };
    return calcUpcomingEnemyPoisonDmg(e, G.combat);
  })()`, ctx);
  assert.strictEqual(r1, 15, 'Normal enemy poison dmg');

  const r2 = vm.runInContext(`(() => {
    const e = { hp: 40, maxHp: 50, poison: 15, weak: 0, intangible: 1, safetyCode: 0, invincibleCap: 0, invincibleLeft: 0 };
    return calcUpcomingEnemyPoisonDmg(e, G.combat);
  })()`, ctx);
  assert.strictEqual(r2, 1, 'Intangible caps enemy poison dmg to 1');

  const r3 = vm.runInContext(`(() => {
    const e = { hp: 40, maxHp: 50, poison: 15, weak: 0, intangible: 0, safetyCode: 0, invincibleCap: 10, invincibleLeft: 6 };
    return calcUpcomingEnemyPoisonDmg(e, G.combat);
  })()`, ctx);
  assert.strictEqual(r3, 6, 'Invincible cap clamps upcoming enemy poison dmg');

  const r4 = vm.runInContext(`(() => {
    G.relics = ['rel_tungsten_rod'];
    G.combat.poison = 5;
    const d = calcUpcomingHeroPoisonDmg(G.combat);
    G.relics = [];
    return d;
  })()`, ctx);
  assert.strictEqual(r4, 4, 'Tungsten rod reduces upcoming hero poison dmg by 1');

  // Non-lethal HP bar preview positioning (nested right-aligned inside fill)
  ctx.applyHpBarPoisonPreview(heroHpWrap, heroHpFill, heroHpPoison, 40, 50, 15, 15);
  assert(heroHpWrap.classList.contains('has-poison'), 'has-poison class set');
  assert(heroHpFill.classList.contains('poisoned'), 'fill gets poisoned emerald base');
  assert(!heroHpWrap.classList.contains('poison-lethal'), 'not lethal when 15 < 40');
  assert(heroHpPoison.classList.contains('show'), 'poison bar shown');
  assert.strictEqual(heroHpPoison.style.width, '37.5%', 'pctOfFill = 15/40 = 37.5%');

  // Capped poison (e.g. Lee invincibleLeft=2, poison=34): fill still green poisoned, tip shows capped %
  ctx.applyHpBarPoisonPreview(heroHpWrap, heroHpFill, heroHpPoison, 75, 220, 34, 2);
  assert(heroHpWrap.classList.contains('has-poison'), 'has-poison stays true when stacks > 0');
  assert(heroHpFill.classList.contains('poisoned'), 'fill stays poisoned emerald even when capped');
  assert(!heroHpWrap.classList.contains('poison-lethal'), 'capped 2 < 75 is not lethal');
  assert(heroHpPoison.classList.contains('show'), 'capped tip shown');
  assert(Math.abs(parseFloat(heroHpPoison.style.width) - (2 / 75 * 100)) < 0.01, 'capped tip pct = 2/75');

  // Cap exhausted (invincibleLeft=0, poison=34): fill still green poisoned, loss overlay hidden
  ctx.applyHpBarPoisonPreview(heroHpWrap, heroHpFill, heroHpPoison, 75, 220, 34, 0);
  assert(heroHpWrap.classList.contains('has-poison'), 'has-poison true when stacks > 0 even if cap=0');
  assert(heroHpFill.classList.contains('poisoned'), 'fill still poisoned emerald');
  assert(!heroHpPoison.classList.contains('show'), 'loss overlay hidden when upcoming dmg is 0');

  // Lethal HP bar preview positioning
  ctx.applyHpBarPoisonPreview(heroHpWrap, heroHpFill, heroHpPoison, 12, 50, 20, 20);
  assert(heroHpWrap.classList.contains('has-poison'), 'has-poison set on lethal');
  assert(heroHpWrap.classList.contains('poison-lethal'), 'poison-lethal set when 20 >= 12');
  assert.strictEqual(heroHpPoison.style.width, '100%', 'lethal fills 100% of hp fill');

  // Cleared poison resets cleanly
  ctx.applyHpBarPoisonPreview(heroHpWrap, heroHpFill, heroHpPoison, 40, 50, 0, 0);
  assert(!heroHpWrap.classList.contains('has-poison'), 'has-poison cleared');
  assert(!heroHpFill.classList.contains('poisoned'), 'poisoned class cleared');
  assert(!heroHpWrap.classList.contains('poison-lethal'), 'poison-lethal cleared');
  assert(!heroHpPoison.classList.contains('show'), 'poison bar hidden');

  // 3. Test all 4 AES node VFX (passive + evoke) & Mix poison ordering
  vm.runInContext(`
    G.combat.enemies = [
      { uid: 'e1', name: 'A', hp: 30, maxHp: 30, block: 0, poison: 0, vuln: 0, weak: 0, str: 0, artifact: 0, intangible: 0 },
      { uid: 'e2', name: 'B', hp: 50, maxHp: 50, block: 0, poison: 0, vuln: 0, weak: 0, str: 0, artifact: 0, intangible: 0 }
    ];
  `, ctx);

  await vm.runInContext(`(async () => {
    await triggerAesNodePassive('sub', 1, 0);
    await triggerAesNodePassive('shift', 1, 1);
    await triggerAesNodePassive('mix', 1, 2);
    await triggerAesNodePassive('key', 1, 3);
  })()`, ctx);

  const layer = elMap.get('aes-vfx-layer');
  assert(layer, '#aes-vfx-layer created');
  const passiveClasses = layer.children.map(c => c.className);
  assert(passiveClasses.some(c => c.includes('aes-beam-wrap')), 'sub passive spawns beam');
  assert(passiveClasses.some(c => c.includes('aes-sub-impact')), 'sub passive spawns impact');
  assert(passiveClasses.some(c => c.includes('aes-shift-dome')), 'shift passive spawns hex dome');
  assert(passiveClasses.some(c => c.includes('aes-arc-orb') && c.includes('tone-mix')), 'mix passive spawns emerald arc orb');
  assert(passiveClasses.some(c => c.includes('aes-arc-orb') && c.includes('tone-key')), 'key passive spawns golden arc orb');
  assert(passiveClasses.some(c => c.includes('aes-key-burst')), 'key passive spawns golden burst');
  assert(energyOrb.classList.contains('orb-key-surge'), 'key passive pulses energy orb');
  assert(enemyEl2.children.some(c => c.className.includes('poison-splash-vfx')), 'mix passive splashes highest-HP enemy');
  assert.strictEqual(vm.runInContext('G.combat.enemies[1].poison', ctx), 2, 'mix passive applies +2 poison to highest-HP enemy');

  // Clear VFX layer and test all 4 Evokes + verify Mix evoke applies poison BEFORE detonating
  layer.children.length = 0;
  enemyEl1.children.length = 0;
  enemyEl2.children.length = 0;

  const hpBeforeMixEvoke = vm.runInContext('G.combat.enemies[0].hp', ctx);
  await vm.runInContext(`(async () => {
    await evokeAesNode('sub', 1);
    await evokeAesNode('shift', 1);
    await evokeAesNode('mix', 1);
    await evokeAesNode('key', 1);
  })()`, ctx);

  const evokeClasses = layer.children.map(c => c.className);
  assert.strictEqual(evokeClasses.filter(c => c.includes('aes-evoke-ring')).length, 4, 'all 4 evokes spawn evoke ring');
  assert(evokeClasses.some(c => c.includes('aes-beam-wrap') && c.includes('is-evoke')), 'sub evoke spawns heavy beam');
  assert(evokeClasses.some(c => c.includes('aes-shift-dome') && c.includes('is-evoke')), 'shift evoke spawns big dome');
  assert(evokeClasses.filter(c => c.includes('aes-arc-orb') && c.includes('tone-mix') && c.includes('is-evoke')).length >= 2, 'mix evoke fires arcs to all living enemies');
  assert(evokeClasses.some(c => c.includes('aes-key-burst') && c.includes('is-evoke')), 'key evoke spawns big golden burst');
  assert(energyOrb.classList.contains('orb-key-burst'), 'key evoke bursts energy orb');

  // Verify Mix evoke applied +4 poison FIRST and THEN detonated for 4 on e1 (which had 0 poison before!)
  const e1After = vm.runInContext('({ hp: G.combat.enemies[0].hp, poison: G.combat.enemies[0].poison })', ctx);
  // e1 took 9 from sub evoke + 4 from mix evoke detonation = 13 dmg total
  assert.strictEqual(e1After.poison, 4, 'e1 has 4 poison after mix evoke (not decremented on detonate)');
  assert.strictEqual(hpBeforeMixEvoke - e1After.hp, 13, 'e1 took 9 (sub evoke) + 4 (newly applied mix poison detonated immediately)');
  // Unique SVG gradient IDs check
  const allSvgIds = [...enemyEl1.children, ...enemyEl2.children]
    .map(c => (c.innerHTML.match(/id="([^"]+)"/) || [])[1])
    .filter(Boolean);
  assert.strictEqual(new Set(allSvgIds).size, allSvgIds.length, 'poison splash gradient IDs are unique');

  console.log('ALL EROSION HP BAR & AES NODE VFX TESTS PASSED!');
})().catch(err => {
  console.error(err);
  process.exit(1);
});
