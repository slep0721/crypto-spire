'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'crypto_spire.html'), 'utf8');
const noop = () => {};
function element() {
  return {
    style: { setProperty: noop, removeProperty: noop },
    classList: { add: noop, remove: noop, toggle: noop, contains: () => false },
    dataset: {},
    children: [],
    addEventListener: noop,
    removeEventListener: noop,
    appendChild: noop,
    remove: noop,
    setAttribute: noop,
    removeAttribute: noop,
    querySelector: () => null,
    querySelectorAll: () => [],
    getBoundingClientRect: () => ({ x: 0, y: 0, left: 0, top: 0, width: 120, height: 110, right: 120, bottom: 110 }),
  };
}
const storage = new Map();
const env = {
  console,
  assert,
  URL,
  URLSearchParams,
  TextEncoder,
  performance,
  document: {
    ...element(),
    body: element(),
    documentElement: element(),
    getElementById: element,
    createElement: element,
    createElementNS: element,
    createDocumentFragment: element,
  },
  localStorage: {
    getItem: (k) => storage.get(k) ?? null,
    setItem: (k, v) => storage.set(k, v),
    removeItem: (k) => storage.delete(k),
  },
  location: { href: 'http://localhost/', protocol: 'http:', search: '' },
  navigator: { userAgent: '' },
  requestAnimationFrame: noop,
  cancelAnimationFrame: noop,
  clearInterval: noop,
  setInterval: noop,
  clearTimeout: noop,
  setTimeout: (fn, ms) => { if (ms < 2000) queueMicrotask(fn); },
  addEventListener: noop,
  removeEventListener: noop,
  matchMedia: () => ({ matches: false, addEventListener: noop }),
  Audio: class { addEventListener() {} pause() {} play() { return Promise.resolve(); } },
};
env.window = env;
vm.createContext(env);
vm.runInContext(html.match(/<script>\s*([\s\S]*?)<\/script>/)[1], env, { filename: 'crypto_spire.html' });

for (const name of [
  'renderCombat', 'renderHand', 'showScreen', 'updateTopBar', 'updateTimer', 'saveFloorSnapshot',
  'showTurnBanner', 'pulseAura', 'popUnitText', 'spawnSlashVFX', 'spawnDiscardFly', 'spawnExhaustEmberVFX',
  'spawnExhaustFly', 'spawnDamageText', 'spawnFloatText', 'triggerUnitClassAnim', 'playAesNodeVfx',
  'pulseAesSlot', 'sleep', 'animSleep', 'playSfx', 'scheduleBgmSync', 'ensureExhaustFxCanvas',
  'getExhaustFxSprites', 'cancelCardDrag', 'mpCloseAllySupport', 'clearWangDialogue', 'stopWangVoice',
  'stopLeeChamberIntro', 'showFsToast', 'spawnBlockVFX', 'resolveEnemyActions',
]) env[name] = noop;

const HERO_CASES = [
  { heroId: 'DES', basic: ['des_strike', 'des_defend'], core: ['des_ebox', 'des_swap'], extra: 'des_c_jab' },
  { heroId: '3DES', basic: ['tdes_enc', 'tdes_dec'], core: ['tdes_ede', 'tdes_k2'], extra: 'tdes_c_bash' },
  { heroId: 'AES', basic: ['aes_sub', 'aes_shift'], core: ['aes_mix', 'aes_ark'], extra: 'aes_c_byte' },
  { heroId: 'RSA', basic: ['rsa_key', 'rsa_guard'], core: ['rsa_order', 'rsa_rush'], extra: 'rsa_storm' },
];

