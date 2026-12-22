const fs = require('fs');
const vm = require('vm');
const assert = require('assert');

const html = fs.readFileSync(require('path').resolve(__dirname, '..', 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
const mainJs = scripts.reduce((a, b) => (b.length > a.length ? b : a), '');

function makeClassList(onChange) {
  const set = new Set();
  return {
    add(...cs) { cs.forEach(c => { if (c) { set.add(c); if (onChange) onChange('add', c); } }); },
    remove(...cs) { cs.forEach(c => { set.delete(c); if (onChange) onChange('remove', c); }); },
    toggle(c, force) { const on = force === undefined ? !set.has(c) : !!force; if (on) set.add(c); else set.delete(c); return on; },
    contains(c) { return set.has(c); },
    _set: set
  };
}

const trace = [];
const elMap = new Map();
function makeEl(id = '') {
  const el = {
    id, children: [], dataset: {}, textContent: '', innerHTML: '', isConnected: true, offsetWidth: 100, offsetHeight: 40, offsetTop: 100, disabled: false,
    style: { _p: {}, setProperty(k, v) { this._p[k] = v; } },
    get className() { return [...this.classList._set].join(' '); },
    set className(v) { this.classList._set.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach(c => this.classList._set.add(c)); },
    setAttribute() {}, removeAttribute() {}, addEventListener() {},
    getBoundingClientRect() { return { left: 100, top: 100, width: 100, height: 100 }; },
    querySelector() { return null; }, querySelectorAll() { return []; },
    appendChild(child) { child.parentElement = this; this.children.push(child); return child; },
    remove() {}
  };
  el.classList = makeClassList((op, cls) => {
    if (id === 'credits-overlay' && op === 'add' && ['slow-fade-in', 'open', 'closing', 'fast-close'].includes(cls)) {
      trace.push(`credits:${cls}`);
    }
    if (id === 'tower-dialog' && op === 'add' && cls === 'show') {
      trace.push('lee:dialog');
    }
    if (id === 'tower-scene' && op === 'add' && cls === 'dissolving') {
      trace.push('lee:dissolve');
    }
  });
  return el;
}

const bodyEl = makeEl('body');
const timers = [];
const ctx = {
  console, Math, Date, JSON, Object, Array, Set, Map, Number, String, Boolean, RegExp, Error, Promise,
  setTimeout: (fn, ms) => { const id = timers.length + 1; timers.push({ id, fn, ms }); return id; },
  clearTimeout: (id) => { const t = timers.find(x => x.id === id); if (t) t.cleared = true; },
  setInterval: () => 1, clearInterval: () => {},
  requestAnimationFrame: (fn) => { fn(999999); return 1; },
  cancelAnimationFrame: () => {},
  performance: { now: () => 0 },
  Audio: function() { return { play: () => Promise.resolve(), pause: () => {}, addEventListener: () => {} }; },
  Image: function() { return {}; },
  localStorage: { getItem: () => null, setItem: () => {} },
  location: { protocol: 'http:' },
  navigator: { userAgent: '', standalone: false },
  window: { innerWidth: 1280, innerHeight: 720, addEventListener: () => {}, removeEventListener: () => {}, matchMedia: () => ({ matches: false, addEventListener: () => {} }) },
  document: {
    body: bodyEl, documentElement: makeEl('html'),
    getElementById: (id) => { if (!elMap.has(id)) elMap.set(id, makeEl(id)); return elMap.get(id); },
    createElement: () => makeEl(), createDocumentFragment: () => makeEl(),
    querySelector: () => null, querySelectorAll: () => [], addEventListener: () => {}
  }
};
ctx.window.document = ctx.document;
ctx.window.navigator = ctx.navigator;
ctx.window.location = ctx.location;
ctx.globalThis = ctx;

vm.createContext(ctx);
vm.runInContext(mainJs, ctx);

async function flushTimers() {
  for (let guard = 0; guard < 50; guard++) {
    let ran = false;
    while (timers.length > 0) {
      const t = timers.shift();
      if (!t.cleared) { ran = true; t.fn(); }
    }
    await Promise.resolve();
    await Promise.resolve();
    if (!ran && timers.length === 0) break;
  }
}

(async () => {
  assert(html.includes('#credits-overlay.slow-fade-in'), 'CSS #credits-overlay.slow-fade-in missing');

  vm.runInContext(`
    const _origShowScreen = showScreen;
    showScreen = (id) => { __trace.push('screen:' + id); _origShowScreen(id); };
    showEnding = (victory) => { __trace.push('ending:' + victory); };
    openEndingPostLeeLoot = () => { __trace.push('endingLoot'); };
    playLeeVoice = (k) => { __trace.push('voice:' + k); };
    stopLeeVoice = () => {};
    switchBgmTrack = (k) => { if (k === 'credits') __trace.push('bgm:credits'); };
    stopBgmSmooth = () => { __trace.push('bgm:stop'); };
    updateTopBar = () => {};
  `, Object.assign(ctx, { __trace: trace }));

  // Test 1: Non-Ending mode defeating CodeName:Lee -> stays on combat while slow-fading black -> credits -> onBeforeClose switches to tower epilogue -> Lee dialogue -> Lee dissolve -> ending!
  trace.length = 0;
  vm.runInContext(`
    G = {
      hero: { id: 'AES', name: 'AES-256' }, hp: 50, maxHp: 76, relics: [], deck: [],
      battlesWon: 10, elitesDefeated: 2, bossesDefeated: 1, ascension: 0, dreadMode: false, endingMode: false,
      combat: { kind: 'final_boss', enemies: [{ id: 'en_final_boss', hp: 0 }] }
    };
    currentScreenId = 'scr-combat';
    winCombat();
  `, ctx);
  await flushTimers();

  const idxSlowFade = trace.indexOf('credits:slow-fade-in');
  const idxOpen = trace.indexOf('credits:open');
  const idxBgmCredits = trace.indexOf('bgm:credits');
  const idxTowerScreen = trace.indexOf('screen:scr-tower-epilogue');
  const idxClosing = trace.indexOf('credits:closing');
  const idxLeeDialog = trace.indexOf('lee:dialog');
  const idxLeeDissolve = trace.indexOf('lee:dissolve');
  const idxEnding = trace.indexOf('ending:true');

  assert(idxSlowFade >= 0 && idxOpen > idxSlowFade, 'Credits must slow-fade-in immediately after Lee combat');
  assert(idxBgmCredits > idxOpen, 'Credits BGM starts after slow fade-in');
  assert(idxTowerScreen > idxBgmCredits, 'Tower epilogue screen must NOT show before credits');
  assert(idxTowerScreen < idxClosing, 'Tower epilogue must swap in behind opaque black overlay BEFORE credits fade-out');
  assert(idxLeeDialog > idxClosing, 'Lee farewell dialogue plays AFTER credits close');
  assert(idxLeeDissolve > idxLeeDialog, 'Lee dissolve plays directly AFTER Lee dialogue (uninterrupted!)');
  assert(idxEnding > idxLeeDissolve, 'Ending screen follows Lee dissolve');

  // Test 2: Ending mode defeating Lee -> untouched (goes straight to openEndingPostLeeLoot, NO credits yet!)
  trace.length = 0;
  vm.runInContext(`
    G.endingMode = true;
    G.combat = { kind: 'final_boss', enemies: [{ id: 'en_final_boss', hp: 0 }] };
    winCombat();
  `, ctx);
  await flushTimers();
  assert.deepStrictEqual(trace, ['endingLoot'], 'Ending mode must still go to post-Lee loot (credits stay after Wang)');

  console.log('ALL POST-LEE CREDITS ROLL FLOW TESTS PASSED!');
})().catch(err => {
  console.error('Trace was:', trace);
  console.error(err);
  process.exit(1);
});
