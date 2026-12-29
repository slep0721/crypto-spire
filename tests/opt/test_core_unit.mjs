import assert from 'node:assert/strict';
import { formatCardDescClean, computeCardDamagePreview } from '../../src/core/cards/damagePreview.js';
import { MultiStreamRng, createMultiStreamRng, normalizeSeed } from '../../src/core/rng/MultiStreamRng.js';
import { ENCHANTMENT_CATALOG, getEnchantmentDefinition, getTextbookEnchantmentId } from '../../src/core/enchantments/enchantmentCatalog.js';
import { createEnchantmentSystem } from '../../src/core/enchantments/EnchantmentSystem.js';
import { createActionQueue } from '../../src/core/engine/ActionQueue.js';
import { createHookBus } from '../../src/core/hooks/HookBus.js';
import { createHeadlessCombat } from '../../src/core/engine/HeadlessCombatCore.js';
import { BOSS_MAP_ICON_IDS, hasBossMapEmblem, renderBossMapEmblem } from '../../src/ui/map/bossMapIcons.js';
import { OPT_NEW_RELICS, OPT_NEW_EVENTS, OPT_WITHER_CURSE } from '../../src/core/content/optContentPack.js';

let passed = 0;
async function test(name, fn) {
  await fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

// 1. Bug Fix #1: AoE damage preview NEVER shows min～max range when enemies differ in Vulnerable
await test('Bug Fix #1: AoE card never shows 6～9 range when 1 enemy is Vulnerable', () => {
  const combat = {
    block: 10, bonusStr: 0, weak: 0, frail: 0, dexterity: 0, energy: 3, exhaustPile: [],
    enemies: [
      { uid: 'e1', hp: 30, vuln: 2, weak: 0, intangible: 0 },
      { uid: 'e2', hp: 30, vuln: 0, weak: 0, intangible: 0 },
    ],
  };
  const sweep = {
    id: 'des_c_sweep', name: '橫掃', type: 'attack', aoe: true, damage: 6, hits: 1, vuln: 1,
    desc: '對所有敵人造成 6 點傷害並給予 1 層易傷。',
  };
  const calcRawDmg = (card) => card.damage;
  const calcDmg = (raw, target) => Math.floor((raw + combat.bonusStr) * (combat.weak > 0 ? 0.75 : 1) * (target?.vuln > 0 ? 1.5 : 1));
  const html = formatCardDescClean(sweep, combat.enemies[0], true, {
    getRun: () => ({ combat }), calcCardRawDmg: calcRawDmg, calcDmg, calcCardBlk: (c) => c.block || 0,
  });
  assert.equal(html.includes('～'), false);
  assert.equal(html, '對所有敵人造成 6 點傷害並給予 1 層易傷。');
});

// 2. Bug Fix #2: 10 distinct Boss map emblems
await test('Bug Fix #2: 10 distinct Boss map emblems exist and differ per bossId', () => {
  assert.equal(BOSS_MAP_ICON_IDS.length, 10);
  const seen = new Set();
  for (const id of BOSS_MAP_ICON_IDS) {
    assert.equal(hasBossMapEmblem(id), true);
    const svg = renderBossMapEmblem(id, { size: 68 });
    assert.ok(svg && svg.includes(`data-boss-emblem="${id}"`));
    seen.add(svg);
  }
  assert.equal(seen.size, 10);
});

// 3. Phase 3 MultiStreamRng isolation & exact serialize/restore
await test('Phase 3: MultiStreamRng isolation and exact serialize/restore', () => {
  const seed = normalizeSeed('crypto-spire-phase3');
  const rngA = createMultiStreamRng(seed);
  const rngB = createMultiStreamRng(seed);
  for (let i = 0; i < 1000; i++) rngA.stream('shuffleRng').next();
  for (const name of ['mapRng', 'shopRng', 'relicRng', 'enchantRng', 'aiRng']) {
    const seqA = Array.from({ length: 10 }, () => rngA.stream(name).next());
    const seqB = Array.from({ length: 10 }, () => rngB.stream(name).next());
    assert.deepEqual(seqA, seqB);
  }
  const restored = MultiStreamRng.restore(rngA.serialize());
  for (const name of ['mapRng', 'shuffleRng', 'enchantRng']) {
    assert.equal(restored.stream(name).next(), rngA.stream(name).next());
  }
});

// 4. New Curated Enchantment Catalog + Content Definitions
await test('Content Pack: 8 curated enchantments, 5 relics, 4 events (floor gates), Wither status card', () => {
  assert.equal(ENCHANTMENT_CATALOG.length, 8);
  assert.equal(Object.keys(OPT_NEW_RELICS).length, 5);
  assert.equal(OPT_NEW_EVENTS.length, 4);
  assert.equal(OPT_WITHER_CURSE.id, 'cur_wither');
  assert.equal(OPT_WITHER_CURSE.hero, 'STATUS');
  assert.equal(OPT_WITHER_CURSE.type, 'status');
  assert.equal(OPT_WITHER_CURSE.rarity, 'status');
  assert.equal(OPT_WITHER_CURSE.cost, 0);
  assert.equal(OPT_WITHER_CURSE.eternal, true);
  assert.equal(OPT_WITHER_CURSE.unplayable, true);

  const byId = Object.fromEntries(OPT_NEW_EVENTS.map((e) => [e.id, e]));
  assert.equal(byId.ev_spire_textbook.minFloor, 2);
  assert.equal(byId.ev_hidden_forest.minFloor, 2);
  assert.equal(byId.ev_yesterday_self.minFloor, 8);
  assert.equal(OPT_NEW_RELICS.rel_lighter.rarity, 'rare');
  assert.equal(OPT_NEW_RELICS.rel_cannon.rarity, 'uncommon');
  assert.equal(OPT_NEW_RELICS.rel_royal_seal.rarity, 'shop');
  assert.equal(OPT_NEW_RELICS.rel_boomerang.rarity, 'shop');
  assert.equal(OPT_NEW_RELICS.rel_damper.rarity, 'event');

  assert.equal(getTextbookEnchantmentId({ type: 'attack' }), 'ench_textbook_atk');
  assert.equal(getTextbookEnchantmentId({ type: 'skill' }), 'ench_textbook_skill');
  assert.equal(getTextbookEnchantmentId({ type: 'power' }), 'ench_textbook_power');
  assert.equal(getTextbookEnchantmentId({ type: 'curse' }), null);

  // Enchantments never mutate card.id and preserve innate+retain on SL restore
  const sys = createEnchantmentSystem();
  const card = { uid: 'u1', id: 'des_defend', name: '防禦', type: 'skill', cost: 1, block: 5, desc: '獲得 5 點格擋。' };
  const res = sys.enchantCard(card, 'ench_royal_seal');
  assert.equal(res.ok, true);
  assert.equal(card.id, 'des_defend');
  assert.equal(card.innate, true);
  assert.equal(card.retain, true);

  const saved = JSON.parse(JSON.stringify(card));
  const restored = { uid: 'u1', id: 'des_defend', name: '防禦', type: 'skill', cost: 1, block: 5, desc: '獲得 5 點格擋。' };
  sys.restoreCardEnchantment(restored, saved);
  assert.deepEqual(restored.enchantment, { id: 'ench_royal_seal', level: 1 });
  assert.equal(restored.innate, true);
  assert.equal(restored.retain, true);
});

// 5. Headless Combat Verification of Vigor (+8 first play), Boomerang (+5 per play), Textbook Power (draw 2), Swift (draw 1 first play), Sow (+1 energy first play)
await test('HeadlessCombatCore: Vigor, Boomerang, Textbook, Swift & Sow enchantments work accurately', async () => {
  const enchantSystem = createEnchantmentSystem();
  const vigorAtk = { uid: 'v1', id: 'des_strike', name: '打擊', type: 'attack', cost: 1, damage: 6, hits: 1, desc: '造成 6 點傷害。' };
  const boomAtk = { uid: 'b1', id: 'des_strike', name: '打擊', type: 'attack', cost: 0, damage: 6, hits: 1, desc: '造成 6 點傷害。' };
  const sowSkill = { uid: 's1', id: 'des_defend', name: '防禦', type: 'skill', cost: 1, block: 5, desc: '獲得 5 點格擋。' };
  const swiftSkill = { uid: 'w1', id: 'des_defend', name: '防禦', type: 'skill', cost: 0, block: 5, desc: '獲得 5 點格擋。' };
  const pwrCard = { uid: 'p1', id: 'des_power', name: '測試能力', type: 'power', cost: 0, desc: '能力。' };
  const filler1 = { uid: 'f1', id: 'des_defend', name: '防禦', type: 'skill', cost: 1, block: 5, desc: '獲得 5 點格擋。' };
  const filler2 = { uid: 'f2', id: 'des_defend', name: '防禦', type: 'skill', cost: 1, block: 5, desc: '獲得 5 點格擋。' };
  const filler3 = { uid: 'f3', id: 'des_defend', name: '防禦', type: 'skill', cost: 1, block: 5, desc: '獲得 5 點格擋。' };

  enchantSystem.enchantCard(vigorAtk, 'ench_vigor');
  enchantSystem.enchantCard(boomAtk, 'ench_boomerang');
  enchantSystem.enchantCard(sowSkill, 'ench_sow');
  enchantSystem.enchantCard(swiftSkill, 'ench_swift');
  enchantSystem.enchantCard(pwrCard, 'ench_textbook_power');
  enchantSystem.enchantCard(filler1, 'ench_textbook_skill');

  // Force innate on the 5 test cards so all 5 start in opening hand cleanly
  [vigorAtk, boomAtk, sowSkill, swiftSkill, pwrCard].forEach((c) => { c.innate = true; });

  const sim = createHeadlessCombat({
    seed: 999, heroId: 'DES', hp: 80, maxHp: 80, energy: 3,
    deck: [vigorAtk, boomAtk, sowSkill, swiftSkill, pwrCard, filler1, filler2, filler3],
    enemies: [{ uid: 'e1', name: '木樁', hp: 100, maxHp: 100, block: 0, intent: { cat: 'block', block: 0 } }],
    enchantSystem,
  });
  await sim.startCombat();

  // 1. Vigor first play: 6 + 8 = 14 damage (100 -> 86)
  let st = sim.getState();
  await sim.playCard(st.hand.findIndex((c) => c.uid === 'v1'), 0);
  st = sim.getState();
  assert.equal(st.enemies[0].hp, 86, `Vigor 1st play expected 14 dmg (86 HP), got ${st.enemies[0].hp}`);

  // 2. Boomerang first play: 6 damage (86 -> 80), grows +5 for next play
  await sim.playCard(st.hand.findIndex((c) => c.uid === 'b1'), 0);
  st = sim.getState();
  assert.equal(st.enemies[0].hp, 80, `Boomerang 1st play expected 6 dmg (80 HP), got ${st.enemies[0].hp}`);

  // 3. Sow first play: costs 1, refunds +1 energy -> net 0 energy!
  const energyBeforeSow = st.energy;
  await sim.playCard(st.hand.findIndex((c) => c.uid === 's1'), 0);
  st = sim.getState();
  assert.equal(st.energy, energyBeforeSow, 'Sow 1st play should refund +1 energy');

  // 4. Swift first play: draws 1 card!
  const handBeforeSwift = st.hand.length;
  await sim.playCard(st.hand.findIndex((c) => c.uid === 'w1'), 0);
  st = sim.getState();
  assert.equal(st.hand.length, handBeforeSwift, 'Swift plays 1 and draws 1 -> same hand size');

  // 5. Textbook Power: draws 2 cards!
  const handBeforePwr = st.hand.length;
  await sim.playCard(st.hand.findIndex((c) => c.uid === 'p1'), 0);
  st = sim.getState();
  assert.equal(st.hand.length, handBeforePwr + 1, 'Textbook Power plays 1 and draws 2 -> +1 hand size');

  // Next turn: test Boomerang 2nd play deals 6 + 5 = 11 AND Vigor 2nd play deals only 6 (not +8)!
  await sim.endTurn();
  st = sim.getState();
  const b2 = st.hand.findIndex((c) => c.uid === 'b1');
  if (b2 >= 0) {
    const hpBefore = st.enemies[0].hp;
    await sim.playCard(b2, 0);
    assert.equal(hpBefore - sim.getState().enemies[0].hp, 11, 'Boomerang 2nd play must deal 6 + 5 = 11');
  }
  const v2 = sim.getState().hand.findIndex((c) => c.uid === 'v1');
  if (v2 >= 0) {
    const hpBefore = sim.getState().enemies[0].hp;
    await sim.playCard(v2, 0);
    assert.equal(hpBefore - sim.getState().enemies[0].hp, 6, 'Vigor 2nd play must deal base 6 only');
  }
});

console.log(`\nALL ${passed} CORE UNIT TESTS PASSED.`);