async function run() {
  const { heroes, relics } = GAME_DATA;
  assert.ok(relics.rel_void_core, 'rel_void_core should exist in GAME_DATA.relics');
  assert.equal(relics.rel_void_core.name, '虛無之核');

  for (const hc of HERO_CASES) {
    const hero = heroes[hc.heroId];
    Math.random = createSeededRng(42);
    G = {
      hero,
      hp: hero.maxHp,
      maxHp: hero.maxHp,
      gold: 99,
      relics: [hero.relicId, 'rel_void_core'],
      potions: [null, null, null],
      act: 1,
      floor: 1,
      map: { totalFloors: 16 },
      act1Variant: 'corridor',
      ascension: 0,
      normalFightCount: 0,
      usedEvents: [],
      deck: hero.starterDeck.map((id) => cloneCard(id)),
    };
    isBusy = false;
    currentScreenId = 'scr-combat';
    const room = createEncounterRoomData('enemy', 1, 'en_sniff');
    room.enemies[0].hp = room.enemies[0].maxHp = 500;
    await startCombatFromSnapshot(room);

    const C = G.combat;
    const basicNormal = cloneCard(hc.basic[0], false);
    const basicUpgraded = cloneCard(hc.basic[1], true);
    const coreA = cloneCard(hc.core[0], false);
    const coreB = cloneCard(hc.core[1], true);
    const extraCard = cloneCard(hc.extra, false);

    // Keyword text verification (formatCardDescDynamic -> hooked by formatCardDescClean)
    assert.match(formatCardDescDynamic(basicNormal, null, true), /虛無/, `${hc.heroId} basic strike should show 虛無`);
    assert.match(formatCardDescDynamic(basicUpgraded, null, true), /虛無/, `${hc.heroId} upgraded basic defend should show 虛無`);
    assert.equal(isVoidCoreEthereal(coreA), false, `${hc.heroId} core card A must NOT be marked by Void Core`);
    assert.equal(isVoidCoreEthereal(coreB), false, `${hc.heroId} core card B must NOT be marked by Void Core`);
    assert.equal(isCardEthereal(coreA), Boolean(coreA.ethereal), `${hc.heroId} core card A ethereal must match intrinsic flag`);
    assert.equal(isCardEthereal(coreB), Boolean(coreB.ethereal), `${hc.heroId} core card B ethereal must match intrinsic flag`);
    if (!coreA.ethereal) assert.doesNotMatch(formatCardDescDynamic(coreA, null, true), /虛無/, `${hc.heroId} core card A must NOT show 虛無`);
    if (!coreB.ethereal) assert.doesNotMatch(formatCardDescDynamic(coreB, null, true), /虛無/, `${hc.heroId} core card B must NOT show 虛無`);
    assert.doesNotMatch(formatCardDescDynamic(extraCard, null, true), /虛無/, `${hc.heroId} non-starter card must NOT show 虛無`);

    // End-of-turn exhaust vs discard verification
    C.hand = [basicNormal, basicUpgraded, coreA, coreB, extraCard];
    C.discardPile = [];
    C.exhaustPile = [];
    C.drawPile = [];
    await endPlayerTurn();

    const exhaustedIds = C.exhaustPile.map((c) => c.id);
    const discardedIds = C.discardPile.map((c) => c.id);
    assert.ok(exhaustedIds.includes(hc.basic[0]), `${hc.heroId} starter strike must exhaust at turn end`);
    assert.ok(exhaustedIds.includes(hc.basic[1]), `${hc.heroId} starter defend+ must exhaust at turn end`);
    if (!coreA.ethereal) {
      assert.ok(!exhaustedIds.includes(hc.core[0]), `${hc.heroId} core card A must NOT exhaust`);
      assert.ok(discardedIds.includes(hc.core[0]) || C.hand.some((c) => c.id === hc.core[0]), `${hc.heroId} core card A should stay in cycle`);
    }
    if (!coreB.ethereal) {
      assert.ok(!exhaustedIds.includes(hc.core[1]), `${hc.heroId} core card B must NOT exhaust`);
      assert.ok(discardedIds.includes(hc.core[1]) || C.hand.some((c) => c.id === hc.core[1]), `${hc.heroId} core card B should stay in cycle`);
    }
    assert.ok(!exhaustedIds.includes(hc.extra), `${hc.heroId} non-starter card must NOT exhaust`);

    // Without rel_void_core, non-intrinsic starter strike/defend must NOT exhaust
    G.relics = [hero.relicId];
    const withoutA = cloneCard(hc.basic[0]);
    const withoutB = cloneCard(hc.basic[1]);
    if (!withoutA.ethereal) assert.doesNotMatch(formatCardDescDynamic(withoutA, null, true), /虛無/, `${hc.heroId} without Void Core basic A should not show 虛無`);
    if (!withoutB.ethereal) assert.doesNotMatch(formatCardDescDynamic(withoutB, null, true), /虛無/, `${hc.heroId} without Void Core basic B should not show 虛無`);
    C.hand = [withoutA, withoutB];
    C.discardPile = [];
    C.exhaustPile = [];
    isBusy = false;
    await endPlayerTurn();
    const expectedIntrinsicExhaust = [withoutA, withoutB].filter((c) => c.ethereal).length;
    assert.equal(C.exhaustPile.length, expectedIntrinsicExhaust, `${hc.heroId} without Void Core should only exhaust intrinsically ethereal cards`);
  }

  console.log('[PASS] test_void_core: all 4 heroes starter strikes/defends gain Ethereal; core & non-starter cards unaffected.');
}

env.HERO_CASES = HERO_CASES;
vm.runInContext(`(${run.toString()})()`, env).catch((err) => {
  console.error(err);
  process.exit(1);
});
