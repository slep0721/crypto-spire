const fs = require('fs');
const vm = require('vm');
const assert = require('assert');

const html = fs.readFileSync(require('path').resolve(__dirname, '..', 'index.html'), 'utf8');
assert(fs.existsSync(require('path').resolve(__dirname, '..', 'assets', 'evc_inherit_spirit.jpg')), 'Card art image file must exist');

const mainJs = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)]
  .map(m => m[1])
  .reduce((a, b) => (b.length > a.length ? b : a), '');

const elMap = new Map();
const makeEl = (id = '') => ({
  id, children: [], dataset: {}, textContent: '', innerHTML: '',
  style: { setProperty() {}, removeProperty() {} },
  classList: {
    _s: new Set(),
    add(...xs) { xs.forEach(x => this._s.add(x)); },
    remove(...xs) { xs.forEach(x => this._s.delete(x)); },
    toggle(x, f) { if (f === undefined) { if (this._s.has(x)) this._s.delete(x); else this._s.add(x); } else if (f) this._s.add(x); else this._s.delete(x); },
    contains(x) { return this._s.has(x); }
  },
  setAttribute() {}, removeAttribute() {}, addEventListener() {}, removeEventListener() {},
  appendChild(c) { this.children.push(c); return c; },
  remove() {},
  querySelector() { return null; }, querySelectorAll() { return []; },
  getBoundingClientRect() { return { left: 100, top: 100, width: 140, height: 180 }; },
  getContext() { return { clearRect() {}, save() {}, restore() {}, fillRect() {}, beginPath() {}, arc() {}, fill() {}, stroke() {}, setTransform() {}, scale() {}, translate() {}, createRadialGradient: () => ({ addColorStop() {} }), createLinearGradient: () => ({ addColorStop() {} }) }; }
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

// 1. Check relic & card definitions
const res = vm.runInContext(`({
  relic: JSON.parse(JSON.stringify(GAME_DATA.relics.rel_codename_lee)),
  card: JSON.parse(JSON.stringify(GAME_DATA.cards.evc_inherit_spirit)),
  art: typeof getCardArtSVG === 'function' ? getCardArtSVG('evc_inherit_spirit') : '',
  inClassPool: availableCardTemplates().some(c => c.hero !== 'NEUTRAL' && c.id === 'evc_inherit_spirit'),
  inColorlessPool: (() => {
    let found = false;
    for (let i = 0; i < 60; i++) {
      if (rollColorlessCards(3).includes('evc_inherit_spirit')) found = true;
    }
    return found;
  })(),
  inCreativeAi: availableCardTemplates().filter(c => c.hero === 'NEUTRAL' && ['common', 'uncommon', 'rare'].includes(c.rarity)).some(c => c.id === 'evc_inherit_spirit'),
  costInRiftHand: getCardPlayCost(cloneCard('evc_inherit_spirit'), { riftHandPenalty: true }),
  retainedAtEnd: (() => {
    const c = cloneCard('evc_inherit_spirit');
    return !c.ethereal && !!c.retain;
  })()
})`, ctx);

assert(res.relic.desc.includes('2 張「傳承我的精神」'), `Unexpected relic desc: ${res.relic.desc}`);
assert.strictEqual(res.card.name, '傳承我的精神');
assert.strictEqual(res.card.cost, 0);
assert.strictEqual(res.card.energyGain, 1);
assert.strictEqual(res.card.draw, 1);
assert.strictEqual(res.card.retain, true);
assert.strictEqual(res.card.exhaust, true);
assert.strictEqual(res.card.ethereal, false);
assert.strictEqual(res.card.rarity, 'event');
assert.strictEqual(res.card.hero, 'NEUTRAL');
assert.strictEqual(res.inClassPool, false);
assert.strictEqual(res.inColorlessPool, false);
assert.strictEqual(res.inCreativeAi, false);
assert.strictEqual(res.costInRiftHand, 0);
assert.strictEqual(res.retainedAtEnd, true);
assert(res.art.includes('assets/evc_inherit_spirit.jpg'), `Expected art to include jpg path, got: ${res.art}`);
assert(html.includes('assets/evc_inherit_spirit.jpg'), 'HTML must reference assets/evc_inherit_spirit.jpg');
assert(!html.includes('純紀念遺物，沒有任何效果'), 'Old souvenir relic description must be replaced');

// 2. Test startCombatFromSnapshot injects 2 copies into hand
(async () => {
  await vm.runInContext(`(async () => {
    const heroId = Object.keys(GAME_DATA.heroes)[0];
    const heroObj = GAME_DATA.heroes[heroId];
    G = {
      act: 3, ascension: 0, floor: 3, maxHp: 80, hp: 80, gold: 100, bossesDefeated: 1,
      hero: heroObj, heroId, relics: ['rel_codename_lee'], deck: heroObj.starterDeck.slice(0, 6).map(id => cloneCard(id)),
      potions: [], maxPotions: 3, map: buildFinalEndingMap(), seenCards: [], seenRelics: [],
      stats: { combatsWon: 0, elitesWon: 0, damageDealt: 0, damageTaken: 0, cardsPlayed: 0 },
      runRng: () => 0.4
    };
    showTurnBanner = async () => {};
    drawCardsAnimated = async (n) => {
      for (let i = 0; i < n && G.combat.drawPile.length > 0 && G.combat.hand.length < HAND_LIMIT; i++) {
        G.combat.hand.push(G.combat.drawPile.pop());
      }
    };
    renderCombat = () => {};
    showScreen = () => {};
    await startCombatFromSnapshot(createEncounterRoomData('rift_boss'));
  })()`, ctx);
  const handCount = vm.runInContext(`G.combat.hand.filter(c => c.id === 'evc_inherit_spirit').length`, ctx);
  const totalCount = vm.runInContext(`G.combat.hand.filter(c => c.id === 'evc_inherit_spirit').length + G.combat.drawPile.filter(c => c.id === 'evc_inherit_spirit').length`, ctx);
  assert.strictEqual(handCount, 2, `Expected 2 copies in hand, got ${handCount}`);
  assert.strictEqual(totalCount, 2, `Expected 2 copies total, got ${totalCount}`);
  console.log('ALL LEE RELIC & INHERIT SPIRIT TESTS PASSED:', {
    relicName: res.relic.name,
    cardName: res.card.name,
    cost: res.card.cost,
    energyGain: res.card.energyGain,
    draw: res.card.draw,
    retain: res.card.retain,
    exhaust: res.card.exhaust,
    addedToHand: handCount
  });
})().catch(err => { console.error(err); process.exit(1); });
