'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'crypto_spire.html'), 'utf8');
const noop = () => {};

function makeEl(id = '') {
  const classes = new Set();
  const attrs = new Map();
  const children = [];
  const el = {
    id,
    innerHTML: '',
    textContent: '',
    disabled: false,
    hidden: false,
    checked: false,
    value: '',
    style: { setProperty: noop, removeProperty: noop },
    dataset: {},
    children,
    classList: {
      add: (...c) => c.forEach(x => classes.add(x)),
      remove: (...c) => c.forEach(x => classes.delete(x)),
      toggle: (c, f) => (f === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : (f ? classes.add(c) : classes.delete(c))),
      contains: c => classes.has(c),
    },
    addEventListener: noop,
    removeEventListener: noop,
    appendChild(child) { children.push(child); return child; },
    prepend(child) { children.unshift(child); return child; },
    remove: noop,
    setAttribute: (k, v) => attrs.set(k, String(v)),
    getAttribute: k => attrs.get(k) ?? null,
    removeAttribute: k => attrs.delete(k),
    querySelector: () => null,
    querySelectorAll: () => [],
    getBoundingClientRect: () => ({ x: 0, y: 0, left: 0, top: 0, width: 120, height: 110, right: 120, bottom: 110 }),
  };
  return el;
}

const byId = new Map();
function getById(id) {
  if (!byId.has(id)) byId.set(id, makeEl(id));
  return byId.get(id);
}

const store = new Map();
const env = {
  console, assert, URL, URLSearchParams, TextEncoder, performance,
  document: {
    ...makeEl('doc'),
    body: makeEl('body'),
    head: makeEl('head'),
    documentElement: makeEl('html'),
    getElementById: getById,
    createElement: tag => makeEl(tag),
    createElementNS: (_ns, tag) => makeEl(tag),
    createDocumentFragment: () => makeEl('frag'),
  },
  localStorage: {
    getItem: k => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: k => store.delete(k),
  },
  location: { href: 'http://localhost/', protocol: 'http:', search: '' },
  navigator: { userAgent: '' },
  requestAnimationFrame: cb => { cb(0); return 1; },
  cancelAnimationFrame: noop,
  setInterval: noop,
  clearInterval: noop,
  clearTimeout: noop,
  setTimeout: (fn, ms) => { if (ms < 1000) queueMicrotask(fn); return 1; },
  addEventListener: noop,
  removeEventListener: noop,
  matchMedia: () => ({ matches: false, addEventListener: noop }),
  Audio: class { addEventListener() {} pause() {} play() { return Promise.resolve(); } },
};
env.window = env;
vm.createContext(env);
for (const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
  vm.runInContext(m[1], env, { filename: 'crypto_spire.html' });
}

