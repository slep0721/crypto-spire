const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const html = fs.readFileSync(path.resolve(__dirname, '..', 'crypto_spire.html'), 'utf8');
const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]);
const mainJs = scripts.reduce((a, b) => (b.length > a.length ? b : a), '');

let nowMs = 0;
let nextTimerId = 1;
const timerQueue = [];
const spawnedFx = [];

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
  for (let i = 0; i < 10; i++) await Promise.resolve();
}
async function advanceClock(ms) {
  const target = nowMs + ms;
  for (let step = 0; step < 600; step++) {
    await flushMicrotasks();
    let bestIdx = -1;
    for (let i = 0; i < timerQueue.length; i++) {
      const t = timerQueue[i];
      if (t.cleared) continue;
      if (t.at <= target && (bestIdx === -1 || t.at < timerQueue[bestIdx].at)) bestIdx = i;
    }
    if (bestIdx === -1) break;
    const next = timerQueue.splice(bestIdx, 1)[0];
    nowMs = Math.max(nowMs, next.at);
    next.fn();
  }
  nowMs = Math.max(nowMs, target);
  await flushMicrotasks();
}
async function runClockUntilIdle(maxMs = 30000) {
  await advanceClock(maxMs);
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
      if (child.id) elMap.set(child.id, child);
      if (this === bodyEl && (child.classList.contains('boss-attack-fx') || child.classList.contains('boss-field-fx') || child.classList.contains('enemy-action-fx') || child.classList.contains('enemy-skill-fx'))) {
        spawnedFx.push(child);
      }
      return child;
    },
    insertBefore(child) { return this.appendChild(child); },
    remove() { this._removed = true; }
  };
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
  getComputedStyle: () => ({ fontSize: '12px', lineHeight: '14px' }),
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
vm.runInContext(`
function setupRun(id = 'RSA', seed = 1) {
  Math.random = createSeededRng(seed);
  const hero = GAME_DATA.heroes[id];
  G = {
    hero, hp: hero.maxHp, maxHp: hero.maxHp, gold: 99, relics: [hero.relicId], potions: [null, null, null],
    act: 1, floor: 1, map: { totalFloors: 16 }, act1Variant: 'corridor', ascension: 0, dreadMode: false,
    normalFightCount: 0, usedEvents: [], deck: hero.starterDeck.map(cid => cloneCard(cid))
  };
  isBusy = false;
  currentScreenId = 'scr-combat';
  return G;
}
winCombat = () => { G.won = true; isBusy = false; };
triggerCombatDefeat = () => { G.lost = true; isBusy = false; };
showScreen = (id) => { currentScreenId = id; };
updateTopBar = () => {};
showTurnBanner = () => {};
playSfx = () => {};
scheduleBgmSync = () => {};
saveFloorSnapshot = () => {};
getOrCreateBgmAudio = () => null;
syncBgmForScreen = () => {};
showFsToast = () => {};
ensureExhaustFxCanvas = () => null;
getExhaustFxSprites = () => null;
spawnExhaustEmberVFX = () => {};
startWangBossAuraLoop = () => {};
renderHand = () => {};
`, ctx);

