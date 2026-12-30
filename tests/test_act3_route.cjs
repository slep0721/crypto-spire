const fs = require('fs');
const vm = require('vm');
const assert = require('assert');

const html = fs.readFileSync(require('path').resolve(__dirname, '..', 'index.html'), 'utf8');
const mainJs = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)]
  .map(m => m[1])
  .reduce((a, b) => (b.length > a.length ? b : a), '');

const elMap = new Map();
const makeEl = (id = '') => ({
  id, children: [], dataset: {}, textContent: '', innerHTML: '',
  style: { setProperty() {} },
  classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
  setAttribute() {}, removeAttribute() {}, addEventListener() {},
  appendChild(c) { this.children.push(c); return c; },
  querySelector() { return null; }, querySelectorAll() { return []; },
  getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; }
});
const ctx = {
  console, Math, Date, JSON, Object, Array, Set, Map, Number, String, Boolean, RegExp, Error, Promise,
  setTimeout: () => 1, clearTimeout: () => {}, setInterval: () => 1, clearInterval: () => {},
  requestAnimationFrame: () => 1, cancelAnimationFrame: () => {},
  performance: { now: () => 0 },
  Audio: function() { return { play: () => Promise.resolve(), pause: () => {}, addEventListener() {}, removeEventListener() {} }; },
  Image: function() { return {}; },
  localStorage: { getItem: () => null, setItem: () => {} },
  location: { protocol: 'http:' }, navigator: { userAgent: '', standalone: false },
  window: { innerWidth: 1280, innerHeight: 720, addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }) },
  document: {
    body: makeEl('body'), documentElement: makeEl('html'), visibilityState: 'visible',
    getElementById: id => { if (!elMap.has(id)) elMap.set(id, makeEl(id)); return elMap.get(id); },
    createElement: () => makeEl(), createElementNS: () => makeEl(), createDocumentFragment: () => makeEl(),
    querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, removeEventListener() {}
  }
};
ctx.window.document = ctx.document;
ctx.window.navigator = ctx.navigator;
ctx.window.location = ctx.location;
ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(mainJs, ctx);

const map = vm.runInContext('buildFinalEndingMap()', ctx);
assert.strictEqual(map.totalFloors, 5, 'totalFloors must be 5');
assert.deepStrictEqual(
  ['1-2', '2-2', '3-2', '4-2', '5-2'].map(k => map.nodes[k].type),
  ['treasure', 'shop', 'rift_boss', 'rest', 'primordial_boss'],
  'Act 3 route sequence mismatch'
);
assert.strictEqual(
  JSON.stringify(map.edges),
  JSON.stringify([
    { from: '1-2', to: '2-2' },
    { from: '2-2', to: '3-2' },
    { from: '3-2', to: '4-2' },
    { from: '4-2', to: '5-2' }
  ]),
  'Act 3 edges mismatch'
);
assert(!html.includes('商人 → 火堆 → ???'), 'Old Act 3 route banner text must be removed');
assert(!html.includes('終幕夾擊菁英戰：'), 'Act 3 elite spoiler label must be removed');
assert(html.includes('次元裂縫'), 'Act 3 rift node label must be 次元裂縫');

const room = vm.runInContext(`
  G = { act: 3, ascension: 0, floor: 3, lamentCharges: 0, map: buildFinalEndingMap(), relics: [], deck: [] };
  createEncounterRoomData('rift_boss');
`, ctx);
assert.strictEqual(room.enemies.length, 1, 'Act 3 rift_boss must spawn 1 gatekeeper');
assert.strictEqual(room.enemies[0].id, 'en_rift_gatekeeper');
assert.strictEqual(room.enemies[0].hp, 240);
assert.strictEqual(room.enemies[0].artifact, 1);
assert.strictEqual(room.enemies[0].riftPhase, 'mouth');