async function run() {
  for (const name of [
    'renderCombat', 'renderHand', 'showScreen', 'updateTopBar', 'updateTimer',
    'saveFloorSnapshot', 'showTurnBanner', 'pulseAura', 'popUnitText',
    'spawnSlashVFX', 'spawnDiscardFly', 'spawnExhaustEmberVFX', 'spawnExhaustFly',
    'spawnDamageText', 'spawnFloatText', 'triggerUnitClassAnim', 'sleep', 'animSleep',
    'playSfx', 'scheduleBgmSync', 'ensureExhaustFxCanvas', 'getExhaustFxSprites',
    'cancelCardDrag', 'mpCloseAllySupport', 'clearWangDialogue', 'stopWangVoice',
    'stopLeeChamberIntro', 'showFsToast', 'spawnBlockVFX', 'hideInfoPopup',
    'hideEventCardHoverPreview', 'fitShopCarpet', 'spawnCipherExecVfx',
  ]) {
    env[name] = noop;
  }

  const gd = vm.runInContext('GAME_DATA', env);
  assert.ok(env.CSOpt, 'CSOpt bundle must load');

  // 1) All shop-rollable relics have finite positive prices; no relic has non-finite price
  vm.runInContext(`G = { hero: GAME_DATA.heroes.DES, relics: [], gold: 300, hp: 80, maxHp: 80, deck: [], potions: [null, null, null] };`, env);
  for (const r of Object.values(gd.relics)) {
    assert.ok(Number.isFinite(r.price), `Relic ${r.id} has non-finite price: ${r.price}`);
    if (['common', 'uncommon', 'rare', 'shop'].includes(r.rarity)) {
      assert.ok(r.price > 0, `Shop-rollable relic ${r.id} must have positive price`);
      const pNormal = env.applyShopDiscount(r.price);
      assert.ok(Number.isFinite(pNormal) && pNormal > 0, `Discounted price invalid for ${r.id}`);
    }
  }
  vm.runInContext(`G.relics.push('rel_vip');`, env);
  assert.ok(Number.isFinite(env.applyShopDiscount(gd.relics.rel_lighter.price)));
  assert.ok(Number.isFinite(env.applyShopDiscount(gd.relics.rel_cannon.price)));

  // 2) cur_wither does NOT duplicate itself into discardPile at end of turn and stops on fatal HP
  vm.runInContext(`
    G = {
      hero: GAME_DATA.heroes.DES, relics: [], gold: 100, hp: 50, maxHp: 80,
      deck: [cloneCard('des_strike'), cloneCard('cur_wither')],
      potions: [null, null, null],
      combat: {
        turnNum: 1, block: 0, intangible: 0,
        hand: [cloneCard('cur_wither')],
        drawPile: [], discardPile: [], exhaustPile: [],
        enemies: []
      }
    };
  `, env);
  await vm.runInContext(`resolveEndTurnCurses(G.combat, actionToken, { retainAll: false })`, env);
  const witherResult = vm.runInContext(`({ hp: G.hp, handLen: G.combat.hand.length, discardLen: G.combat.discardPile.length })`, env);
  assert.deepEqual({ ...witherResult }, { hp: 47, handLen: 0, discardLen: 1 }, 'cur_wither must deal 3 dmg and enter discardPile exactly once');

  // Lethal cur_wither stops loop before second wither deals extra damage
  vm.runInContext(`
    G.hp = 2;
    G.combat.hand = [cloneCard('cur_wither'), cloneCard('cur_wither')];
    G.combat.discardPile = [];
  `, env);
  await vm.runInContext(`resolveEndTurnCurses(G.combat, actionToken, { retainAll: false })`, env);
  const lethalWither = vm.runInContext(`({ hp: G.hp, handLen: G.combat.hand.length, discardLen: G.combat.discardPile.length })`, env);
  assert.equal(lethalWither.hp, 0);
  assert.equal(lethalWither.discardLen, 1, 'Lethal cur_wither should stop before triggering remaining wither cards');

  // 3) Buying rel_royal_seal / rel_boomerang via shop inspect modal keeps enchantment picker open
  let capturedBuy = null;
  env.openShopItemInspect = info => { capturedBuy = info.onBuy; };
  vm.runInContext(`
    currentScreenId = 'scr-shop';
    G = {
      hero: GAME_DATA.heroes.DES, relics: [], gold: 500, hp: 80, maxHp: 80,
      deck: [cloneCard('des_strike'), cloneCard('des_defend')],
      potions: [null, null, null],
      _shopData: { relicIds: ['rel_royal_seal', 'rel_boomerang'], potionIds: [], classIds: [], colorlessIds: [], cardIds: [], boughtCards: [], boughtPotions: [], removed: false }
    };
    renderShop();
  `, env);
  // Trigger inspect modal path on the first shop relic (rel_royal_seal)
  const shelf = getById('shop-relics');
  assert.ok(shelf.children.length >= 2);
  // Invoke long-press / inspect flow by calling openShopItemInspect captured via direct inspectRelic
  // Instead, simulate clicking when gold < price is false -> test buyRelic(true) directly via inspect modal:
  vm.runInContext(`
    G.gold = 100; // temporarily below price so clicking icoBtn opens inspect modal
    renderShop();
  `, env);
  shelf.children[0].children[0].onclick();
  assert.equal(typeof capturedBuy, 'function', 'Inspect modal must capture onBuy callback');
  vm.runInContext(`G.gold = 500;`, env);
  const modal = getById('card-modal');
  modal.classList.add('open');
  assert.equal(capturedBuy(), true);
  assert.equal(modal.classList.contains('open'), true, 'Enchantment picker modal must remain open after buying from inspect modal');
  assert.equal(vm.runInContext('modalMandatory', env), true, 'Paid shop relic enchantment modal must be mandatory');

  // 4) mpCompactCard + restoreDeckCard preserves card enchantments
  const mpRoundTrip = vm.runInContext(`(() => {
    const c = cloneCard('des_strike');
    window.CSOpt.enchantments.enchantCard(c, 'ench_royal_seal', 1);
    const compact = mpCompactCard(c);
    const restored = restoreDeckCard(compact);
    return {
      compactEnch: compact.enchantment,
      restoredEnch: restored.enchantment,
      innate: !!restored.innate,
      retain: !!restored.retain,
    };
  })()`, env);
  assert.deepEqual({ ...mpRoundTrip.compactEnch }, { id: 'ench_royal_seal', level: 1 });
  assert.deepEqual({ ...mpRoundTrip.restoredEnch }, { id: 'ench_royal_seal', level: 1 });
  assert.equal(mpRoundTrip.innate, true);
  assert.equal(mpRoundTrip.retain, true);

  // 5) Multiplayer Guest RSA receives rel_postmark draw + rel_rsa_clock / rsa_red spread on Host end-of-turn cipher execution
  const sentDeltas = [];
  env.mpSend = msg => sentDeltas.push(msg);
  vm.runInContext(`
    G = {
      isMultiplayer: true,
      hero: GAME_DATA.heroes.RSA,
      relics: ['rel_postmark', 'rel_rsa_clock'],
      hp: 78, maxHp: 78, gold: 99,
      deck: [], potions: [null, null, null],
      combat: {
        combatSeed: 42, turnNum: 2,
        combatRng: createSeededRng(7),
        rsaExecCount: 0, pendingCardDraw: 0,
        rsaPowers: { ink: 0, bell: 0, red: 50, horizon: 0, castle: 0, aurora: 0, moonShard: 0, moonCipher: 0 },
        enemies: [
          { uid: 'e1', id: 'en_sniff', name: 'A', hp: 20, maxHp: 20, block: 0, cipher: 20, vuln: 0, weak: 0, poison: 0, str: 0, artifact: 0, intangible: 0, escaped: false },
          { uid: 'e2', id: 'en_sniff', name: 'B', hp: 40, maxHp: 40, block: 0, cipher: 0, vuln: 0, weak: 0, poison: 0, str: 0, artifact: 0, intangible: 0, escaped: false }
        ]
      }
    };
    MP.connected = true;
    MP.isHost = false;
    MP.playerId = 'guest1';
    MP.room = { hostId: 'host1' };
    MP.localTurnEnded = true;
    MP.localDowned = false;
  `, env);
  // Host sends ROUND_START snapshot where e1 was cipher-executed (_cipherExecuted: true)
  vm.runInContext(`
    mpApplyRemoteEnemies([
      { uid: 'e1', id: 'en_sniff', name: 'A', hp: 0, maxHp: 20, block: 0, cipher: 20, vuln: 0, weak: 0, poison: 0, str: 0, artifact: 0, intangible: 0, escaped: false, _cipherExecuted: true },
      { uid: 'e2', id: 'en_sniff', name: 'B', hp: 40, maxHp: 40, block: 0, cipher: 0, vuln: 0, weak: 0, poison: 0, str: 0, artifact: 0, intangible: 0, escaped: false, _cipherExecuted: false }
    ]);
  `, env);
  const guestRsa = vm.runInContext(`({
    execCount: G.combat.rsaExecCount,
    pendingDraw: G.combat.pendingCardDraw,
    survivorCipher: G.combat.enemies[1].cipher
  })`, env);
  assert.equal(guestRsa.execCount, 1);
  assert.equal(guestRsa.pendingDraw, 1, 'Guest rel_postmark must queue +1 draw for next turn');
  assert.equal(guestRsa.survivorCipher, 20, 'rel_rsa_clock (+10) + rsa_red (+10) must transfer 20 cipher to survivor');
  const cipherDeltas = sentDeltas.filter(m => m.event === 'ENEMY_DELTA' && m.payload?.debuffKind === 'cipher');
  assert.equal(cipherDeltas.length, 2, 'Guest cipher spread must send ENEMY_DELTA to host');

  // 6) RSA execute-attack cards (rsa_star / rsa_rush) still trigger execution & refund when target is ALREADY cipher-lethal with low HP
  vm.runInContext(`
    MP.connected = false;
    G = {
      isMultiplayer: false,
      hero: GAME_DATA.heroes.RSA,
      relics: ['rel_postmark'],
      hp: 78, maxHp: 78, gold: 99,
      deck: [], potions: [null, null, null],
      combat: {
        combatSeed: 77, turnNum: 1, energy: 2, maxEnergy: 3, block: 0,
        bonusStr: 0, nextAtkBonus: 0, weak: 0, vuln: 0, frail: 0, dexterity: 0,
        atkCounter: 0, turnAtkCount: 0, turnSkillCount: 0, playedThisTurn: 0,
        firstAtkDone: false, firstSkillDone: false, drawLocked: false, pendingCardDraw: 0,
        combatRng: createSeededRng(3), shuffleRng: createSeededRng(4),
        rsaExecCount: 0, rsaCipherThisTurn: false, rsaShardCount: 0, rsaNextCipherBonus: 0,
        rsaAuroraDiscount: 0, rsaOathEndCipher: 0, rsaRetain: 0, rsaInstantDraw: 0,
        rsaPowers: { ink: 0, bell: 0, red: 50, horizon: 0, castle: 0, aurora: 0, moonShard: 0, moonCipher: 0 },
        hand: [cloneCard('rsa_star')],
        drawPile: [cloneCard('rsa_key'), cloneCard('rsa_guard'), cloneCard('rsa_key'), cloneCard('rsa_guard')],
        discardPile: [], exhaustPile: [],
        enemies: [
          { uid: 'r1', id: 'en_sniff', name: 'A', hp: 10, maxHp: 30, block: 0, cipher: 12, vuln: 0, weak: 0, poison: 0, str: 0, artifact: 0, intangible: 0, escaped: false },
          { uid: 'r2', id: 'en_sniff', name: 'B', hp: 50, maxHp: 50, block: 0, cipher: 0, vuln: 0, weak: 0, poison: 0, str: 0, artifact: 0, intangible: 0, escaped: false }
        ]
      }
    };
    isBusy = false;
    currentScreenId = 'scr-combat';
  `, env);
  await vm.runInContext(`playCard(0, 0)`, env);
  const rsaPreExecRes = vm.runInContext(`({
    hp0: G.combat.enemies[0].hp,
    execCount: G.combat.rsaExecCount,
    energy: G.combat.energy,
    handLen: G.combat.hand.length,
    survivorCipher: G.combat.enemies[1].cipher
  })`, env);
  assert.equal(rsaPreExecRes.hp0, 0);
  assert.equal(rsaPreExecRes.execCount, 1, 'rsa_star must execute already-lethal low-HP enemy instead of killing via raw dmg');
  assert.equal(rsaPreExecRes.energy, 2, 'rsa_star must refund 2 energy on execution');
  assert.equal(rsaPreExecRes.handLen, 3, 'rsa_star (+2) + rel_postmark (+1) must draw 3 cards');
  assert.equal(rsaPreExecRes.survivorCipher, 13, 'rsa_red 50% must transfer ceil((12+14)*0.5)=13 cipher to survivor');

  // 7) Live damage preview for dmg_eq_blk / tdes_ede_slam / tdes_soul_pyre reflects rel_cannon & enchantments
  const previewCheck = vm.runInContext(`(() => {
    G = {
      hero: GAME_DATA.heroes['3DES'], relics: ['rel_cannon'], hp: 78, maxHp: 78, gold: 99, deck: [], potions: [null, null, null],
      combat: {
        block: 20, bonusStr: 0, nextAtkBonus: 0, weak: 0, vuln: 0, frail: 0, dexterity: 0, energy: 3, atkCounter: 0, exhaustPile: [],
        enemies: [{ uid: 'p1', hp: 50, maxHp: 50, vuln: 0, weak: 0, intangible: 0, artifact: 0 }]
      }
    };
    const slam = cloneCard('tdes_u_cbc', true);
    window.CSOpt.enchantments.enchantCard(slam, 'ench_vigor', 1);
    const ede = cloneCard('tdes_ede', true);
    window.CSOpt.enchantments.enchantCard(ede, 'ench_vigor', 1);
    const pyre = cloneCard('tdes_r_soul_pyre', true);
    window.CSOpt.enchantments.enchantCard(pyre, 'ench_vigor', 1);
    const expectedSlam = calcDmg(calcCardRawDmg(slam, G.combat.enemies[0]), G.combat.enemies[0], slam);
    const expectedEde = calcDmg(calcCardRawDmg(ede, G.combat.enemies[0]), { ...G.combat.enemies[0], weak: 2 }, ede);
    const expectedPyre = calcDmg(calcCardRawDmg(pyre, G.combat.enemies[0]), G.combat.enemies[0], pyre);
    return {
      slamExpected: expectedSlam,
      slamHtml: formatCardDescDynamic(slam, G.combat.enemies[0], true),
      edeExpected: expectedEde,
      edeHtml: formatCardDescDynamic(ede, G.combat.enemies[0], true),
      pyreExpected: expectedPyre,
      pyreHtml: formatCardDescDynamic(pyre, G.combat.enemies[0], true),
    };
  })()`, env);
  assert.ok(previewCheck.slamHtml.includes(String(previewCheck.slamExpected)), `Expected slam preview to include ${previewCheck.slamExpected}, got: ${previewCheck.slamHtml}`);
  assert.ok(previewCheck.edeHtml.includes(String(previewCheck.edeExpected)), `Expected ede preview to include ${previewCheck.edeExpected}, got: ${previewCheck.edeHtml}`);
  assert.ok(previewCheck.pyreHtml.includes(String(previewCheck.pyreExpected)), `Expected pyre preview to include ${previewCheck.pyreExpected}, got: ${previewCheck.pyreHtml}`);

  // 8) Mirror duplicate events preserve card enchantments & ritualBonus
  const mirrorCopyRes = vm.runInContext(`(() => {
    const dagger = cloneCard('evc_ritual_dagger');
    dagger.ritualBonus = 9;
    dagger.damage += 9;
    window.CSOpt.enchantments.enchantCard(dagger, 'ench_boomerang', 1);
    const copy = cloneCard(dagger);
    return { ench: copy.enchantment, id: copy.id };
  })()`, env);
  assert.deepEqual({ ...mirrorCopyRes.ench }, { id: 'ench_boomerang', level: 1 });

  // 9) Archive Dread Dominions have dedicated balanced IDs and effects (no +10/+6 opening block snowball)
  const arDread = vm.runInContext(`(() => {
    const check = bossId => {
      G = { hero: GAME_DATA.heroes.RSA, relics: ['rel_postmark'], hp: 78, maxHp: 78, gold: 99,
        deck: GAME_DATA.heroes.RSA.starterDeck.map(id => cloneCard(id)), potions: [null, null, null],
        act: 1, floor: 1, map: { totalFloors: 16 }, act1Variant: 'archive',
        ascension: 5, dreadMode: true, endingMode: true, normalFightCount: 0, usedEvents: [],
        act1BossId: 'en_ar_mirror', act1Boss2Id: bossId };
      return getActiveDreadDominion();
    };
    return {
      mirror: check('en_ar_mirror'),
      dial: check('en_ar_dial'),
      author: check('en_ar_author')
    };
  })()`, env);
  assert.equal(arDread.mirror.id, 'dread_ar_mirror');
  assert.equal(arDread.dial.id, 'dread_ar_dial');
  assert.equal(arDread.author.id, 'dread_ar_author');
  assert.ok(arDread.mirror.desc.includes('4 點格擋'));
  assert.ok(!arDread.dial.desc.includes('格擋'));

  // 10) RSA cards have all caps removed (rsa_flood, rsa_knot, rsa_red, rsa_castle)
  vm.runInContext(`
    G = {
      hero: GAME_DATA.heroes.RSA, relics: [], hp: 78, maxHp: 78, gold: 99,
      deck: [], potions: [null, null, null],
      combat: {
        combatSeed: 88, turnNum: 1, energy: 10, maxEnergy: 3, block: 0,
        bonusStr: 0, nextAtkBonus: 0, weak: 0, vuln: 0, frail: 0, dexterity: 0,
        powerTdesEternal: 0, powerBlockDamage: 0,
        atkCounter: 0, turnAtkCount: 0, turnSkillCount: 0, playedThisTurn: 0,
        firstAtkDone: false, firstSkillDone: false, drawLocked: false, pendingCardDraw: 0,
        combatRng: createSeededRng(11), shuffleRng: createSeededRng(12),
        rsaExecCount: 0, rsaCipherThisTurn: false, rsaShardCount: 0, rsaNextCipherBonus: 0,
        rsaAuroraDiscount: 0, rsaOathEndCipher: 0, rsaRetain: 0, rsaInstantDraw: 0,
        rsaPowers: { ink: 0, bell: 0, red: 0, horizon: 0, castle: 0, aurora: 0, moonShard: 0, moonCipher: 0 },
        hand: [cloneCard('rsa_flood'), cloneCard('rsa_knot'), cloneCard('rsa_knot', true), cloneCard('rsa_red'), cloneCard('rsa_red', true), cloneCard('rsa_castle')],
        drawPile: [cloneCard('rsa_key'), cloneCard('rsa_guard'), cloneCard('rsa_key'), cloneCard('rsa_guard'), cloneCard('rsa_key')],
        discardPile: [], exhaustPile: [],
        enemies: [
          { uid: 'u1', id: 'en_sniff', name: 'A', hp: 200, maxHp: 200, block: 0, cipher: 80, vuln: 0, weak: 0, poison: 0, str: 0, artifact: 0, intangible: 0, escaped: false },
          { uid: 'u2', id: 'en_sniff', name: 'B', hp: 200, maxHp: 200, block: 0, cipher: 0, vuln: 0, weak: 0, poison: 0, str: 0, artifact: 0, intangible: 0, escaped: false }
        ]
      }
    };
    isBusy = false;
    currentScreenId = 'scr-combat';
  `, env);
  const rsaPreviewUncapped = vm.runInContext(`({
    floodHtml: formatCardDescDynamic(G.combat.hand[0], G.combat.enemies[0], true),
    knotHtml: formatCardDescDynamic(G.combat.hand[1], G.combat.enemies[0], true),
    knotUpHtml: formatCardDescDynamic(G.combat.hand[2], G.combat.enemies[0], true),
    floodDesc: G.combat.hand[0].desc,
    knotDesc: G.combat.hand[1].desc,
    castleDesc: G.combat.hand[5].desc
  })`, env);
  assert.ok(rsaPreviewUncapped.floodHtml.includes('11 次'), `rsa_flood preview at 80 cipher must show 11 hits, got: ${rsaPreviewUncapped.floodHtml}`);
  assert.ok(rsaPreviewUncapped.knotHtml.includes('40'), `rsa_knot preview at 80 cipher (50%) must show 40 block, got: ${rsaPreviewUncapped.knotHtml}`);
  assert.ok(rsaPreviewUncapped.knotUpHtml.includes('63'), `rsa_knot+ preview at 80+4 cipher (75%) must show 63 block, got: ${rsaPreviewUncapped.knotUpHtml}`);
  assert.ok(!rsaPreviewUncapped.floodDesc.includes('上限'), 'rsa_flood desc must not mention cap');
  assert.ok(!rsaPreviewUncapped.knotDesc.includes('上限'), 'rsa_knot desc must not mention cap');
  assert.ok(!rsaPreviewUncapped.castleDesc.includes('上限'), 'rsa_castle desc must not mention cap');

  await vm.runInContext(`playCard(0, 0)`, env); // rsa_flood: 3 + 8 = 11 hits * 4 = 44 dmg -> hp 200 -> 156
  await vm.runInContext(`playCard(0, 0)`, env); // rsa_knot: 50% of 80 = +40 block (no 25 cap)
  await vm.runInContext(`playCard(0, 0)`, env); // rsa_knot+: +4 cipher -> 84, 75% of 84 = +63 block (no 35 cap), block 103
  await vm.runInContext(`playCard(0, -1)`, env); // rsa_red: +50%
  await vm.runInContext(`playCard(0, -1)`, env); // rsa_red+: +75% -> total 125% (no 100% cap)
  await vm.runInContext(`playCard(0, -1)`, env); // rsa_castle: rsaRetain = Infinity
  const rsaUncappedExec = vm.runInContext(`(() => {
    const res = {
      hpAfterFlood: G.combat.enemies[0].hp,
      blkAfterKnots: G.combat.block,
      cipherAfterKnotUp: G.combat.enemies[0].cipher,
      redTotal: G.combat.rsaPowers.red,
      retainVal: G.combat.rsaRetain
    };
    // Trigger execution on enemy 0 (hp 50, cipher 84 -> lethal), check 125% spread = ceil(84*1.25)=105
    G.combat.enemies[0].hp = 50;
    executeCipherEnemy(G.combat, G.combat.enemies[0]);
    res.survivorCipher = G.combat.enemies[1].cipher;
    return res;
  })()`, env);
  assert.equal(rsaUncappedExec.hpAfterFlood, 156, 'rsa_flood must hit 11 times (44 dmg) without +5 cap');
  assert.equal(rsaUncappedExec.blkAfterKnots, 103, 'rsa_knot (40) + rsa_knot+ (63) must grant 103 block without cap');
  assert.equal(rsaUncappedExec.cipherAfterKnotUp, 84, 'rsa_knot+ must apply +4 cipher');
  assert.equal(rsaUncappedExec.redTotal, 125, 'rsa_red stacks past 100%');
  assert.equal(rsaUncappedExec.retainVal, Infinity, 'rsa_castle must set unlimited block retain');
  assert.equal(rsaUncappedExec.survivorCipher, 105, 'rsa_red 125% must transfer ceil(84*1.25)=105 cipher to survivor');

  // 11) Independent Cipher / Crackable system: Option A (-25% enemy attack dmg when cipher >= hp, stacks with Weak) + starter tuning
  const cipherLockRes = vm.runInContext(`(() => {
    const key = cloneCard('rsa_key');
    const keyUp = cloneCard('rsa_key', true);
    const enemy = { uid: 'cl1', id: 'en_sniff', hp: 20, maxHp: 20, str: 0, weak: 0, cipher: 19, artifact: 2, escaped: false, intent: { cat: 'attack', baseDamage: 16, hits: 1 } };
    const combat = { vuln: 0, intangible: 0, cheaterMode: false, enemies: [enemy] };
    G = { hero: GAME_DATA.heroes.RSA, relics: ['rel_postmark'], hp: 78, maxHp: 78, deck: [], potions: [null, null, null], combat };
    const beforeLock = getEnemyAttackHits(enemy, combat)[0];
    enemy.cipher = 20; // reaches Crackable (cipher >= hp)
    const afterLock = getEnemyAttackHits(enemy, combat)[0];
    enemy.weak = 1; // stacks multiplicatively with Weak (independent of Weak)
    const afterLockAndWeak = getEnemyAttackHits(enemy, combat)[0];
    return { keyCipher: key.cipher, keyUpCipher: keyUp.cipher, beforeLock, afterLock, afterLockAndWeak };
  })()`, env);
  assert.equal(cipherLockRes.keyCipher, 4, 'rsa_key must apply 4 cipher');
  assert.equal(cipherLockRes.keyUpCipher, 6, 'rsa_key+ must apply 6 cipher');
  assert.equal(cipherLockRes.beforeLock, 16, 'non-crackable enemy deals full 16 damage');
  assert.equal(cipherLockRes.afterLock, 12, 'crackable enemy (cipher >= hp) deals -25% damage (16 -> 12)');
  assert.equal(cipherLockRes.afterLockAndWeak, 9, 'crackable -25% stacks independently with Weak (16 * 0.75 * 0.75 = 9)');

  console.log('[PASS] test_high_priority_fixes.cjs');
}

run().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