(async () => {
  // 1. RSA Card Audit & 金絲籠
  const rsaAudit = vm.runInContext(`(() => {
    const cage = cloneCard('rsa_cage');
    const cageUp = cloneCard('rsa_cage', true);
    const salute = cloneCard('rsa_salute');
    const decree = cloneCard('rsa_decree');
    const tower = cloneCard('rsa_tower');
    const castle = cloneCard('rsa_castle');
    const castleUp = cloneCard('rsa_castle', true);
    const horizonUp = cloneCard('rsa_horizon', true);
    const moonUp = cloneCard('rsa_moon', true);
    return {
      cageDesc: cage.desc,
      cageUpDesc: cageUp.desc,
      cageNeedsTarget: cardNeedsSingleTarget(cage),
      saluteDesc: salute.desc,
      decreeDesc: decree.desc,
      towerDesc: tower.desc,
      castleRetain: !!castle.retain,
      castleDesc: castle.desc,
      castleUpCost: castleUp.cost,
      castleUpPowerVal: castleUp.powerVal,
      castleFormatted: formatCardDescDynamic(castle, null, false),
      horizonUpFormatted: formatCardDescDynamic(horizonUp, null, false),
      moonUpFormatted: formatCardDescDynamic(moonUp, null, false)
    };
  })()`, ctx);

  assert.ok(rsaAudit.cageDesc.includes('對全體施加 6 密文'), 'rsa_cage must specify AOE 6 cipher: ' + rsaAudit.cageDesc);
  assert.ok(rsaAudit.cageUpDesc.includes('對全體施加 9 密文'), 'rsa_cage+ must specify AOE 9 cipher: ' + rsaAudit.cageUpDesc);
  assert.strictEqual(rsaAudit.cageNeedsTarget, false, 'rsa_cage is AOE so must not require single enemy target');
  assert.ok(rsaAudit.saluteDesc.includes('全體給予 2 層虛弱') && rsaAudit.saluteDesc.includes('對全體施加 12 密文'), 'rsa_salute must say all enemies: ' + rsaAudit.saluteDesc);
  assert.ok(rsaAudit.decreeDesc.includes('給予 2 層虛弱與 2 層易傷'), 'rsa_decree must specify enemy debuffs: ' + rsaAudit.decreeDesc);
  assert.ok(rsaAudit.towerDesc.includes('獲得 1 層人工製品'), 'rsa_tower must say gain artifact: ' + rsaAudit.towerDesc);
  assert.strictEqual(rsaAudit.castleRetain, false, 'rsa_castle must not have hand-retain property');
  assert.ok(rsaAudit.castleDesc.includes('保留所有格擋'), 'rsa_castle must retain all block without cap: ' + rsaAudit.castleDesc);
  assert.strictEqual(rsaAudit.castleUpCost, 1, 'rsa_castle+ must reduce cost to 1');
  assert.strictEqual(rsaAudit.castleUpPowerVal, 6, 'rsa_castle+ must grant 6 block per shard');
  assert.ok(!rsaAudit.castleFormatted.includes('保留（留至下回合）'), 'rsa_castle must not display hand-retain keyword');
  assert.strictEqual((rsaAudit.horizonUpFormatted.match(/固有/g) || []).length, 1, 'rsa_horizon+ must not duplicate 固有');
  assert.strictEqual((rsaAudit.moonUpFormatted.match(/固有/g) || []).length, 1, 'rsa_moon+ must not duplicate 固有');

  // Test rsa_cache (模冪加倍) doubles cipher and bypasses Artifact
  const cacheStart = vm.runInContext(`(() => {
    setupRun('RSA', 1);
    const room = createEncounterRoomData('normal', 1, 'en_sniff');
    const sp = startCombatFromSnapshot(room);
    return { sp };
  })()`, ctx);
  await runClockUntilIdle();
  await cacheStart.sp;
  const cacheRes = vm.runInContext(`(() => {
    const C = G.combat;
    const t = C.enemies[0];
    t.artifact = 2;
    t.cipher = 9;
    C.hand = [cloneCard('rsa_cache')];
    C.energy = 3;
    const p = playCard(0, 0);
    return { p, getRes: () => ({ cipher: t.cipher, artifact: t.artifact }) };
  })()`, ctx);
  await runClockUntilIdle();
  await cacheRes.p;
  const cacheDone = cacheRes.getRes();
  assert.strictEqual(cacheDone.cipher, 18, 'rsa_cache must double target cipher');
  assert.strictEqual(cacheDone.artifact, 2, 'cipher must not consume enemy artifact');

  // 2. RSA enemy turn-end cipher execution visual feedback (damage/execution shown BEFORE enemy disappears)
  const rsaDeathInit = vm.runInContext(`(() => {
    setupRun('RSA', 2);
    const room = createEncounterRoomData('normal', 1, 'en_sniff');
    const sp = startCombatFromSnapshot(room);
    return { sp };
  })()`, ctx);
  await runClockUntilIdle();
  await rsaDeathInit.sp;
  const rsaDeathCheck = vm.runInContext(`(() => {
    const C = G.combat;
    const target = C.enemies[0];
    target.hp = 12;
    target.cipher = 12;
    const p = rsaResolveEnemyTurnExecutions(C, actionToken);
    return { p, target, getEl: () => document.getElementById('enemy-' + target.uid) };
  })()`, ctx);
  await advanceClock(100);
  assert.strictEqual(rsaDeathCheck.target.hp, 0, 'RSA cipher execution should reduce enemy HP to 0');
  assert.strictEqual(rsaDeathCheck.target._dyingVisual, true, 'Enemy should stay in _dyingVisual during execution popup');
  assert.strictEqual(rsaDeathCheck.target._cipherExecuting, true, 'Enemy should set _cipherExecuting during cipher execution');
  assert.strictEqual(rsaDeathCheck.getEl().classList.contains('enemy-dying'), true, 'Enemy DOM should have enemy-dying class while showing execution');
  assert.strictEqual(rsaDeathCheck.getEl().classList.contains('cipher-executing'), true, 'Enemy DOM should have cipher-executing class while showing execution');
  assert.ok(rsaDeathCheck.getEl().querySelector('.cipher-exec-vfx'), 'Enemy DOM should mount .cipher-exec-vfx glitch abyss overlay');
  assert.strictEqual(rsaDeathCheck.getEl().classList.contains('enemy-dead'), false, 'Enemy DOM must NOT be hidden immediately while showing execution');
  await runClockUntilIdle();
  await rsaDeathCheck.p;
  assert.strictEqual(rsaDeathCheck.target._dyingVisual, false, 'Enemy _dyingVisual should clear after delay');
  assert.strictEqual(rsaDeathCheck.target._cipherExecuting, false, 'Enemy _cipherExecuting should clear after delay');
  assert.strictEqual(rsaDeathCheck.getEl().classList.contains('enemy-dead'), true, 'Enemy DOM should hide after execution feedback completes');

  // 2b. Event potion rewards present on loot screen even when potion belt is full
  const evLootCheck = vm.runInContext(`(() => {
    setupRun('RSA', 7);
    G.potions = ['pot_fire', 'pot_block', 'pot_swift'];
    G.eventSeed = 77;
    G.hp = 50;
    runEventAction('post_potion');
    const postScreen = currentScreenId;
    const postItems = (G.lootState?.items || []).map(i => i.type);
    G.hp = 50;
    runEventAction('hc_apoth_brew');
    const apothItems = (G.lootState?.items || []).map(i => i.potionId);
    // Discard one potion from full belt and claim the first loot potion
    discardPotionSlot(0);
    claimLootItem(0);
    return { postScreen, postItems, apothItems, beltHasClaimed: G.potions.includes(apothItems[0]), remainingLoot: G.lootState.items.length };
  })()`, ctx);
  assert.strictEqual(evLootCheck.postScreen, 'scr-loot', 'post_potion should open loot screen');
  assert.deepStrictEqual(Array.from(evLootCheck.postItems), ['potion'], 'post_potion loot should offer 1 potion');
  assert.strictEqual(evLootCheck.apothItems.length, 2, 'hc_apoth_brew loot should offer 2 potions even on full belt');
  assert.strictEqual(evLootCheck.beltHasClaimed, true, 'Player should be able to discard and claim event loot potion');
  assert.strictEqual(evLootCheck.remainingLoot, 1, 'Claiming 1 of 2 event potions should leave 1 remaining');

  // 3. New STS2-inspired potions
  const newPotionIds = [
    'pot_dexterity', 'pot_poison', 'pot_regeneration', 'pot_plated_armor',
    'pot_thorns', 'pot_duplication', 'pot_heart_iron', 'pot_fruit', 'pot_ritual'
  ];
  const potInit = vm.runInContext(`(() => {
    const ids = ${JSON.stringify(newPotionIds)};
    const missing = ids.filter(id => !GAME_DATA.potions[id]);
    setupRun('DES', 3);
    G.hp = 50;
    const maxBefore = G.maxHp;
    G.potions = ['pot_fruit', null, null];
    currentScreenId = 'scr-map';
    const fp = executePotionEffect(0, -1);
    return { missing, maxBefore, fp };
  })()`, ctx);
  await runClockUntilIdle();
  await potInit.fp;
  const outOfCombatFruit = vm.runInContext(`({ maxHp: G.maxHp, hp: G.hp })`, ctx);
  assert.deepEqual(potInit.missing, [], 'All 9 new potions must exist in GAME_DATA.potions');
  assert.strictEqual(outOfCombatFruit.maxHp, potInit.maxBefore + 5, 'pot_fruit should increase maxHp by 5 out of combat');
  assert.strictEqual(outOfCombatFruit.hp, 55, 'pot_fruit should heal 5 HP out of combat');

  const potCombatStart = vm.runInContext(`(() => {
    const room = createEncounterRoomData('normal', 1, 'en_jam');
    const sp = startCombatFromSnapshot(room);
    return { sp };
  })()`, ctx);
  await runClockUntilIdle();
  await potCombatStart.sp;
  const potPlay = vm.runInContext(`(async () => {
    currentScreenId = 'scr-combat';
    const C = G.combat;
    G.hp = 50;
    await resolveCombatPotion(GAME_DATA.potions.pot_dexterity, -1, C, actionToken);
    await resolveCombatPotion(GAME_DATA.potions.pot_poison, 0, C, actionToken);
    await resolveCombatPotion(GAME_DATA.potions.pot_regeneration, -1, C, actionToken);
    await resolveCombatPotion(GAME_DATA.potions.pot_plated_armor, -1, C, actionToken);
    await resolveCombatPotion(GAME_DATA.potions.pot_thorns, -1, C, actionToken);
    await resolveCombatPotion(GAME_DATA.potions.pot_duplication, -1, C, actionToken);
    await resolveCombatPotion(GAME_DATA.potions.pot_heart_iron, -1, C, actionToken);
    await resolveCombatPotion(GAME_DATA.potions.pot_ritual, -1, C, actionToken);
    const afterDrink = {
      dex: C.dexterity, poison: C.enemies[0].poison, regen: C.playerRegen,
      plated: C.platedArmor, thorns: C.playerThorns, dup: C.dupCardCount,
      metal: C.metallicize, ritual: C.playerRitual
    };
    const enemyHpBefore = C.enemies[0].hp;
    C.hand = [cloneCard('des_strike')];
    C.energy = 3;
    C.desStance = 'R';
    await playCard(0, 0);
    return { afterDrink, dupLeft: C.dupCardCount, dealt: enemyHpBefore - C.enemies[0].hp };
  })()`, ctx);
  await runClockUntilIdle();
  const potRes = await potPlay;
  assert.deepEqual(potRes.afterDrink, {
    dex: 2, poison: 6, regen: 5, plated: 4, thorns: 3, dup: 1, metal: 6, ritual: 1
  }, 'All potion combat buffs must apply cleanly');
  assert.strictEqual(potRes.dupLeft, 0, 'Duplication potion stack should be consumed');
  assert.strictEqual(potRes.dealt, 14, 'Duplication potion should play des_strike twice (6 in R + 8 in L = 14)');

  // 4. Lee Left & Right Hands Spire Shield & Spear Cycle
  const leeCycle = vm.runInContext(`(() => {
    setupRun('DES', 4);
    G.act = 2; G.floor = 3; G.map = { totalFloors: 4 };
    const getSeq = (dread) => {
      G.dreadMode = dread;
      G.ascension = dread ? 5 : 0;
      const room = createEncounterRoomData('elite', 1);
      const [left, right] = room.enemies;
      const turns = [];
      for (let t = 0; t < 3; t++) {
        rollEnemyIntent(left);
        rollEnemyIntent(right);
        turns.push({
          left: { cat: left.intent.cat, skill: left.intent.skillName, allAllyBlock: left.intent.allAllyBlock, weak: left.intent.weak, frail: left.intent.frail, blk: left.intent.blk },
          right: { cat: right.intent.cat, skill: right.intent.skillName, hits: right.intent.hits, statusList: right.intent.statusList, statusDest: right.intent.statusDest, allAllyStr: right.intent.allAllyStr }
        });
      }
      return { leftHp: left.maxHp, rightHp: right.maxHp, turns };
    };
    return { normal: getSeq(false), dread: getSeq(true) };
  })()`, ctx);

  assert.strictEqual(leeCycle.normal.turns[0].left.allAllyBlock, 12, 'Left T1 Fortify allAllyBlock=12');
  assert.strictEqual(leeCycle.normal.turns[0].right.hits, 2, 'Right T1 Burn Strike 2 hits');
  assert.deepEqual(leeCycle.normal.turns[0].right.statusList, ['st_corrupt'], 'Right T1 injects 1 st_corrupt');
  assert.strictEqual(leeCycle.normal.turns[0].right.statusDest, 'discard', 'Right T1 normal dest=discard');
  assert.strictEqual(leeCycle.normal.turns[1].left.cat, 'attack', 'Left T2 Bash attack');
  assert.strictEqual(leeCycle.normal.turns[1].left.weak, 1, 'Left T2 Bash weak=1');
  assert.strictEqual(leeCycle.normal.turns[1].right.hits, 3, 'Right T2 Skewer 3 hits');
  assert.strictEqual(leeCycle.normal.turns[2].left.blk, 18, 'Left T3 Smash self block=18');
  assert.strictEqual(leeCycle.normal.turns[2].right.allAllyStr, 2, 'Right T3 Piercer allAllyStr=2');
  assert.deepEqual(leeCycle.dread.turns[0].right.statusList, [
    { id: 'st_corrupt', dest: 'draw' },
    { id: 'st_corrupt', dest: 'discard' }
  ], 'Dread Right T1 injects 1 st_corrupt to draw and 1 to discard');
  assert.strictEqual(leeCycle.dread.turns[0].right.statusDest, 'discard', 'Dread Right T1 fallback dest=discard');
  assert.strictEqual(leeCycle.dread.turns[1].left.frail, 1, 'Dread Left T2 also applies frail');

  // 5. Boss animations for Archive bosses (ar_mirror, ar_dial, ar_author)
  const bossAnimCheck = vm.runInContext(`(async () => {
    const heroEl = document.getElementById('hero-unit');
    const res = [];
    for (const b of ['ar_mirror', 'ar_dial', 'ar_author']) {
      const a1 = beginBossAttackAnimation({ behavior: b }, { cat: 'attack', hits: 2, nuke: false }, heroEl);
      const a2 = beginBossAttackAnimation({ behavior: b }, { cat: 'attack', hits: 1, nuke: true }, heroEl);
      res.push({ b, h2: a1?.impacts?.length, nuke: a2?.impacts?.length });
      if (a1) await a1.finish(true);
      if (a2) await a2.finish(true);
    }
    return res;
  })()`, ctx);
  await runClockUntilIdle();
  for (const r of await bossAnimCheck) {
    assert.strictEqual(r.h2, 2, `${r.b} 2-hit attack must have 2 impacts`);
    assert.strictEqual(r.nuke, 1, `${r.b} nuke attack must have 1 impact`);
  }

  // 6. All 52 non-boss enemies animated + 名恩獵手 excluded
  const enemyAnimCheck = vm.runInContext(`(() => {
    const heroEl = document.getElementById('hero-unit');
    const nonBoss = GAME_DATA.enemies.filter(e => e.tier !== 'boss' && e.tier !== 'final_boss');
    const missing = [];
    for (const e of nonBoss) {
      if (!ENEMY_ANIM_PROFILES[e.behavior]) { missing.push(e.behavior); continue; }
      const fx = beginEnemyActionAnimation({ behavior: e.behavior, art: e.art }, { cat: 'attack', hits: 2 }, heroEl);
      if (!fx || fx.impacts.length !== 2) missing.push(e.behavior + ':fx');
      else fx.finish(true);
    }
    const mingenFx = beginEnemyActionAnimation({ behavior: 'kpa', art: 'elite_mingen_awake', isMingenVariant: true }, { cat: 'attack', hits: 1 }, heroEl);
    return { total: nonBoss.length, missing, mingenExcluded: mingenFx === null };
  })()`, ctx);
  assert.strictEqual(enemyAnimCheck.total, 52, 'Expected 52 non-boss enemies');
  assert.deepEqual(enemyAnimCheck.missing, [], 'All 52 non-boss enemies must have animations');
  assert.strictEqual(enemyAnimCheck.mingenExcluded, true, '名恩獵手 must be excluded from new enemy animations');

  // 7. Bespoke Lee Left & Right Hand 6-move animations (including cross-arena duo links)
  const leeFxCheckPromise = vm.runInContext(`(async () => {
    const heroEl = document.getElementById('hero-unit');
    const leftEl = document.getElementById('enemy-lee_l_test');
    const rightEl = document.getElementById('enemy-lee_r_test');
    leftEl.getBoundingClientRect = () => ({ left: 80, top: 200, width: 140, height: 150 });
    heroEl.getBoundingClientRect = () => ({ left: 560, top: 210, width: 130, height: 150 });
    rightEl.getBoundingClientRect = () => ({ left: 1020, top: 200, width: 140, height: 150 });
    const leftEn = { uid: 'lee_l_test', behavior: 'lee_left', art: 'lee_left', flank: 'left', hp: 82 };
    const rightEn = { uid: 'lee_r_test', behavior: 'lee_right', art: 'lee_right', flank: 'right', hp: 90 };
    G.combat = { enemies: [leftEn, rightEn] };
    const lastBodyHtml = () => document.body.children[document.body.children.length - 1]?.innerHTML || '';

    const fxQuake = beginEnemyActionAnimation(leftEn, { cat: 'attack', hits: 1, skillName: '左手・震擊', weak: 1, frail: 1 }, heroEl, leftEl);
    const quakeHtml = lastBodyHtml();
    await fxQuake.finish(true);

    const fxCrush = beginEnemyActionAnimation(leftEn, { cat: 'attack', hits: 1, nuke: true, skillName: '左手・重壓', blk: 18 }, heroEl, leftEl);
    const crushHtml = lastBodyHtml();
    const crushBody = fxCrush.bodyAnim;
    await fxCrush.finish(true);

    const fxScorch = beginEnemyActionAnimation(rightEn, { cat: 'attack', hits: 2, skillName: '右手・灼刺' }, heroEl, rightEl);
    const scorchHtml = lastBodyHtml();
    await fxScorch.finish(true);

    const fxFlurry = beginEnemyActionAnimation(rightEn, { cat: 'attack', hits: 3, nuke: true, skillName: '右手・連穿' }, heroEl, rightEl);
    const flurryHtml = lastBodyHtml();
    await fxFlurry.finish(true);

    let fortifyHtml = '';
    const p1 = playEnemySkillEffect(leftEn, { cat: 'defend', allAllyBlock: 12, skillName: '左手・固守' }, leftEl, actionToken, leftEl);
    fortifyHtml = lastBodyHtml();
    await p1;

    let arrayHtml = '';
    const p2 = playEnemySkillEffect(rightEn, { cat: 'buff', allAllyStr: 2, skillName: '右手・貫心陣' }, rightEl, actionToken, rightEl);
    arrayHtml = lastBodyHtml();
    await p2;

    return {
      quakeHasClass: quakeHtml.includes('efx-lee-quake'),
      crushHasClass: crushHtml.includes('efx-lee-crush') && crushHtml.includes('efx-lee-self-gleam'),
      crushBody,
      scorchHasClass: scorchHtml.includes('efx-lee-scorch') && scorchHtml.includes('CORRUPT'),
      flurryHasClass: flurryHtml.includes('efx-lee-flurry') && flurryHtml.includes('efx-lee-starburst'),
      fortifyHasLink: fortifyHtml.includes('efx-lee-link') && fortifyHtml.includes('efx-lee-partner-fx'),
      arrayHasLink: arrayHtml.includes('efx-lee-link') && arrayHtml.includes('efx-lee-partner-fx')
    };
  })()`, ctx);
  await runClockUntilIdle();
  const leeFxCheck = await leeFxCheckPromise;
  assert.strictEqual(leeFxCheck.quakeHasClass, true, 'Left T2 Quake must render efx-lee-quake');
  assert.strictEqual(leeFxCheck.crushHasClass, true, 'Left T3 Crush must render efx-lee-crush + self-gleam');
  assert.strictEqual(leeFxCheck.crushBody, 'ea-act-slam', 'Left T3 Crush must use ea-act-slam body anim');
  assert.strictEqual(leeFxCheck.scorchHasClass, true, 'Right T1 Scorch must render efx-lee-scorch + CORRUPT glyphs');
  assert.strictEqual(leeFxCheck.flurryHasClass, true, 'Right T2 Flurry must render efx-lee-flurry + efx-lee-starburst');
  assert.strictEqual(leeFxCheck.fortifyHasLink, true, 'Left T1 Fortify must render cross-arena duo shield link');
  assert.strictEqual(leeFxCheck.arrayHasLink, true, 'Right T3 Array must render cross-arena duo power link');

  console.log('ALL CONTENT & ANIMATION CHECKS PASSED!');
})().catch(err => {
  console.error(err);
  process.exit(1);
});
