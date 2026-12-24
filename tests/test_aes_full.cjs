const fs = require('fs');
const vm = require('vm');
const assert = require('assert');

const html = fs.readFileSync(require('path').resolve(__dirname, '..', 'crypto_spire.html'), 'utf8');
const js = html.match(/<script>([\s\S]*?)<\/script>/)[1];

// 1. JS Syntax check
new vm.Script(js);
console.log('[PASS] JS syntax valid');

// 2. Load GAME_DATA + SVG art + upgradeCardObj + SEALED_HERO
const gameDataIdx = js.indexOf('const GAME_DATA = {');
const engineIdx = js.indexOf('// ==================== 全域狀態與 SL 存檔鍵');
const sealLine = js.match(/const SEALED_HERO = ([^;]+);/);
assert(sealLine && sealLine[1].trim() === 'null', 'AES must be unsealed (SEALED_HERO = null)');
console.log('[PASS] AES is unsealed (SEALED_HERO = null)');

const upgStart = js.indexOf('function upgradeCardObj(c)');
const upgEnd = js.indexOf('function showScreen(id)');
const { GAME_DATA, getCardArtSVG, getEventCGSVG, upgradeCardObj } = vm.runInNewContext(
  js.slice(gameDataIdx, engineIdx) + '\n' + js.slice(upgStart, upgEnd) + '\n;({ GAME_DATA, getCardArtSVG, getEventCGSVG, upgradeCardObj })',
  { location: { protocol: 'http:' }, navigator: { userAgent: '' }, window: {} }
);

// 3. Verify AES Hero, Relic, 50 Cards, 50 Unique Custom SVGs, 50 Upgrades
const h = GAME_DATA.heroes.AES;
assert.strictEqual(h.maxHp, 76);
assert.strictEqual(h.mapFloors, 16);
assert.strictEqual(h.starterDeck.length, 10);
assert(GAME_DATA.relics.rel_fips.desc.includes('3 點格擋'), 'rel_fips desc synced');

const aesCards = Object.values(GAME_DATA.cards).filter(c => c.hero === 'AES');
const aesSoloCards = aesCards.filter(c => !c.mpOnly);
const aesMpCards = aesCards.filter(c => c.mpOnly);
assert.strictEqual(aesSoloCards.length, 50);
assert.strictEqual(aesMpCards.length, 3);
assert.strictEqual(aesCards.length, 53);
const seenArts = new Set();
for (const c of aesCards) {
  const svg = getCardArtSVG(c.art);
  assert(svg && svg.includes(`bg_${c.art}`), `Missing custom art for ${c.id}`);
  const norm = svg.replace(/\s+/g, ' ').trim();
  assert(!seenArts.has(norm), `Duplicate card art for ${c.id}`);
  seenArts.add(norm);
  const up = Object.assign({}, c, { upgraded: false });
  upgradeCardObj(up);
  const changed = up.cost !== c.cost || up.damage !== c.damage || up.block !== c.block ||
    up.draw !== c.draw || up.energyGain !== c.energyGain || up.vuln !== c.vuln ||
    up.weak !== c.weak || up.poison !== c.poison || up.innate !== c.innate ||
    up.exhaust !== c.exhaust || up.desc !== c.desc;
  assert(changed, `Upgrade had no effect for ${c.id}`);
}
// Verify Rainbow+ removes exhaust
const rbUp = Object.assign({}, GAME_DATA.cards.aes_r_starfall, { upgraded: false });
upgradeCardObj(rbUp);
assert.strictEqual(rbUp.exhaust, false, 'Rainbow+ should remove exhaust');
console.log('[PASS] All 50 solo + 3 MP AES cards, 53 unique custom SVG arts, and 53 upgrades verified!');

// 4. Real-engine AES unit tests on actual extracted combat engine functions!
const fnStart = js.indexOf('function absorbCombatHpDamage(C, damage)');
const fnEnd = js.indexOf('function onPlayerCardPlayedEnemies(C, card)');
assert(fnStart > 0 && fnEnd > fnStart, 'Could not locate AES engine functions');
const aesEngineCode = js.slice(fnStart, fnEnd) + '\n;({ absorbCombatHpDamage, getAesNodeVals, findAesNodeTarget, detonateAllEnemyPoison, triggerAesNodePassive, evokeAesNode, channelAesNode, evokeLeftmostAes, triggerAesEndOfTurnNodes })';

const noop = () => {};
const ctx = {
  G: {
    hp: 70, maxHp: 76,
    relics: ['rel_fips'],
    combat: {
      energy: 3, block: 0,
      aesSlots: ['sub'], aesMaxSlots: 4, aesFocus: 0, aesBuffer: 0, aesFullFocus: 0,
      aesFirstEvokeDone: false, aesEvokedThisTurn: false,
      powerBlockDamage: 0,
      combatRng: () => 0.1,
      enemies: [
        { uid: 'e1', hp: 50, maxHp: 50, block: 0, poison: 0, artifact: 0 },
        { uid: 'e2', hp: 20, maxHp: 50, block: 0, poison: 0, artifact: 0 }
      ]
    }
  },
  actionToken: 1,
  document: { getElementById: () => null },
  popUnitText: noop,
  pulseAura: noop,
  pulseAesSlot: noop,
  pulseEnergyOrb: noop,
  getAesSlotCenter: () => null,
  playAesNodeVfx: noop,
  spawnPoisonSplashVfx: noop,
  renderCombat: noop,
  animSleep: async () => {},
  allEnemiesDefeated: es => es.every(e => e.hp <= 0),
  gainPlayerBlock: (C, amt) => { C.block += amt; },
  hitEnemy: (e, dmg) => { e.hp = Math.max(0, e.hp - dmg); },
  applyEnemyDebuff: (e, k, amt) => { e[k] = (e[k] || 0) + amt; },
  chooseCombatCard: async () => null
};
const eng = vm.runInNewContext(aesEngineCode, ctx);