(async () => {
  // Verify Act 3 Ending mode: rift_boss receives 2 safetyCode stacks and Eye phase deals 12 dmg + debuffs + st_daze(discard) + cur_wither(hand)
  const eyeIntent = await vm.runInContext(`(async () => {
    G = {
      hero: GAME_DATA.heroes.DES, hp: 70, maxHp: 70, act: 3, ascension: 5, dreadMode: true, endingMode: true,
      floor: 3, lamentCharges: 0, map: buildFinalEndingMap(), relics: [], deck: GAME_DATA.heroes.DES.starterDeck.map(cloneCard),
      potions: [null, null], battlesWon: 0
    };
    ensureExhaustFxCanvas = () => {};
    getExhaustFxSprites = () => {};
    showTurnBanner = async () => {};
    drawCardsAnimated = async () => {};
    renderCombat = () => {};
    showScreen = () => {};
    const r = createEncounterRoomData('rift_boss');
    await startCombatFromSnapshot(r);
    const gk = G.combat.enemies[0];
    gk.riftPhase = 'eye';
    rollEnemyIntent(gk);
    return { safetyCode: gk.safetyCode, intent: gk.intent };
  })()`, ctx);
  assert.strictEqual(eyeIntent.safetyCode, 2, 'Ending mode rift_boss must start with 2 safetyCode stacks');
  assert.strictEqual(eyeIntent.intent.cat, 'attack', 'Rift Gatekeeper eye phase must be an attack intent');
  assert.strictEqual(eyeIntent.intent.baseDamage, 12, 'Rift Gatekeeper eye phase must deal 12 base damage');
  assert.strictEqual(eyeIntent.intent.hits, 1);
  assert.strictEqual(eyeIntent.intent.weak, 1);
  assert.strictEqual(eyeIntent.intent.frail, 1);
  assert.strictEqual(
    JSON.stringify(eyeIntent.intent.statusList),
    JSON.stringify([
      { id: 'st_daze', dest: 'discard' },
      { id: 'cur_wither', dest: 'hand' }
    ])
  );
  assert.strictEqual(eyeIntent.intent.riftPhaseAction, 'eye');

  assert(!html.includes('act3BossPair'), 'Unused Act 3 dual-boss act3BossPair code must be removed');
  assert(!html.includes("kind === 'elite' && G.act === 3"), 'Unused Act 3 dual-boss encounter branch must be removed');

  // Verify Act 3 rift_boss post-battle rewards: no 30% HP heal, exactly 1 potion in loot
  const riftRewards = vm.runInContext(`(() => {
    let capturedLoot = null;
    G = {
      hero: GAME_DATA.heroes.DES, hp: 40, maxHp: 80, act: 3, ascension: 0, dreadMode: false, endingMode: true,
      floor: 3, lamentCharges: 0, map: buildFinalEndingMap(), relics: [], deck: GAME_DATA.heroes.DES.starterDeck.map(cloneCard),
      potions: [null, null], potionChance: 100, battlesWon: 0, bossesDefeated: 0, gold: 100,
      combat: { kind: 'rift_boss', enemies: [{ id: 'en_rift_gatekeeper', hp: 0 }], aesRepair: 0 }
    };
    const origOpenLoot = openLootScreen;
    openLootScreen = (payload) => { capturedLoot = payload; };
    updateTopBar = () => {};
    showFsToast = () => {};
    winCombat();
    openLootScreen = origOpenLoot;
    return {
      hpAfterWin: G.hp,
      potionCount: (capturedLoot?.items || []).filter(i => i.type === 'potion').length,
      relicCount: (capturedLoot?.items || []).filter(i => i.type === 'relic').length
    };
  })()`, ctx);
  assert.strictEqual(riftRewards.hpAfterWin, 40, 'Act 3 rift_boss win must NOT heal 30% HP');
  assert.strictEqual(riftRewards.potionCount, 1, 'Act 3 rift_boss loot must award exactly 1 potion');
  assert.strictEqual(riftRewards.relicCount, 3, 'Act 3 rift_boss loot must still award 3 relics');

  console.log('ALL ACT 3 5-FLOOR ROUTE TESTS PASSED:', room.enemies.map(e => `${e.name}(${e.hp}HP)`).join(' + '));
})().catch(err => { console.error(err); process.exit(1); });