(async () => {
  const C = ctx.G.combat;

  // Test A: Sub passive targets lowest-HP enemy (e2: 20 -> 17), Mix passive targets highest-HP enemy (e1: 0 -> 2 poison)
  await eng.channelAesNode('shift', 1);
  await eng.channelAesNode('mix', 1);
  await eng.channelAesNode('key', 1);
  assert.deepStrictEqual(C.aesSlots, ['sub', 'shift', 'mix', 'key']);

  // End-of-turn passives: Sub hits e2 (20->17), Shift gives +2 blk, Mix gives e1 +2 poison, Key skipped at end-of-turn
  await eng.triggerAesEndOfTurnNodes(1);
  assert.strictEqual(C.enemies[1].hp, 17, 'Sub passive should hit lowest-HP enemy e2 for 3');
  assert.strictEqual(C.block, 2, 'Shift passive should add 2 block');
  assert.strictEqual(C.enemies[0].poison, 2, 'Mix passive should poison highest-HP enemy e1 for 2');
  assert.strictEqual(C.energy, 3, 'Key should NOT trigger at end-of-turn');
  console.log('[PASS] Engine Test A: End-of-turn Sub/Shift/Mix passives & smart targeting');

  // Test B: Overflow channel evokes leftmost ('sub') -> +1 energy & +3 blk from rel_fips, hits e2 for 9 (17->8)
  await eng.channelAesNode('sub', 1);
  assert.deepStrictEqual(C.aesSlots, ['shift', 'mix', 'key', 'sub']);
  assert.strictEqual(C.aesFirstEvokeDone, true);
  assert.strictEqual(C.energy, 4, 'rel_fips first evoke +1 energy');
  assert.strictEqual(C.block, 5, 'rel_fips first evoke +3 block (2+3=5)');
  assert.strictEqual(C.enemies[1].hp, 8, 'Sub evoke hits e2 for 9 (17->8)');
  console.log('[PASS] Engine Test B: FIFO overflow evoke + rel_fips first-evoke bonus');

  // Test C: Focus (+2) scales Shift evoke (6+2=8) & Mix evoke (4+2=6 poison all + detonate all without decrement!)
  C.aesFocus = 2;
  await eng.evokeLeftmostAes(1, false, 1); // evokes 'shift' (+8 blk -> 13)
  assert.strictEqual(C.block, 13, 'Shift evoke with +2 Focus should add 8 block');
  await eng.evokeLeftmostAes(1, true, 1);  // recursion on 'mix': +6 poison all (e1: 2+6=8, e2: 0+6=6) + detonate (e1: 50-8=42, e2: 8-6=2), keeps 'mix' at right!
  assert.strictEqual(C.enemies[0].poison, 8, 'Mix evoke poison persists after detonation');
  assert.strictEqual(C.enemies[0].hp, 42, 'Mix evoke detonated 8 piercing dmg on e1');
  assert.strictEqual(C.enemies[1].hp, 2, 'Mix evoke detonated 6 piercing dmg on e2');
  assert.strictEqual(C.aesSlots[C.aesSlots.length - 1], 'mix', 'Recursion re-channeled Mix at right');
  console.log('[PASS] Engine Test C: Focus scaling, Recursion, and Mix poison detonation');

  // Test D: Key evoke (+2 energy, unaffected by Focus) & Full-Slot Focus scaling
  await eng.evokeLeftmostAes(1, false, 1); // evokes 'key' (+2 energy -> 6)
  assert.strictEqual(C.energy, 6, 'Key evoke adds +2 energy');
  C.aesFullFocus = 1;
  await eng.channelAesNode('shift', 1);
  await eng.channelAesNode('shift', 1); // now 4/4 full
  await eng.triggerAesEndOfTurnNodes(1);
  assert.strictEqual(C.aesFocus, 3, 'Full-slot aesFullFocus increased Focus from 2 to 3 before passives');
  console.log('[PASS] Engine Test D: Key evoke & Full-Slot Focus end-of-turn scaling');

  // Test E: Buffer absorbs unblocked HP damage completely (before pet/HP)
  C.aesBuffer = 2;
  assert.strictEqual(eng.absorbCombatHpDamage(C, 45), 0, 'Buffer #1 blocks 45 dmg');
  assert.strictEqual(C.aesBuffer, 1);
  assert.strictEqual(eng.absorbCombatHpDamage(C, 67), 0, 'Buffer #2 blocks 67 dmg');
  assert.strictEqual(C.aesBuffer, 0);
  assert.strictEqual(eng.absorbCombatHpDamage(C, 12), 12, 'No buffer left -> passes through');
  console.log('[PASS] Engine Test E: Buffer absorbs lethal HP hits cleanly');
})().catch(e => { console.error(e); process.exit(1); });
