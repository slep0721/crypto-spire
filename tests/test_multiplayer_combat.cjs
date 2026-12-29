'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'crypto_spire.html'), 'utf8');
assert.ok(html.includes('id="mp-combat-bar"'), 'Combat screen should include #mp-combat-bar');
assert.ok(html.includes('mpHandleCombatEvent'), 'Should include mpHandleCombatEvent handler');
assert.ok(html.includes('mpHandleTurnReadyUpdate'), 'Should include mpHandleTurnReadyUpdate handler');

const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
assert.ok(scriptMatch, 'Inline game script must exist');

const els = new Map();
const makeEl = (id = '') => ({
  id,
  tagName: 'DIV',
  dataset: {},
  style: { setProperty() {}, removeProperty() {} },
  classList: {
    _set: new Set(),
    add(...xs) { xs.forEach(x => this._set.add(x)); },
    remove(...xs) { xs.forEach(x => this._set.delete(x)); },
    toggle(x, force) {
      const next = force === undefined ? !this._set.has(x) : !!force;
      if (next) this._set.add(x); else this._set.delete(x);
      return next;
    },
    contains(x) { return this._set.has(x); }
  },
  attributes: {},
  innerHTML: '',
  textContent: '',
  value: '',
  hidden: false,
  disabled: false,
  isConnected: true,
  children: [],
  insertBefore(c, ref) { if (!ref) return this.appendChild(c); this.children.splice(this.children.indexOf(ref), 0, c); return c; },
  appendChild(c) { this.children.push(c); return c; },
  remove() {},
  setAttribute(k, v) { this.attributes[k] = String(v); },
  removeAttribute(k) { delete this.attributes[k]; },
  getAttribute(k) { return this.attributes[k] ?? null; },
  className: '',
  offsetWidth: 0,
  addEventListener() {},
  removeEventListener() {},
  querySelector(sel) {
    if (sel === '.end-turn-txt') return this._txt || (this._txt = makeEl(id + '-txt'));
    return null;
  },
  querySelectorAll() { return []; },
  getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100, right: 100, bottom: 100 }; },
  closest() { return null; }
});
const getEl = (id) => {
  if (!els.has(id)) els.set(id, makeEl(id));
  return els.get(id);
};

const lsData = new Map();
const storage = {
  getItem: (k) => lsData.has(k) ? lsData.get(k) : null,
  setItem: (k, v) => lsData.set(k, String(v)),
  removeItem: (k) => lsData.delete(k)
};

class MockAudio {
  constructor() { this.volume = 1; this.loop = false; this.paused = true; }
  play() { return Promise.resolve(); }
  pause() {}
  load() {}
  addEventListener() {}
  removeEventListener() {}
}

const sandbox = {
  console,
  Math,
  Date,
  JSON,
  Array,
  Object,
  String,
  Number,
  Boolean,
  RegExp,
  Map,
  Set,
  Promise,
  Error,
  URL,
  URLSearchParams,
  TextEncoder,
  performance: { now: () => Date.now() },
  parseInt,
  parseFloat,
  isNaN,
  isFinite,
  encodeURIComponent,
  decodeURIComponent,
  setTimeout: () => 1,
  clearTimeout: () => {},
  setInterval: () => 1,
  clearInterval: () => {},
  requestAnimationFrame: () => 1,
  cancelAnimationFrame: () => {},
  localStorage: storage,
  sessionStorage: storage,
  Audio: MockAudio,
  navigator: { userAgent: 'node-test', clipboard: { writeText: () => Promise.resolve() } },
  location: { href: 'https://slep0721.github.io/crypto-spire/', protocol: 'https:', search: '' },
  window: null,
  document: {
    hidden: false,
    body: makeEl('body'),
    documentElement: makeEl('html'),
    fonts: { ready: Promise.resolve() },
    getElementById: getEl,
    createElement: (tag) => Object.assign(makeEl(), { tagName: tag.toUpperCase() }),
    createElementNS: (_ns, tag) => Object.assign(makeEl(), { tagName: tag.toUpperCase() }),
    createDocumentFragment: () => makeEl('frag'),
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener() {},
    removeEventListener() {}
  },
  innerWidth: 1280,
  innerHeight: 720
};
sandbox.window = sandbox;
sandbox.window.addEventListener = () => {};
sandbox.window.removeEventListener = () => {};
sandbox.window.matchMedia = () => ({ matches: false, addEventListener() {} });

const clientGlobals = { ...sandbox };
vm.createContext(sandbox);
  const script = scriptMatch[1].replace(/const sleep = .*?;/, 'const sleep = async () => {};');
  vm.runInContext(script, sandbox, { filename: 'crypto_spire.html' });

const ctx = vm.runInContext('({ MP, getG: () => G, setG: (v) => { G = v; }, setBusy: (v) => { isBusy = v; }, getToken: () => actionToken })', sandbox);
const sent = [];
const setupBase = (isHost) => {
  sent.length = 0;
  ctx.MP.roomCode = 'ABCD';
  ctx.MP.connected = true;
  ctx.MP.isHost = isHost;
  ctx.MP.playerId = isHost ? 'p1' : 'p2';
  ctx.MP.room = { roomCode: 'ABCD', status: 'in_run', hostId: 'p1', maxPlayers: 4, settings: {} };
  ctx.MP.players = [
    { playerId: 'p1', name: '房主', heroId: 'DES', isHost: true, online: true, ready: true, state: { hp: 80, maxHp: 80, block: 5, alive: true } },
    { playerId: 'p2', name: '隊友', heroId: 'AES', isHost: false, online: true, ready: true, state: { hp: 76, maxHp: 76, block: 0, alive: true } }
  ];
  ctx.MP.turnReadyMap = {};
  ctx.MP.localTurnEnded = false;
  ctx.MP.localDowned = false;
  ctx.MP.ws = { readyState: 1, send: (s) => sent.push(JSON.parse(s)) };
};

// 1. Tiered Party HP / Block / Buff scaling
setupBase(true);
assert.strictEqual(sandbox.mpGetPartyHpScale('enemy', 2), 2.0, '2P normal should scale HP by 2.0x');
assert.strictEqual(sandbox.mpGetPartyHpScale('enemy', 3), 3.1, '3P normal should scale HP by 3.1x');
assert.strictEqual(sandbox.mpGetPartyHpScale('enemy', 4), 4.2, '4P normal should scale HP by 4.2x');
assert.strictEqual(sandbox.mpGetPartyHpScale('boss', 2), 2.3, '2P boss should scale HP by 2.3x');
assert.strictEqual(sandbox.mpGetPartyHpScale('elite', 3), 3.6, '3P elite should scale HP by 3.6x');
assert.strictEqual(sandbox.mpGetPartyHpScale('primordial_boss', 4), 5.0, '4P primordial boss should scale HP by 5.0x');
assert.strictEqual(sandbox.mpGetPartyBlockScale(2), 1.5, '2P block scale should be 1.5x');
assert.strictEqual(sandbox.mpGetPartyBlockScale(3), 2.25, '3P block scale should be 2.25x');
assert.strictEqual(sandbox.mpGetPartyBlockScale(4), 3.0, '4P block scale should be 3.0x');

const mockBoss = {
  maxHp: 200, hp: 200, atk: 15, str: 2, blkBase: 10, block: 12,
  artifact: 3, safetyCode: 6, bruteThreshold: 76, invincibleCap: 40, invincibleLeft: 40, intangible: 1
};
sandbox.mpApplyPartyEnemyScaling(mockBoss, 3, 3.6, 2.25);
assert.strictEqual(mockBoss.maxHp, 720, '3P boss maxHp should scale to 720');
assert.strictEqual(mockBoss.hp, 720, '3P boss hp should scale to 720');
assert.strictEqual(mockBoss.invincibleCap, 144, 'invincibleCap should recompute as floor(maxHp/5)');
assert.strictEqual(mockBoss.invincibleLeft, 144, 'invincibleLeft should match scaled cap');
assert.strictEqual(mockBoss.bruteThreshold, 274, 'bruteThreshold should scale with hpScale');
assert.strictEqual(mockBoss.blkBase, 23, 'blkBase should scale with blockScale');
assert.strictEqual(mockBoss.block, 27, 'initial block should scale with blockScale');
assert.strictEqual(mockBoss.artifact, 8, 'artifact should scale xN capped at 8');
assert.strictEqual(mockBoss.safetyCode, 18, 'safetyCode should scale xN');
assert.strictEqual(mockBoss.atk, 15, 'enemy atk must NOT scale');
assert.strictEqual(mockBoss.str, 2, 'enemy str must NOT scale');
assert.strictEqual(mockBoss.intangible, 1, 'enemy intangible must NOT scale');

// 2. Host receives ENEMY_DELTA from teammate -> mutates canonical HP/debuff & broadcasts ENEMY_SYNC
setupBase(true);
sandbox.startMultiplayerRun({ seed: 42, settings: { ascension: 0, act1Variant: 'corridor' }, players: ctx.MP.players });
const G = ctx.getG();
G.combat = {
  kind: 'enemy',
  turnNum: 1,
  block: 10,
  energy: 3,
  maxEnergy: 3,
  drawPile: [], hand: [], discardPile: [], exhaustPile: [], aesSlots: [], aesMaxSlots: 4,
  enemies: [{
    uid: 'e1', id: 'en_caesar', name: '凱撒密使', art: 'caesar', behavior: 'normal',
    hp: 70, maxHp: 70, atk: 8, blkBase: 0, block: 4, vuln: 0, weak: 0, poison: 0, str: 0, artifact: 0, intangible: 0,
    intent: { cat: 'attack', atk: 8, hits: 1, icon: '⚔️', label: '攻擊 8' }
  }]
};
sent.length = 0;
sandbox.mpHandleServerMessage({
  type: 'COMBAT_EVENT',
  fromPlayerId: 'p2',
  event: 'ENEMY_DELTA',
  payload: { uid: 'e1', dHp: 12, dBlock: 4, debuffKind: 'vuln', debuffAmt: 2 }
});
assert.strictEqual(G.combat.enemies[0].hp, 58, 'Host should subtract teammate HP delta');
assert.strictEqual(G.combat.enemies[0].block, 0, 'Host should subtract teammate block delta');
assert.strictEqual(G.combat.enemies[0].vuln, 2, 'Host should apply teammate debuff delta');
const syncMsg = sent.find(m => m.type === 'COMBAT_RELAY' && m.event === 'ENEMY_SYNC');
assert.ok(syncMsg, 'Host must broadcast ENEMY_SYNC after applying ENEMY_DELTA');
assert.strictEqual(syncMsg.payload.enemies[0].hp, 58);

const knight = G.combat.enemies[0];
knight.behavior = 'hc_knight';
sandbox.mpApplyEnemyDeltaOnHost({ uid: 'e1', dBlock: -2, armorGain: 3 }, 'p2');
assert.strictEqual(knight.block, 2, 'A weak hit leaves the unspent armor on the host');
sandbox.mpApplyEnemyDeltaOnHost({ uid: 'e1', dBlock: -2, armorGain: 3 }, 'p2');
assert.strictEqual(knight.block, 1, 'Concurrent attacks cannot grant the same turn armor twice');
sandbox.mpApplyEnemyDeltaOnHost({ uid: 'e1', dBlock: -3 }, 'p2');
assert.strictEqual(knight.block, 4, 'A signed block gain from an older client is preserved');

// 3. Non-host TURN_READY toggle & in-combat bar pure ✅ UI
setupBase(false);
sandbox.startMultiplayerRun({ seed: 42, settings: { ascension: 0, act1Variant: 'corridor' }, players: ctx.MP.players });
const G2 = ctx.getG();
G2.combat = {
  kind: 'enemy', turnNum: 1, block: 6, energy: 3, maxEnergy: 3, vuln: 0, weak: 0, frail: 0, poison: 0, intangible: 0, aesBuffer: 0,
  drawPile: [], hand: [], discardPile: [], exhaustPile: [], aesSlots: [], aesMaxSlots: 4,
  enemies: [{
    uid: 'e1', id: 'en_caesar', name: '凱撒密使', art: 'caesar', behavior: 'normal',
    hp: 58, maxHp: 70, atk: 8, blkBase: 0, block: 0, vuln: 2, weak: 0, poison: 0, str: 0, artifact: 0, intangible: 0,
    intent: { cat: 'attack', baseDamage: 8, hits: 1, icon: '⚔️', label: '攻擊 8' }
  }]
};
const combatTemplate = JSON.stringify(G2.combat);
sent.length = 0;
sandbox.endPlayerTurn();
assert.strictEqual(sent[0].type, 'TURN_READY', 'First End Turn in 2P co-op should send TURN_READY');
assert.strictEqual(sent[0].ready, true);
sandbox.mpRenderCombatBar();
const combatBarHtml = getEl('mp-combat-bar').innerHTML;
assert.ok(combatBarHtml.includes('✅'), 'Ready ally chip in combat bar must show ✅');
assert.ok(combatBarHtml.includes('🛡6'), 'Combat bar should show local player block (G.combat.block)');
assert.ok(!/READY|已準備/i.test(combatBarHtml.replace(/<[^>]+>/g, ' ')), 'Combat bar must not show READY text');

// Clicking End Turn again before teammate is ready toggles back to false
sent.length = 0;
sandbox.endPlayerTurn();
assert.strictEqual(sent[0].type, 'TURN_READY');
assert.strictEqual(sent[0].ready, false);

// 4. Non-host hitEnemy sends ENEMY_DELTA to host
sent.length = 0;
sandbox.hitEnemy(G2.combat.enemies[0], 10, true, true);
const deltaMsg = sent.find(m => m.type === 'COMBAT_RELAY' && m.event === 'ENEMY_DELTA');
assert.ok(deltaMsg, 'Non-host hitEnemy must send ENEMY_DELTA');
assert.strictEqual(deltaMsg.toPlayerId, 'p1', 'ENEMY_DELTA must target host');
assert.ok(deltaMsg.payload.dHp > 0, 'ENEMY_DELTA must report positive HP delta');

// 5. Non-host enemy attack resolution uses own block & marks downed when teammate alive
(async () => {
  G2.hp = 8;
  G2.combat.block = 3;
  G2.combat.enemyTurnVuln = 0;
  await sandbox.resolveEnemyActions(G2.combat, ctx.getToken());
  assert.strictEqual(G2.hp, 3, 'Non-host should take 8 - 3 = 5 damage (leaving 3 HP)');

  // Fatal hit while teammate is alive -> downed instead of instant defeat
  G2.hp = 2;
  G2.combat.block = 0;
  await sandbox.resolveEnemyActions(G2.combat, ctx.getToken());
  assert.strictEqual(G2.hp, 0);
  assert.strictEqual(ctx.MP.localDowned, true, 'Fatal hit with alive teammate should mark player downed');
  assert.strictEqual(getEl('btn-end-turn').disabled, true, 'Downed player End Turn button should be disabled');

  // COMBAT_END revives downed teammate to 25% HP and guards against double-fire
  sandbox.mpHandleCombatEvent({ event: 'COMBAT_END', payload: { victory: true, reviveDowned: true } });
  assert.strictEqual(ctx.MP.localDowned, false, 'COMBAT_END should clear downed flag');
  assert.strictEqual(G2.hp, Math.max(1, Math.round(G2.maxHp * 0.25)), 'COMBAT_END should revive downed ally to 25% maxHp');
  assert.strictEqual(G2.combat._mpCombatEnded, true, 'winCombat should set _mpCombatEnded guard');
  const prevWins = G2.battlesWon;
  sandbox.winCombat();
  assert.strictEqual(G2.battlesWon, prevWins, 'Second winCombat call must be ignored');

  // Resolve both clients independently, delivering guest deltas only after the host is waiting.
  function makeClient(host) {
    const wrap = makeEl('enemies-wrap');
    const client = { ...clientGlobals, document: { ...clientGlobals.document,
      getElementById: id => id === 'enemies-wrap' ? wrap : getEl(id) } };
    client.window = client;
    vm.createContext(client);
    vm.runInContext(script, client);
    const mp = vm.runInContext('MP', client);
    const messages = [];
    Object.assign(mp, {
      connected: true, isHost: host, playerId: host ? 'p1' : 'p2',
      room: { ...ctx.MP.room, status: 'in_run' }, roomCode: 'ABCD',
      players: ctx.MP.players.map(p => ({ ...p, heroId: 'AES', state: { alive: true, hp: 76, maxHp: 76 } })),
      ws: { readyState: 1, send: s => messages.push(JSON.parse(s)) }
    });
    client.startMultiplayerRun({ seed: 42, settings: { ascension: 0 }, players: mp.players });
    const game = vm.runInContext('G', client);
    game.hp = 76;
    game.relics = [];
    const c = game.combat = JSON.parse(combatTemplate);
    Object.assign(c, { block: 0, aesSlots: ['sub'], aesFocus: 0, combatRng: () => 0,
      nextTurnExtraEnergy: 0, nextTurnExtraDraw: 0, powerDesParity: 0, powerRetain: 0 });
    const crier = { ...c.enemies[0], uid: 'crier', id: 'en_hc_crier', behavior: 'hc_crier',
      art: 'hc_crier', name: '流言報信員', turn: 0, hp: 4, vuln: 0 };
    client.rollEnemyIntent(crier);
    assert.equal(crier.intent.skillName, '虛假廣播');
    c.enemies.unshift(crier);
    messages.length = 0;
    return { client, mp, game, c, messages, start: () => client.endPlayerTurn({ mpExecuteNow: true }),
      receive: msg => client.mpHandleCombatEvent({ ...msg, fromPlayerId: host ? 'p2' : 'p1' }) };
  }
  const settle = () => new Promise(resolve => setImmediate(resolve));
  // Downed players skip the round boundary, then initialize exactly once on recovery.
  for (const hostSide of [true, false]) for (const kind of ['potion', 'heal', 'batch']) {
    const { client, mp, game, c, receive } = makeClient(hostSide);
    const support = payload => client.mpHandleAllySupport({ fromPlayerId: hostSide ? 'p2' : 'p1', payload });
    game.hp = 0;
    game.relics = ['rel_cache_line', 'rel_horn_cleat'];
    mp.localDowned = true;
    Object.assign(c, { energy: 0, block: 7, bonusStr: 0, dexterity: 0, artifact: 0,
      pendingCardDraw: 1, nextTurnExtraDraw: 1, nextTurnExtraEnergy: 1, barricade: true,
      drawPile: Array.from({ length: 10 }, () => client.cloneCard('des_strike')) });
    const stale = client.cloneCard('des_strike');
    stale._justDrawn = true;
    c.hand.push(stale);
    for (const type of ['batch', 'block', 'energy', 'draw', 'str', 'heal']) {
      await support({ kind: type, amount: type === 'heal' ? 0 : 2, block: 4, energy: 2,
        str: 2, dex: 2, artifact: 2, draw: 2, heal: -1 });
    }
    assert.deepEqual([c.block, c.energy, c.bonusStr, c.dexterity, c.artifact, c.hand.length,
      c.nextTurnExtraDraw, c.nextTurnExtraEnergy], [7, 0, 0, 0, 0, 1, 1, 1]);
    if (hostSide) await client.mpRunHostEnemyTurnWhileDowned();
    else receive({ event: 'ROUND_START', payload: { turnNum: 2, enemies: c.enemies } });
    assert.equal(c.turnNum, 2);
    Object.assign(c.enemies[0], { behavior: 'rift_gatekeeper', riftPhase: 'mouth' });
    mp.localTurnEnded = true;
    getEl('btn-end-turn').disabled = true;
    await Promise.all([support({ kind, potionId: 'pot_regen', amount: 9, heal: 9, energy: 2, block: 3 }),
      support({ kind: 'heal', amount: 1 })]);
    assert.ok(game.hp > 1 && !mp.localDowned && !mp.localTurnEnded);
    assert.equal(c._mpTurnInitializedFor, 2);
    assert.equal(c.riftMouthLeft, 2);
    assert.equal(c.energy, kind === 'batch' ? 7 : 5);
    assert.equal(c.block, kind === 'batch' ? 15 : 12);
    assert.ok(c.discardPile.includes(stale) && !stale._justDrawn && !c.hand.includes(stale));
    assert.equal(c.hand.length, 7);
    assert.equal(getEl('btn-end-turn').disabled, false);
    game.hp = 0;
    mp.localDowned = mp.localTurnEnded = true;
    c.energy = 1;
    c.riftMouthLeft = 0;
    await support({ kind: 'heal', amount: 2 });
    assert.deepEqual([c.energy, c.hand.length, c.riftMouthLeft, mp.localTurnEnded], [1, 7, 0, false]);
  }
  const host = makeClient(true), guest = makeClient(false);
  const hostTurn = host.start();
  await settle();
  assert.equal(host.c.enemies[0].hp, 1);
  assert.ok(host.mp.enemyPhaseWaiter);
  assert.equal(host.game.hp, 76);
  const guestTurn = guest.start();
  await settle();
  const events = guest.messages.filter(m => m.type === 'COMBAT_RELAY');
  assert.deepEqual(events.map(m => m.event), ['ENEMY_DELTA', 'END_TURN_DONE']);
  assert.equal(events[0].payload.dHp, 3);
  assert.equal(events[1].toPlayerId, 'p1');
  host.receive(events[0]);
  assert.equal(host.c.enemies[0].hp, 0);
  assert.ok(host.mp.enemyPhaseWaiter);
  guest.receive(host.messages.find(m => m.event === 'ENEMY_SYNC'));
  assert.equal(guest.c.enemies[0].hp, 1);
  host.receive(events[1]);
  await settle();
  const phase = host.messages.find(m => m.event === 'ENEMY_PHASE_START');
  assert.equal(phase.payload.enemies[0].hp, 0);
  guest.receive(phase);
  await settle();
  assert.equal(guest.c.enemies[0].hp, 0);
  assert.equal(guest.c.pendingEnemySync, null);
  assert.ok(guest.mp.roundStartWaiter);
  guest.receive(host.messages.find(m => m.event === 'ROUND_START'));
  await settle();
  for (const { game, c, mp } of [host, guest]) {
    assert.equal(c.turnNum, 2);
    assert.equal(game.hp, 68, 'Only the surviving enemy attacks');
    assert.equal(c.weak, 0);
    assert.ok(![...c.hand, ...c.drawPile, ...c.discardPile].some(card => card.id === 'st_daze'));
    assert.equal(mp.enemyPhaseWaiter, null);
  }
  await Promise.all([hostTurn, guestTurn]);

  // A guest's last local kill is provisional until the host resolves the split.
  for (const source of ['host', 'aoe', 'guest', 'poison', 'thorns', 'hourglass']) {
    const h = makeClient(true), g = makeClient(false);
    for (const { c, client, game } of [h, g]) {
      Object.assign(c, { kind: 'elite', bonusStr: 0, nextAtkBonus: 0, atkCounter: 0, turnAtkCount: 0 });
      c.aesSlots = [];
      c.enemies = [{ ...c.enemies[1], ...client.getEnemyTmpl('en_hc_puppeteer'),
        uid: 'master', hp: 3, maxHp: 132, vuln: 0, poison: source === 'poison' ? 3 : 0 }];
      if (source === 'thorns') game.relics.push('rel_thorn_fw');
      if (source === 'hourglass' && game === g.game) game.relics.push('rel_hourglass');
    }
    const relay = (from, to, event) => {
      const msg = from.messages.findLast(m => m.event === event);
      assert.ok(msg, source + ': missing ' + event);
      to.receive(msg);
    };
    const verifySplit = () => {
      assert.equal(g.c.enemies.length, 3);
      assert.ok(g.c.enemies[0]._splitTriggered);
      for (const i of [1, 2]) {
        const p = g.c.enemies[i];
        assert.equal(p.name, i === 1 ? '失控木偶・甲' : '失控木偶・乙');
        assert.equal(p.maxHp, 34);
        const node = g.client.document.getElementById('enemies-wrap').children.find(el => el.id === 'enemy-' + p.uid);
        assert.ok(node && node.innerHTML.includes(p.name), 'Guest must append the named puppet to the enemy container');
        assert.deepEqual(g.client.mpSerializeEnemy(p), h.client.mpSerializeEnemy(h.c.enemies[i]));
      }
      assert.deepEqual(Array.from(g.client.cacheEnemyHitRects(), r => r.idx), [1, 2]);
      assert.ok(!g.c._mpCombatEnded && !g.mp.localTurnEnded && !g.c.resolvingRound);
      assert.equal(vm.runInContext('isBusy', g.client), false);
      assert.ok(!h.messages.some(m => m.event === 'COMBAT_END'));
    };
    if (['host', 'aoe', 'guest'].includes(source)) {
      const a = source === 'guest' ? g : h;
      a.c.hand = [a.client.cloneCard('des_strike')];
      if (source === 'aoe') a.c.hand[0].aoe = true;
      await a.client.playCard(0, source === 'aoe' ? -1 : 0);
      if (a === g) {
        assert.equal(g.c.enemies.length, 1);
        assert.ok(!g.c._mpCombatEnded && !g.c._mpVictoryConfirmed);
        relay(g, h, 'ENEMY_DELTA');
      }
      relay(h, g, 'ENEMY_SYNC');
      relay(h, g, 'ENEMY_SYNC');
      verifySplit();
      assert.ok(g.c.enemies.slice(1).every(e => e.intent.cat === 'stun'));
      g.c.hand = [g.client.cloneCard('des_strike')];
      await g.client.playCard(0, 2);
      relay(g, h, 'ENEMY_DELTA');
      assert.ok(h.c.enemies[2].hp < 34 && h.c.enemies[1].hp === 34);
    }
    const turns = [h.start(), g.start()];
    await settle();
    relay(g, h, 'END_TURN_DONE');
    await settle();
    relay(h, g, 'ENEMY_PHASE_START');
    if (source === 'poison') relay(h, g, 'ENEMY_SYNC'); // Thorns exercises ROUND_START alone.
    await settle();
    assert.ok(g.mp.roundStartWaiter, source + ': guest must reach round barrier');
    relay(h, g, 'ROUND_START');
    await Promise.all(turns);
    if (source === 'hourglass') {
      relay(g, h, 'ENEMY_DELTA');
      relay(h, g, 'ENEMY_SYNC');
    }
    verifySplit();
    assert.equal(h.c.turnNum, 2);
    assert.equal(g.c.turnNum, 2);
    for (const p of g.c.enemies.slice(1)) {
      g.client.hitEnemy(p, 100, true);
      relay(g, h, 'ENEMY_DELTA');
      relay(h, g, 'ENEMY_SYNC');
    }
    assert.ok(h.c._mpCombatEnded && g.c._mpCombatEnded);
    assert.equal(h.messages.filter(m => m.event === 'COMBAT_END').length, 1);
  }

  function inquisitor(host, size = 2) {
    const peer = makeClient(host);
    const { client, c } = peer;
    Object.assign(c, { combatSeed: 71, aesSlots: [], bonusStr: 0, nextAtkBonus: 0, atkCounter: 0, turnAtkCount: 0 });
    const boss = { ...c.enemies[1], ...client.getEnemyTmpl('en_hc_boss_inquisitor'),
      uid: 'judge', turn: 0, hp: 136, maxHp: 136, vuln: 0 };
    client.mpApplyPartyEnemyScaling(boss, size, 1, client.mpGetPartyBlockScale(size));
    c.enemies = [boss];
    client.rollEnemyIntent(boss);
    peer.boss = boss;
    peer.last = event => {
      const msg = peer.messages.findLast(m => m.event === event);
      assert.ok(msg, 'Missing ' + event);
      return msg;
    };
    return peer;
  }

  for (const [n, normal, hard] of [[1,[13,15],[18,20]], [2,[20,23],[27,30]],
    [3,[29,34],[41,45]], [4,[39,45],[54,60]]]) {
    const { client, boss, game } = inquisitor(true, n);
    game.isMultiplayer = n > 1;
    assert.equal(client.getInquisitorLimit(boss), n * 12);
    for (const asc of [0, 4]) {
      game.ascension = asc;
      const [buff, rewind] = asc ? hard : normal;
      Object.assign(boss, { hp: 136, turn: 2, _inquisitorHasteUsed: false });
      client.rollEnemyIntent(boss);
      assert.equal(boss.intent.skillName, '律法威儀');
      assert.equal(boss.intent.blk, buff);
      boss.hp = 65;
      client.rollEnemyIntent(boss);
      assert.equal(boss.intent.skillName, '律法回溯');
      assert.equal(boss.intent.blk, rewind);
    }
  }

  for (const artifact of [0, 1]) {
    const h = inquisitor(true), g = inquisitor(false);
    for (const p of [h,g]) Object.assign(p.boss, { block: 10, artifact });
    g.client.hitEnemy(g.boss, 10);
    assert.equal(g.boss.artifact, artifact);
    assert.equal(g.boss.weak, 0);
    assert.equal(g.messages.filter(m => m.event === 'ENEMY_DELTA').length, 1);
    const hit = g.last('ENEMY_DELTA');
    h.receive(hit);
    h.receive(hit);
    assert.equal(h.boss.weak, 1 - artifact);
    assert.equal(h.boss.artifact, 0);
    g.receive(h.last('ENEMY_SYNC'));
    assert.ok(g.boss._inquisitorBrokenThisTurn);
    assert.equal(g.boss.weak, 1 - artifact);
  }
  {
    const h = inquisitor(true), g = inquisitor(false);
    h.boss.block = g.boss.block = 10;
    h.client.hitEnemy(h.boss, 4);
    g.client.hitEnemy(g.boss, 6);
    h.receive(g.last('ENEMY_DELTA'));
    assert.equal(h.boss.weak, 1);
    h.boss.hp = 60;
    h.client.rollEnemyIntent(h.boss);
    await h.client.resolveEnemyActions(h.c, vm.runInContext('actionToken', h.client), [], []);
    g.client.mpApplyRemoteEnemies(h.client.mpSerializeEnemies(h.c.enemies));
    assert.ok(g.boss._inquisitorHasteUsed && g.boss._inqSanctified);
    assert.equal(g.boss.mpBlockScale, 1.5);
    assert.equal(g.boss.inquisitorLimit, 24);
    assert.equal(g.boss.block, 23);
    assert.equal(g.boss._inquisitorBrokenThisTurn, false);
  }

  for (const trigger of ['host', 'guest', 'downed']) {
    const h = inquisitor(true), g = inquisitor(false);
    const down = trigger === 'downed';
    if (down) {
      h.mp.localDowned = true;
      h.game.hp = 0;
      for (const p of [h,g]) p.mp.players.find(x => x.playerId === 'p1').state.alive = false;
    }
    h.boss.inquisitorCount = 21;
    if (down) h.boss.inquisitorCount++;
    else h.client.onPlayerCardPlayedEnemies(h.c, {});
    g.client.onPlayerCardPlayedEnemies(g.c, {});
    const delta = g.last('ENEMY_DELTA');
    assert.equal(delta.toPlayerId, 'p1');
    h.receive({ ...delta, payload: { ...delta.payload, turnNum: 0 } });
    assert.equal(h.boss.inquisitorCount, 22);
    h.receive(delta);
    h.client.mpFlushEnemySync();
    g.receive(h.last('ENEMY_SYNC'));
    assert.equal(g.boss.inquisitorCount, 23);
    let play;
    if (trigger === 'host') {
      h.c.hand = [h.client.cloneCard('des_strike')];
      play = h.client.playCard(0, 0);
      await settle();
    } else {
      g.client.onPlayerCardPlayedEnemies(g.c, {});
      assert.equal(g.boss.inquisitorCount, 24);
      assert.equal(g.boss.str, 0);
      assert.ok(!g.c.inquisitorForceEndTurn);
      h.receive(g.last('ENEMY_DELTA'));
    }
    h.receive(delta);
    const verdict = h.last('INQUISITOR_VERDICT');
    assert.equal(verdict.payload.triggerPlayerId, trigger === 'host' ? 'p1' : 'p2');
    assert.equal(verdict.payload.limit, 24);
    assert.equal(verdict.echo, false);
    g.receive(verdict);
    g.receive(verdict);
    for (const p of [h,g]) {
      assert.equal(p.boss.str, 1);
      assert.equal(p.boss.inquisitorCount, 0);
      p.client.mpToggleTurnReady();
      p.client.mpHandleTurnReadyUpdate({ readyMap: {}, allAliveReady: true });
      assert.ok(p.c._mpInquisitorLocked && p.mp.localTurnEnded);
      assert.ok(!p.messages.some(m => m.type === 'TURN_READY'));
    }
    await settle();
    assert.ok(h.mp.enemyPhaseWaiter);
    h.receive(g.last('END_TURN_DONE'));
    await settle();
    g.receive(h.last('ENEMY_PHASE_START'));
    await settle();
    g.receive(h.last('ROUND_START'));
    await play;
    await settle();
    for (const p of [h,g]) {
      assert.equal(p.c.turnNum, 2);
      assert.ok(!p.c._mpInquisitorLocked);
      assert.equal(p.boss.str, 1);
    }
    assert.equal(h.messages.filter(m => m.event === 'INQUISITOR_VERDICT').length, 1);
  }

  for (const multi of [false, true]) {
    const h = inquisitor(true);
    h.game.isMultiplayer = multi;
    Object.assign(h.boss, { hp: 4, poison: 5, inquisitorCount: multi ? 23 : 11 });
    h.c.hand = [{ ...h.client.cloneCard('des_strike'), type: 'skill', dmg: 0, special: 'aes_mix2_detonate' }];
    h.client.playInquisitorScaleCutin = () => assert.fail('Lethal card played a cut-in');
    await h.client.playCard(0, 0);
    assert.equal(h.boss.hp, 0);
    assert.equal(h.boss.str, 1);
    assert.ok(!h.c._mpInquisitorLocked);
    assert.ok(!h.messages.some(m => m.event === 'INQUISITOR_VERDICT'));
  }

  const burned = makeClient(false);
  burned.game.hp = 1;
  burned.c.hand.push(vm.runInContext('({...GAME_DATA.cards.st_corrupt})', burned.client));
  await burned.start();
  assert.ok(burned.mp.localDowned);
  assert.equal(burned.messages.filter(m => m.event === 'END_TURN_DONE').length, 1);
  assert.equal(burned.mp.enemyPhaseWaiter, null);
  const survivor = makeClient(true);
  const survivorTurn = survivor.start();
  await settle();
  assert.ok(survivor.mp.enemyPhaseWaiter);
  survivor.receive(burned.messages.find(m => m.event === 'ENEMY_DELTA'));
  survivor.receive(burned.messages.find(m => m.event === 'END_TURN_DONE'));
  assert.equal(survivor.mp.enemyPhaseWaiter, null, 'Burn death releases the host without a timeout');
  await survivorTurn;
  assert.equal(survivor.c.turnNum, 2);

  // A local last kill cannot skip the handshake. The host may have spawned another enemy.
  const early = makeClient(false);
  early.c.enemies.length = 1;
  early.c.enemies[0].hp = 3;
  early.receive(phase);
  const earlyTurn = early.start();
  await settle();
  assert.equal(early.messages.filter(m => m.event === 'END_TURN_DONE').length, 1);
  assert.equal(early.game.hp, 68);
  assert.ok(early.mp.roundStartWaiter);
  early.receive(host.messages.find(m => m.event === 'ROUND_START'));
  await earlyTurn;
  assert.equal(early.c.turnNum, 2);

  function encounter(host, id) {
    const peer = makeClient(host);
    const { client, c } = peer;
    c.combatSeed = 891;
    c.aesSlots = [];
    const e = peer.e = { ...c.enemies[1], ...client.getEnemyTmpl(id), uid: 'test', id,
      turn: 0, hp: 60, maxHp: 60, vuln: 0, block: 0, str: 0 };
    c.enemies = [e];
    peer.last = event => peer.messages.findLast(m => m.event === event);
    peer.resolve = () => client.resolveEnemyActions(c, vm.runInContext('actionToken', client));
    client.playBossFieldEffect = async () => {};
    client.beginWangAttackAnimation = () => null;
    client.playWangDissolveAnimation = async () => { peer.dissolved = true; };
    client.showEnding = victory => { peer.ending = victory; };
    return peer;
  }

  // A faster host must leave the guest's own skip callback and score intact.
  {
    const h = makeClient(true), g = makeClient(false);
    h.client.showEnding(true, true);
    const ended = h.messages.find(m => m.event === 'RUN_ENDED');
    assert.equal(ended.payload.endingKind, 'tower_knockdown');
    assert.equal(ended.payload.towerKnockdown, true);
    let score;
    g.client.recordRunStats = (_v, _t, _s, opts) => { score = opts; };
    g.client.playTowerKnockdown();
    const token = vm.runInContext('actionToken', g.client);
    g.receive(ended);
    assert.equal(g.mp.room.status, 'ended');
    assert.equal(vm.runInContext('actionToken', g.client), token);
    assert.ok(!g.game.runRecorded && !getEl('mp-epilogue-sync-hint').hidden);
    g.client.skipTowerEpilogue();
    assert.ok(score.towerKnockdown && getEl('mp-epilogue-sync-hint').hidden);
  }
  for (const tk of [true, false]) {
    const g = makeClient(false);
    Object.assign(g.game, { act: 2, dreadMode: true, endingMode: false, ascension: 99 });
    const unlocks = [];
    g.client.unlockDreadForHero = id => !!unlocks.push(id);
    g.client.unlockEndingForHero = id => !!unlocks.push(id);
    let result;
    g.client.showEnding = (...args) => { result = args; };
    g.receive({ event: 'RUN_ENDED', payload: { victory: true, towerKnockdown: tk,
      endingKind: tk ? 'tower_knockdown' : 'lee_dread' } });
    assert.deepEqual(result, [true, tk, !tk, !tk]);
    assert.deepEqual(unlocks, tk ? [] : [g.game.hero.id, g.game.hero.id]);
  }
  // Both relay orders must run Wang's credits once without destroying the room.
  for (const first of ['COMBAT_END', 'RUN_ENDED']) {
    const g = makeClient(false);
    g.c.kind = 'primordial_boss';
    g.game.act = 3;
    const body = g.client.document.body.innerHTML;
    const ws = g.mp.ws;
    let credits = 0, finish;
    g.client.playCreditsRoll = () => new Promise(resolve => { credits++; finish = resolve; });
    g.client.playWangVoiceAndWait = g.client.animateWangStaticRamp = async () => {};
    const ended = { event: 'RUN_ENDED', payload: { victory: true, endingKind: 'primordial_wang' } };
    const won = { event: 'COMBAT_END', payload: { victory: true } };
    g.receive(first === 'COMBAT_END' ? won : ended);
    await settle();
    getEl('credits-overlay').classList.add('open');
    g.receive(first === 'COMBAT_END' ? ended : won);
    assert.equal(credits, 1);
    if (first === 'COMBAT_END') assert.equal(getEl('mp-epilogue-sync-hint').hidden, false);
    getEl('credits-overlay').classList.remove('open');
    finish();
    await settle();
    assert.ok(getEl('scr-end').classList.contains('mp-wang-ending-done'));
    assert.ok(!getEl('mp-wang-crash-banner').hidden && getEl('mp-epilogue-sync-hint').hidden);
    assert.equal(g.client.document.body.innerHTML, body);
    assert.strictEqual(g.mp.ws, ws);
    assert.ok(g.mp.connected && getEl('end-btn-mp-lobby').disabled);
    g.client.mpReturnToLobbyFromRun();
    assert.ok(getEl('mp-wang-crash-banner').hidden && !getEl('scr-end').classList.contains('mp-wang-ending-done'));
  }
  for (const id of ['en_cpa', 'en_hc_boss_automaton']) {
    const h = encounter(true, id), g = encounter(false, id);
    g.c.enemies = [];
    for (const role of ['a', 'b']) {
      if (id === 'en_cpa') h.e.cpaRole = role;
      else h.e._autoOverheated = role === 'a';
      g.client.mpApplyRemoteEnemies([JSON.parse(JSON.stringify(h.client.mpSerializeEnemy(h.e)))]);
      assert.equal(g.c.enemies.length, 1);
      assert.equal(g.c.enemies[0].cpaRole, h.e.cpaRole);
      assert.strictEqual(g.c.enemies[0]._autoOverheated, !!h.e._autoOverheated);
    }
  }
  for (const [guestArtifact, hostArtifact, snow] of [[1,0,true], [1,1,true], [0,0,true], [1,0,false]]) {
    const h = encounter(true, 'en_cpa'), g = encounter(false, 'en_cpa');
    g.game.relics = snow ? ['rel_snow'] : [];
    h.e.block = g.e.block = 9;
    h.e.artifact = hostArtifact;
    g.e.artifact = guestArtifact;
    g.client.applyEnemyDebuff(g.e, 'vuln', 1);
    const hits = g.messages.filter(m => m.event === 'ENEMY_DELTA');
    assert.equal(hits[0].payload.snowFallback, snow && guestArtifact ? true : undefined);
    hits.forEach(h.receive);
    assert.deepEqual([h.e.hp, h.e.block, h.e.vuln, h.e.artifact], [snow && !hostArtifact ? 56 : 60, 9, 1 - hostArtifact, 0]);
  }
  {
    const g = encounter(false, 'en_cpa');
    g.client.startVoidCombatFx = g.client.ensureExhaustFxCanvas = g.client.getExhaustFxSprites = () => {};
    g.game.relics = ['rel_red_mask'];
    g.client.applyEnemyDebuff = e => { e.hp = 0; };
    let wins = 0;
    g.client.winCombat = () => { wins++; };
    await g.client.startCombatFromSnapshot(g.client.createEncounterRoomData('normal'));
    assert.ok(g.game.combat.enemies.length && g.game.combat.enemies.every(e => !e.hp));
    assert.equal(wins, 0);
    g.receive({ event: 'COMBAT_END', payload: { victory: true } });
    assert.equal(wins, 1);
  }

  // One shared poodle counter, including hits fully absorbed by block.
  {
    const h = encounter(true, 'en_black_poodle'), g = encounter(false, 'en_black_poodle');
    const badges = makeEl('badges'), unit = makeEl('poodle');
    unit.querySelector = selector => selector === '.unit-badges' ? badges : null;
    const getElement = g.client.document.getElementById;
    g.client.document.getElementById = id => id === 'enemy-' + g.e.uid ? unit : getElement(id);
    const badge = () => badges.children.at(-1).children.find(el => el.dataset.iconKey === 'pugnacious');
    h.e.block = g.e.block = 10;
    for (let i = 0; i < 3; i++) {
      h.client.hitEnemy(h.e, 1, false, true);
      g.client.hitEnemy(g.e, 1, false, true);
      const delta = g.last('ENEMY_DELTA');
      assert.equal(delta.payload.poodleHit, true);
      assert.ok(!('dStr' in delta.payload));
      h.receive(delta);
    }
    h.receive({ event: 'ENEMY_DELTA', payload: { uid: h.e.uid, dStr: 30 } });
    g.receive(h.last('ENEMY_SYNC'));
    for (const p of [h, g]) {
      assert.equal(p.e.str, 4);
      assert.equal(p.e._poodlePugnaciousTurnCount, 4);
      assert.match(p.client.poodleCapText(p.e), /每回合最多觸發 4 次（本回合已觸發 4\/4 次）/);
    }
    assert.match(badge().className, /\bis-capped\b/);
    assert.equal(badge().getAttribute('aria-label'), '好戰 4/4');
    h.e.intent = { cat: 'stun' };
    await h.resolve();
    h.client.mpFlushEnemySync();
    g.receive(h.last('ENEMY_SYNC'));
    assert.equal(g.e._poodlePugnaciousTurnCount, 0);
    assert.ok(!badge().className.includes('is-capped'));
    assert.equal(badge().getAttribute('aria-label'), '好戰 0/4');
    const str = h.e.str;
    h.client.hitEnemy(h.e, 1, false, true);
    assert.equal(h.e.str, str + 1);
    g.game.isMultiplayer = false;
    for (let i = 0; i < 6; i++) g.client.hitEnemy(g.e, 1, false, true);
    assert.equal(g.e.str, str + 6);
    assert.equal(g.client.poodleCapText(g.e), '');
    g.client.renderCombat();
    assert.equal(badge().getAttribute('aria-label'), '好戰');
  }

  // No optimistic kill during the barrage. A faster host can already be on turn 2.
  {
    const h = encounter(true, 'en_caesar'), g = encounter(false, 'en_caesar');
    g.e.hp = 2;
    g.e.intent = { cat: 'attack', baseDamage: 2, hits: 3 };
    g.c.block = 2;
    g.game.relics = ['rel_zero', 'rel_thorn_fw'];
    g.c.powerTdesCounter = 2;
    await g.resolve();
    assert.equal(g.game.hp, 72);
    assert.equal(g.e.hp, 2);
    const batch = g.last('ENEMY_DELTA');
    assert.equal(batch.toPlayerId, 'p1');
    assert.equal(g.messages.filter(m => m.event === 'ENEMY_DELTA').length, 1);
    assert.deepEqual(batch.payload.reflectHits.map(hit => hit.dmg), [6, 3, 22, 3, 12, 3, 12]);
    assert.ok(batch.payload.reflectHits.every(hit => hit.ignoreBlock === true));
    Object.assign(h.e, { hp: 100, maxHp: 100, block: 9 });
    h.game.hp = 0;
    h.mp.localDowned = true;
    await h.client.mpRunHostEnemyTurnWhileDowned();
    assert.equal(h.last('ROUND_START').payload.turnNum, 2);
    h.e.block = 9; // A fresh shield acquired after the enemy phase.
    h.receive(batch);
    assert.equal(h.e.block, 9);
    assert.equal(h.e.hp, 39);
    assert.equal(h.last('ENEMY_SYNC').payload.enemies[0].hp, 39);
    h.receive(batch);
    assert.equal(h.e.hp, 0);
    assert.equal(h.messages.filter(m => m.event === 'COMBAT_END').length, 1);
  }
  {
    const h = encounter(true, 'en_caesar'), g = encounter(false, 'en_caesar');
    g.game.relics = ['rel_thorn_fw'];
    g.game.hp = 3;
    g.e.intent = { cat: 'attack', baseDamage: 2, hits: 5 };
    await g.resolve();
    assert.ok(g.mp.localDowned);
    assert.deepEqual(g.last('ENEMY_DELTA').payload.reflectHits.map(hit => hit.dmg), [3, 3]);
    assert.equal(g.messages.filter(m => m.event === 'ENEMY_DELTA').length, 1);
    Object.assign(h.e, { safetyCode: 1, invincibleCap: 5, invincibleLeft: 5 });
    h.receive(g.last('ENEMY_DELTA'));
    assert.deepEqual([h.e.hp, h.e.safetyCode, h.e.invincibleLeft], [56, 0, 1]);
    const reflect = hits => h.receive({ event: 'ENEMY_DELTA', payload: {
      combatSeed: 891, uid: h.e.uid, reflectHits: hits.map(dmg => ({ dmg })) } });
    reflect(Array(65).fill(9));
    reflect([0, -2, 2.2, Infinity, '3']);
    assert.equal(h.e.hp, 56);
    reflect([10, 10]);
    assert.deepEqual([h.e.hp, h.e.invincibleLeft], [55, 0]);
    Object.assign(h.e, { invincibleLeft: 5, intangible: 1 });
    reflect([6, 11]);
    assert.equal(h.e.hp, 53);
  }
  {
    const h = encounter(true, 'en_primordial_wang'), g = encounter(false, 'en_primordial_wang');
    for (const p of [h, g]) {
      p.e.hp = 1;
      p.e.intent = { cat: 'attack', baseDamage: 1, hits: 15, wangFinalBarrage: true };
    }
    g.game.relics = ['rel_thorn_fw'];
    h.game.hp = 0;
    h.mp.localDowned = true;
    const turn = h.client.mpRunHostEnemyTurnWhileDowned();
    await settle();
    await g.resolve();
    const batch = g.last('ENEMY_DELTA'), result = g.last('WANG_BARRAGE_RESULT');
    assert.equal(g.game.hp, 61);
    assert.equal(batch.payload.reflectHits.length, 15);
    assert.ok(g.messages.indexOf(batch) < g.messages.indexOf(result));
    h.receive(batch);
    assert.equal(h.e.hp, 0);
    assert.ok(h.mp.finalAttackWaiter && !h.last('COMBAT_END'));
    h.receive(result);
    await turn;
    assert.equal(h.messages.filter(m => m.event === 'COMBAT_END').length, 1);
    assert.ok(h.dissolved && !h.last('ROUND_START'));
  }

  // Two guests see the same last safety code. Only the first hit spends it.
  for (const block of [0, 5]) {
    const h = encounter(true, 'en_caesar'), a = encounter(false, 'en_caesar'), b = encounter(false, 'en_caesar');
    b.mp.playerId = 'p3';
    for (const p of [h, a, b]) Object.assign(p.e, { safetyCode: 1, block });
    for (const p of [a, b]) {
      p.client.hitEnemy(p.e, 20, false, true);
      const hit = p.last('ENEMY_DELTA').payload;
      assert.deepEqual([hit.dHp, hit.rawHp, hit.hitSafety], [1, 20 - block, true]);
    }
    h.receive(a.last('ENEMY_DELTA'));
    assert.deepEqual([h.e.hp, h.e.safetyCode, h.e.block], [59, 0, 0]);
    const late = { ...b.last('ENEMY_DELTA'), fromPlayerId: 'p3' };
    h.client.mpHandleCombatEvent(late);
    assert.equal(h.e.hp, 39);
    h.e.intangible = 1;
    h.client.mpHandleCombatEvent(late);
    assert.equal(h.e.hp, 38);
    Object.assign(h.e, { intangible: 0, invincibleCap: 7, invincibleLeft: 7 });
    h.client.mpHandleCombatEvent(late);
    assert.deepEqual([h.e.hp, h.e.invincibleLeft], [31, 0]);
  }

  function prepareFinisher(peer, id, upgraded = false) {
    const { client, c, e, game } = peer;
    client.spawnExhaustEmberVFX = () => {}; // No canvas in the VM.
    const card = client.cloneCard(id, upgraded);
    game.deck = [client.cloneCard('des_strike'), { ...card }];
    Object.assign(c, { hand: [card], bonusStr: 0, nextAtkBonus: 0, atkCounter: 0, turnAtkCount: 0,
      turnExhaustCount: 0, pendingCardDraw: 0, playedThisTurn: 0 });
    e.hp = 1;
    c.enemies.push({ ...e, uid: 'other', hp: 30 });
    return card;
  }

  // Both guests predict a kill. Only the first authoritative hit earns a permanent reward.
  for (const dagger of [true, false]) {
    const h = encounter(true, 'en_caesar'), a = encounter(false, 'en_caesar'), b = encounter(false, 'en_caesar');
    const first = dagger ? 'evc_ritual_dagger' : 'uni_r_bookworm';
    const second = dagger ? 'uni_r_bookworm' : 'evc_ritual_dagger';
    prepareFinisher(h, second);
    const card = prepareFinisher(a, first, dagger);
    const base = card.damage;
    prepareFinisher(b, second);
    b.mp.playerId = 'p3';
    await Promise.all([a.client.playCard(0, 0), b.client.playCard(0, 0)]);
    for (const p of [a, b]) {
      assert.equal(p.e.hp, 0);
      assert.ok(!p.game.deck[0].upgraded && !p.game.deck[1].ritualBonus);
      assert.ok(p.last('ENEMY_DELTA').payload.killClaim);
    }
    h.receive(a.last('ENEMY_DELTA'));
    h.client.mpHandleCombatEvent({ ...b.last('ENEMY_DELTA'), fromPlayerId: 'p3' });
    const grant = h.last('KILL_CLAIM_GRANTED');
    assert.equal(h.messages.filter(m => m.event === 'KILL_CLAIM_GRANTED').length, 1);
    assert.equal(grant.toPlayerId, 'p2');
    assert.equal(grant.payload.cardUid, card.uid);
    assert.equal(grant.payload.gain, dagger ? 5 : 0);
    assert.ok(h.messages.indexOf(grant) < h.messages.indexOf(h.last('ENEMY_SYNC')));
    a.client.mpHandleCombatEvent({ ...grant, fromPlayerId: 'p3' });
    a.receive({ ...grant, payload: { ...grant.payload, combatSeed: 123 } });
    assert.ok(!a.game.deck[0].upgraded && !a.game.deck[1].ritualBonus);
    a.receive(grant);
    a.receive(grant);
    if (dagger) {
      for (const copy of [a.game.deck[1], a.c.exhaustPile[0]]) {
        assert.equal(copy.ritualBonus, 5);
        assert.equal(copy.damage, base + 5);
        assert.ok(copy.desc.includes(String(base + 5) + ' 點傷害'));
      }
    } else {
      assert.ok(a.game.deck[0].upgraded && !a.game.deck[1].upgraded);
    }
    assert.ok(!b.game.deck[0].upgraded && !b.game.deck[1].ritualBonus);
    assert.ok(!h.game.deck[0].upgraded && !h.game.deck[1].ritualBonus);
  }
  for (const hostFirst of [true, false]) {
    const h = encounter(true, 'en_caesar'), g = encounter(false, 'en_caesar');
    const card = prepareFinisher(h, 'evc_ritual_dagger');
    prepareFinisher(g, 'uni_r_bookworm');
    if (!hostFirst) g.e.hp = 60; // Guest predicts a non-lethal hit against stale HP.
    await g.client.playCard(0, 0);
    if (hostFirst) await h.client.playCard(0, 0);
    h.receive(g.last('ENEMY_DELTA'));
    assert.ok(h.e._mpKillClaimed);
    if (hostFirst) {
      assert.equal(h.game.deck[1].ritualBonus, 3);
      assert.equal(card.ritualBonus, 3);
      assert.ok(!h.last('KILL_CLAIM_GRANTED'));
    } else {
      g.receive(h.last('KILL_CLAIM_GRANTED'));
      assert.ok(g.game.deck[0].upgraded);
      assert.ok(!h.game.deck[1].ritualBonus);
    }
  }

  // Host confirms a guest's break for the entire team, including the breaker.
  {
    const h = encounter(true, 'en_caesar'), g = encounter(false, 'en_caesar');
    const ally = encounter(false, 'en_caesar'), ended = encounter(false, 'en_caesar');
    ally.mp.playerId = 'p3';
    ended.mp.playerId = 'p4';
    ended.mp.localTurnEnded = true;
    for (const p of [h, g, ally, ended]) {
      p.e.block = 5;
      p.game.relics = ['rel_cipher_wedge'];
      p.c.drawPile = [p.client.cloneCard('des_strike'), p.client.cloneCard('des_strike')];
    }
    g.client.hitEnemy(g.e, 5);
    assert.ok(!g.c.cipherWedgeUsed && !g.last('ENEMY_BLOCK_BROKEN'));
    h.receive(g.last('ENEMY_DELTA'));
    const broken = h.last('ENEMY_BLOCK_BROKEN');
    assert.equal(broken.echo, false);
    assert.equal(broken.payload.breakerId, 'p2');
    ally.client.mpHandleCombatEvent({ ...broken, fromPlayerId: 'p2' });
    ally.receive({ ...broken, payload: { ...broken.payload, combatSeed: 123 } });
    assert.ok(!ally.c.cipherWedgeUsed);
    for (const p of [g, ally, ended]) {
      p.receive(broken);
      p.receive(broken);
    }
    h.e.block = 5;
    h.receive(g.last('ENEMY_DELTA'));
    await settle();
    for (const p of [h, g, ally]) {
      assert.equal(p.c.energy, 4);
      assert.equal(p.c.hand.length, 1);
      assert.ok(p.c.cipherWedgeUsed);
    }
    assert.deepEqual([ended.c.energy, ended.c.hand.length, ended.c.nextTurnExtraEnergy, ended.c.nextTurnExtraDraw],
      [3, 0, 1, 1]);
    ally.c.cipherWedgeUsed = false;
    ally.mp.localDowned = true;
    ally.receive(broken);
    assert.ok(!ally.c.cipherWedgeUsed);
    ally.mp.localDowned = false;
    ally.c.drawLocked = true;
    ally.receive(broken);
    assert.deepEqual([ally.c.energy, ally.c.hand.length], [5, 1]);
  }
  {
    const h = encounter(true, 'en_caesar'), g = encounter(false, 'en_caesar');
    prepareFinisher(h, 'des_strike');
    h.e.hp = 30;
    h.e.block = 2;
    for (const p of [h, g]) {
      p.game.relics = ['rel_cipher_wedge'];
      p.c.drawPile = [p.client.cloneCard('des_strike')];
    }
    await h.client.playCard(0, 0);
    assert.deepEqual([h.c.energy, h.c.hand.length, h.c.pendingCardDraw], [3, 1, 0]);
    assert.equal(h.last('ENEMY_BLOCK_BROKEN').payload.breakerId, 'p1');
    g.receive(h.last('ENEMY_BLOCK_BROKEN'));
    await settle();
    assert.deepEqual([g.c.energy, g.c.hand.length], [4, 1]);
  }

  for (const wang of [true, false]) for (const survives of [true, false]) {
    const id = wang ? 'en_primordial_wang' : 'en_boss_ddos';
    const event = wang ? 'WANG_BARRAGE_RESULT' : 'CORE_BURST_RESULT';
    const h = encounter(true, id), g = encounter(false, id);
    for (const p of [h, g]) {
      if (wang) p.e.intent = { cat: 'attack', baseDamage: 1, hits: 15, wangFinalBarrage: true };
      else Object.assign(p.e, { hp: 0, coreBurstTurn: 1, coreProtocol: 10 });
      p.mp.players[0].state.alive = false;
    }
    h.mp.localDowned = true;
    h.game.hp = 0;
    g.game.hp = survives ? 20 : 2;
    const turn = h.client.mpRunHostEnemyTurnWhileDowned();
    await settle();
    assert.ok(h.mp.finalAttackWaiter && !h.dissolved && !h.last('COMBAT_END'));
    h.receive({ event, payload: { combatSeed: 891, turnNum: 0, survived: true } });
    h.receive({ event, payload: { combatSeed: 999, turnNum: 1, survived: true } });
    assert.ok(h.mp.finalAttackWaiter);
    await g.resolve();
    assert.equal(g.game.hp, survives ? (wang ? 5 : 10) : 0);
    assert.equal(g.ending, undefined);
    assert.ok(!g.c._mpCombatEnded && !g.dissolved);
    const result = g.last(event);
    assert.equal(result.toPlayerId, 'p1');
    assert.equal(result.payload.survived, survives);
    h.receive(result);
    await turn;
    assert.equal(h.mp.finalAttackWaiter, null);
    assert.ok(!h.last('ROUND_START'));
    assert.equal(!!h.last('COMBAT_END'), survives);
    assert.equal(!!h.dissolved, survives && wang);
    if (!survives) {
      assert.equal(h.last('RUN_ENDED').payload.reason, 'wipe');
      assert.strictEqual(h.ending, false);
    } else assert.ok(!h.last('RUN_ENDED'));
  }
  {
    const h = encounter(true, 'en_primordial_wang');
    h.e.intent = { cat: 'attack', hits: 15, baseDamage: 1, wangFinalBarrage: true };
    h.game.hp = 2;
    const turn = h.resolve();
    await settle();
    assert.ok(h.mp.localDowned && h.mp.finalAttackWaiter);
    h.client.mpHandleServerMessage({ type: 'PLAYER_CONNECTION', playerId: 'p2', online: false });
    await turn;
    assert.equal(h.ending, false);
    assert.ok(!h.dissolved);
  }
  {
    const h = encounter(true, 'en_boss_ddos');
    Object.assign(h.e, { hp: 0, coreBurstTurn: 1, coreProtocol: 10 });
    h.c._mpEndTurnDone = { p2: 1 };
    const turn = h.start();
    await settle();
    assert.ok(h.mp.finalAttackWaiter);
    h.receive({ event: 'CORE_BURST_RESULT', payload: { combatSeed: 891, turnNum: 1, survived: false } });
    await turn;
    assert.ok(h.last('COMBAT_END') && !h.last('ROUND_START'));
  }
  {
    const h = encounter(true, 'en_boss_ddos');
    Object.assign(h.e, { hp: 0, coreBurstTurn: 1, coreProtocol: 10 });
    h.game.hp = 0;
    h.mp.localDowned = true;
    h.mp.players.push({ playerId: 'p3', online: true, state: { alive: true } });
    const turn = h.client.mpRunHostEnemyTurnWhileDowned();
    await settle();
    h.receive({ event: 'CORE_BURST_RESULT', payload: { combatSeed: 891, turnNum: 1, survived: true } });
    assert.ok(h.mp.finalAttackWaiter, 'Still waiting for p3');
    h.client.mpHandleServerMessage({ type: 'PLAYER_STATE_UPDATE', playerId: 'p3', state: { alive: false } });
    await turn;
    assert.ok(h.last('COMBAT_END'));
  }
  {
    const h = encounter(true, 'en_hc_pickpocket'), g = encounter(false, 'en_hc_pickpocket');
    for (const p of [h,g]) {
      p.game.hp = 0;
      p.mp.localDowned = true;
      p.e.stolenGold = 6;
      p.e.intent = { cat: 'escape' };
      p.client.finishNode = () => { p.finished = true; };
    }
    const gold = g.game.gold;
    await h.client.mpRunHostEnemyTurnWhileDowned();
    g.receive(h.last('COMBAT_END'));
    assert.ok(h.finished && g.finished && !h.last('ROUND_START'));
    assert.ok(!h.game.lootState && !g.game.lootState && g.game.hp > 0);
    assert.equal(g.game.gold, gold);
  }
  // Missing results fall back to the live roster. Leaving during the wait cancels the timer.
  for (const cancelled of [false, true]) {
    const h = encounter(true, 'en_boss_ddos');
    h.game.hp = 0;
    h.mp.localDowned = true;
    Object.assign(h.e, { hp: 0, coreBurstTurn: 1, coreProtocol: 10 });
    let timeout, cleared = false;
    h.client.setTimeout = (fn, ms) => {
      if (ms === 15000) { timeout = fn; return 91; }
      return 1;
    };
    h.client.clearTimeout = id => { if (id === 91) cleared = true; };
    const turn = h.client.mpRunHostEnemyTurnWhileDowned();
    await settle();
    assert.ok(timeout && h.mp.finalAttackWaiter);
    if (cancelled) h.client.mpReturnToLobbyFromRun();
    else timeout();
    await turn;
    assert.ok(cleared && !h.mp.finalAttackWaiter);
    assert.equal(!!h.last('COMBAT_END'), !cancelled);
    assert.ok(!h.last('RUN_ENDED'));
  }
  for (const guestKill of [true, false]) {
    const h = encounter(true, 'en_hc_pickpocket'), g = encounter(false, 'en_hc_pickpocket');
    h.game.gold = 3;
    g.game.gold = 40;
    for (const p of [h, g]) {
      p.client.rollEnemyIntent(p.e);
      await p.resolve();
    }
    h.receive(g.last('ENEMY_DELTA'));
    assert.deepEqual({ ...h.e.stolenGoldByPlayer }, { p1: 3, p2: 10 });
    h.client.mpFlushEnemySync();
    g.receive(h.last('ENEMY_SYNC'));
    assert.equal(g.e.stolenGold, 10);
    assert.equal(h.e.stolenGold, 3);
    const fresh = encounter(false, 'en_hc_pickpocket');
    fresh.c.enemies = [];
    fresh.receive(h.last('ENEMY_SYNC'));
    assert.equal(fresh.c.enemies[0].stolenGold, 10);
    const killer = guestKill ? g : h;
    killer.client.hitEnemy(killer.e, 100);
    if (guestKill) h.receive(g.last('ENEMY_DELTA'));
    for (let i = 0; i < 2; i++) g.receive(h.last('ENEMY_SYNC'));
    assert.equal(h.game.gold, 3);
    assert.equal(g.game.gold, 40);
    assert.equal(g.e.stolenGold, 0);
    assert.equal(h.e.stolenGold, 0);
  }
  {
    const h = encounter(true, 'en_hc_pickpocket');
    h.mp.localDowned = true;
    h.game.hp = 0;
    h.game.gold = 99;
    h.client.rollEnemyIntent(h.e);
    await h.resolve();
    await h.resolve();
    assert.equal(h.e.stealAttempts, 2);
    assert.ok(h.e.intent.prepFlee);
    assert.equal(h.game.gold, 99);
    const g = encounter(false, 'en_hc_pickpocket');
    g.e.stolenGold = 8;
    const gold = g.game.gold;
    g.client.mpApplyRemoteEnemies([{ ...h.client.mpSerializeEnemy(h.e), hp: 0, escaped: true }]);
    assert.equal(g.game.gold, gold);
  }
  for (const artifact of [0, 1]) {
    const h = encounter(true, 'en_hc_sentinel'), g = encounter(false, 'en_hc_sentinel');
    for (const p of [h, g]) {
      p.client.rollEnemyIntent(p.e);
      Object.assign(p.e, { block: 5, artifact });
    }
    g.client.hitEnemy(g.e, 5);
    assert.equal(g.e.vuln, 0);
    assert.equal(g.e.artifact, artifact);
    assert.equal(g.messages.filter(m => m.event === 'ENEMY_DELTA').length, 1);
    h.receive(g.last('ENEMY_DELTA'));
    g.receive(h.last('ENEMY_SYNC'));
    for (const p of [h, g]) {
      assert.ok(p.e._pendulumBroken);
      assert.equal(p.e.vuln, 1 - artifact);
      assert.equal(p.e.artifact, 0);
      await p.resolve();
      assert.equal(p.e.str, 0);
      assert.equal(p.e._pendulumBroken, false);
    }
  }
  {
    const h = encounter(true, 'en_kpa'), g = encounter(false, 'en_kpa');
    for (const p of [h,g]) {
      p.e.hasImprint = true;
      p.client.onPlayerCardPlayedEnemies(p.c, {});
    }
    g.client.onPlayerCardPlayedEnemies(g.c, {});
    h.e.colossusNextTurn = 8;
    h.client.mpFlushEnemySync();
    assert.equal(h.last('ENEMY_SYNC').payload.enemies[0].imprint, 0);
    g.receive(h.last('ENEMY_SYNC'));
    assert.equal(g.e.imprint, 2);
    assert.equal(g.e.colossusNextTurn, 8);
    assert.equal(h.e.imprint, 1);
    g.c.enemies = [];
    g.receive(h.last('ENEMY_SYNC'));
    assert.equal(g.c.enemies[0].imprint, 0);
  }
  for (const [id, turn, field, normal, hard] of [
    ['hc_sentinel', 0, 'blk', 10, 13], ['hc_council_judge', 0, 'allAllyBlock', 6, 6],
    ['hc_boss_automaton', 1, 'blk', 15, 20], ['hc_boss_twin_sun', 1, 'blk', 10, 13],
    ['hc_boss_twin_moon', 0, 'allAllyBlock', 8, 11], ['lee_left', 0, 'allAllyBlock', 12, 12]
  ]) {
    const h = encounter(true, 'en_' + id), g = encounter(false, 'en_' + id);
    h.client.mpApplyPartyEnemyScaling(h.e, 2, 1, 1.5);
    for (const asc of [0, 4]) {
      h.game.ascension = asc;
      Object.assign(h.e, { turn, clockCharge: 1 });
      h.client.rollEnemyIntent(h.e);
      assert.equal(h.e.intent[field], Math.round((asc ? hard : normal) * 1.5), id);
      g.client.mpApplyRemoteEnemies(h.client.mpSerializeEnemies(h.c.enemies));
      assert.equal(g.e.mpBlockScale, 1.5);
    }
  }
  for (const guestKill of [true,false]) for (const twin of [true,false]) {
    const h = encounter(true, twin ? 'en_hc_boss_twin_sun' : 'en_hc_council_judge');
    const ally = { ...h.e, id: twin ? 'en_hc_boss_twin_moon' : 'en_hc_council_tax', uid: 'ally', mpBlockScale: 1.5 };
    h.c.enemies.push(ally);
    if (guestKill) h.receive({ event: 'ENEMY_DELTA', payload: { uid: h.e.uid, dHp: 99 } });
    else h.client.hitEnemy(h.e, 99);
    assert.equal(ally.block, twin ? 21 : 9);
  }
  {
    const h = encounter(true, 'en_hc_knight'), g = encounter(false, 'en_hc_knight');
    for (const p of [h, g]) p.client.mpApplyPartyEnemyScaling(p.e, 2, 1, 1.5);
    g.client.hitEnemy(g.e, 1, false, true);
    assert.equal(g.last('ENEMY_DELTA').payload.armorGain, 5);
    h.receive(g.last('ENEMY_DELTA'));
    assert.equal(h.e.block, 4);
    assert.equal(g.e.block, 4);
  }

  // A downed client still simulates enemy buffs, transformations and intent progression.
  for (const cat of ['attack', 'buff', 'debuff']) {
    const p = encounter(false, 'en_hc_pickpocket');
    p.game.hp = 0;
    p.mp.localDowned = true;
    p.game.relics = ['rel_rollback_index'];
    p.e.intent = { cat, poodleRoar: true, dmg: 7, weak: 1, frail: 1, vuln: 1, forcedSort: 1,
      poison: 1, stealGold: 10, status: 'st_daze', buffStr: 2, blk: 4, allAllyBlock: 3,
      specialLeeChallenger: cat === 'debuff' };
    const gold = p.game.gold;
    p.client.playLeeTransformation = async () => true;
    p.client.playLeeVoice = () => {};
    p.client.applyPlayerDebuff = p.client.injectStatusCard = p.client.showHeroEffectAnim =
      () => assert.fail('Downed player targeted by ' + cat);
    await p.resolve();
    assert.equal(p.game.gold, gold);
    assert.ok(!p.c.rollbackUsed && !p.c.nextTurnExtraEnergy && !p.c.nextTurnExtraDraw);
    if (cat !== 'attack') assert.equal(p.e.str, 2);
    if (cat === 'debuff') {
      assert.equal(p.e.block, 7);
      assert.equal(p.e.art, 'boss_final_awakened');
    }
  }
  {
    const { client, mp } = makeClient(false);
    client.showScreen('scr-combat');
    const choice = client.chooseCombatCard('選牌', [client.cloneCard('des_strike')]);
    client.showScreen('scr-combat');
    assert.ok(getEl('card-modal').classList.contains('open'));
    mp.supportTargetId = 'p1';
    getEl('mp-ally-support-pop').hidden = false;
    client.showScreen('scr-map');
    assert.equal(await choice, null);
    assert.ok(getEl('mp-ally-support-pop').hidden && !mp.supportTargetId);
    client.openCustomCardModal('選牌', [], () => assert.fail(), true);
    getEl('modal-forge-preview').innerHTML = '舊預覽';
    client.showScreen('scr-rest');
    assert.ok(!getEl('card-modal').classList.contains('open'));
    assert.equal(getEl('modal-cards').innerHTML + getEl('modal-forge-preview').innerHTML, '');
    assert.ok(vm.runInContext('!modalMandatory && !customModalContext && !resolveCombatCardChoice', client));
  }
  {
    const h = encounter(true, 'en_hc_knight'), g = encounter(false, 'en_hc_knight');
    h.game.hp = g.game.hp = 0;
    h.mp.localDowned = true;
    for (const p of [h,g]) p.mp.players.find(x => x.playerId === 'p1').state.alive = false;
    let finish, endings = 0;
    g.client.playHeroDeathAnimation = () => new Promise(resolve => { finish = resolve; });
    g.client.showEnding = () => endings++;
    const death = g.client.triggerCombatDefeat();
    const state = g.messages.findLast(m => m.type === 'PLAYER_STATE').state;
    assert.strictEqual(state.alive, false);
    h.client.mpHandleServerMessage({ type: 'PLAYER_STATE_UPDATE', playerId: 'p2', state });
    g.receive(h.last('RUN_ENDED'));
    assert.equal(endings, 1);
    finish();
    await death;
    assert.equal(endings, 1);
  }
  for (const escaped of [true, false]) {
    const g = encounter(false, 'en_hc_pickpocket');
    g.e.intent = { cat: 'escape' };
    let result;
    g.client.finishNode = () => { result = 'escaped'; };
    g.client.winCombat = () => { result = 'won'; };
    const turn = g.start();
    await settle();
    g.receive({ event: 'ENEMY_PHASE_START', payload: { turnNum: g.c.turnNum, enemies: g.client.mpSerializeEnemies(g.c.enemies) } });
    await settle();
    assert.ok(g.c.enemies[0].escaped && !result && g.mp.roundStartWaiter);
    assert.equal(getEl('btn-end-turn').dataset.waitState, 'resolving');
    g.receive({ event: 'COMBAT_END', payload: { victory: true, escaped } });
    await turn;
    assert.equal(result, escaped ? 'escaped' : 'won');
    assert.ok(!g.mp.roundStartWaiter && !getEl('btn-end-turn').dataset.waitState);
  }
  // Exercise the actual opening sequence, including paths that must never wait.
  for (const mode of ['solo', 'restore', 'host']) {
    const p = encounter(true, 'en_primordial_wang');
    p.game.isMultiplayer = mode !== 'solo';
    p.game.relics = ['rel_salt'];
    p.client.startVoidCombatFx = p.client.ensureExhaustFxCanvas = p.client.getExhaustFxSprites = () => {};
    p.client.playWangFinalBossIntro = async boss => { boss._introHidden = false; return true; };
    let openings = 0;
    p.client.applyEnemyDebuff = () => { openings++; };
    const room = p.client.createEncounterRoomData('primordial_boss');
    const opening = p.client.startCombatFromSnapshot({ ...room, combatSeed: 891,
      _mpQuietRestore: mode === 'restore', _mpBroadcastInit: mode === 'host' });
    await settle();
    if (mode === 'host') {
      assert.ok(p.last('COMBAT_INIT') && p.game.combat._mpIntroLocked && vm.runInContext('isBusy', p.client));
      assert.equal(openings, 0);
      p.receive({ event: 'COMBAT_INTRO_READY', payload: { combatSeed: 891 } });
      assert.ok(p.last('COMBAT_INTRO_START'));
    } else assert.ok(!p.mp.introWaiter && !p.last('COMBAT_INTRO_START'));
    await opening;
    assert.equal(openings, 1);
  }
  for (const hostFirst of [true, false]) {
    const h = encounter(true, 'en_primordial_wang'), g = encounter(false, 'en_primordial_wang');
    for (const p of [h,g]) p.client.mpBeginIntroSync(p.c);
    const intro = h.mp.introWaiter;
    const hostDone = hostFirst && intro.localReady();
    if (hostFirst) assert.equal(getEl('mp-intro-sync-banner').dataset.role, 'host');
    const guestDone = g.mp.introWaiter.localReady();
    assert.equal(getEl('mp-intro-sync-banner').dataset.role, 'guest');
    const ready = g.last('COMBAT_INTRO_READY');
    assert.equal(ready.toPlayerId, 'p1');
    h.receive({ ...ready, payload: { combatSeed: 123 } });
    assert.ok(!intro.ready.has('p2'));
    const damage = { event: 'ENEMY_DELTA', payload: { uid: h.e.uid, dHp: 4 } };
    h.receive(damage);
    assert.equal(h.e.hp, 60);
    h.receive(ready);
    if (!hostFirst) {
      assert.ok(!h.last('COMBAT_INTRO_START'));
      const hostReadyBroadcast = h.last('COMBAT_INTRO_READY');
      assert.equal(hostReadyBroadcast?.payload?.combatSeed, h.c.combatSeed);
      assert.equal(hostReadyBroadcast?.payload?.readyCount, 1);
      g.receive(hostReadyBroadcast);
      assert.ok(getEl('mp-intro-sync-banner').textContent.includes('1/2'));
    }
    assert.ok(await (hostDone || intro.localReady()));
    g.receive(h.last('COMBAT_INTRO_START'));
    assert.ok(await guestDone);
    assert.ok(!h.c._mpIntroLocked && !g.c._mpIntroLocked && getEl('mp-intro-sync-banner').hidden);
    h.e._introHidden = true;
    h.receive(damage);
    assert.equal(h.e.hp, 60);
    h.e._introHidden = false;
    h.receive(damage);
    assert.equal(h.e.hp, 56);
  }
  for (const reason of ['offline', 'timeout', 'round', 'ended', 'leave']) {
    const p = encounter(reason === 'offline', 'en_primordial_wang');
    p.client.showScreen('scr-combat');
    let timeout;
    p.client.setTimeout = (fn, ms) => { if (ms === 15000) timeout = fn; };
    p.client.mpBeginIntroSync(p.c);
    const done = p.mp.introWaiter.localReady();
    if (reason === 'offline') p.client.mpHandleServerMessage({ type: 'PLAYER_CONNECTION', playerId: 'p2', online: false });
    if (reason === 'timeout') timeout();
    if (reason === 'round') p.receive({ event: 'ROUND_START', payload: { turnNum: 1 } });
    if (reason === 'ended') p.receive({ event: 'RUN_ENDED', payload: { victory: false } });
    if (reason === 'leave') p.client.showScreen('scr-map');
    assert.ok(!p.mp.introWaiter && !p.c._mpIntroLocked && getEl('mp-intro-sync-banner').hidden);
    assert.equal(await done, !['ended', 'leave'].includes(reason));
  }
  {
    const h = inquisitor(true);
    h.client.mpGetLocalPlayer().name = '裁決者';
    h.boss.inquisitorCount = 23;
    h.client.onPlayerCardPlayedEnemies(h.c, {});
    assert.equal(h.c.inquisitorForceEndTurn.triggerName, '裁決者');
  }

  // A lethal enemy turn still advances the shared clock. Only revival starts the personal turn.
  for (const hostSide of [true, false]) {
    const p = encounter(hostSide, 'en_caesar');
    p.game.hp = 1;
    p.game.relics = ['rel_hourglass'];
    Object.assign(p.c, { _mpTurnInitializedFor: 1, pendingCardDraw: 0, poison: 1,
      pendingNextTurnPotions: [{ potionId: 'pot_energy' }], drawPile: [p.client.cloneCard('des_strike')] });
    const turn = p.start();
    await settle();
    if (hostSide) p.receive({ event: 'END_TURN_DONE', payload: { turnNum: 1 } });
    else {
      p.receive({ event: 'ENEMY_PHASE_START', payload: { turnNum: 1, enemies: [p.client.mpSerializeEnemy(p.e)] } });
      await settle();
      assert.ok(p.mp.roundStartWaiter);
      p.receive({ event: 'ROUND_START', payload: { turnNum: 2, enemies: [p.client.mpSerializeEnemy(p.e)] } });
    }
    await turn;
    assert.ok(p.mp.localDowned && !p.c.resolvingRound && !vm.runInContext('isBusy', p.client));
    assert.deepEqual([p.c.turnNum, p.c._mpTurnInitializedFor, p.c.poison, p.e.hp, p.c.hand.length,
      p.c.pendingNextTurnPotions.length], [2, 1, 1, 60, 0, 1]);
    await p.client.mpHandleAllySupport({ payload: { kind: 'heal', amount: 10 } });
    assert.deepEqual([p.c._mpTurnInitializedFor, p.game.hp, p.e.hp, p.c.hand.length,
      p.c.pendingNextTurnPotions.length], [2, 9, 57, 1, 0]);
  }

  // Finish the original action before, after, or during an ally's potion draw.
  for (const order of ['before', 'after', 'new-action', 'idle']) {
    const p = encounter(false, 'en_caesar');
    let finish;
    p.client.drawCardsAnimated = () => new Promise(resolve => { finish = resolve; });
    if (order !== 'idle') vm.runInContext('isBusy = true', p.client);
    const support = p.client.mpHandleAllySupport({ payload: { kind: 'potion', potionId: 'pot_swift' } });
    assert.ok(finish && vm.runInContext('isBusy', p.client));
    if (order === 'before' || order === 'new-action') vm.runInContext('isBusy = false', p.client);
    if (order === 'new-action') vm.runInContext('isBusy = true', p.client);
    finish();
    await support;
    assert.equal(vm.runInContext('isBusy', p.client), order === 'after' || order === 'new-action');
  }

  for (const lastEnemy of [false, true]) {
    const h = encounter(true, 'en_caesar');
    prepareFinisher(h, 'tdes_c_cleave');
    if (lastEnemy) h.c.enemies.pop();
    h.game.hp = 1;
    await h.client.playCard(0, 0);
    assert.equal(h.e.hp, 0);
    assert.equal(!!h.last('COMBAT_END'), lastEnemy);
    assert.equal(h.mp.localDowned, !lastEnemy);
    assert.equal(h.game.hp, lastEnemy ? Math.round(h.game.maxHp * 0.25) : 0);
  }

  // A second boss kills the guest after it reports surviving core burst.
  {
    const h = encounter(true, 'en_boss_ddos');
    Object.assign(h.e, { hp: 0, coreBurstTurn: 1, coreProtocol: 10 });
    h.c.enemies.push({ ...h.client.getEnemyTmpl('en_boss'), uid: 'other', hp: 50 });
    h.game.hp = 0;
    h.mp.localDowned = true;
    h.client.mpSyncLocalState(true);
    h.client.mpPrepareFinalAttack(h.c);
    h.receive({ event: 'CORE_BURST_RESULT', payload: { combatSeed: 891, turnNum: 1, survived: true } });
    h.client.mpHandleServerMessage({ type: 'PLAYER_STATE_UPDATE', playerId: 'p2', state: { alive: false, hp: 0 } });
    assert.ok(!h.last('RUN_ENDED') && h.c.finalAttack.results.get('p2'));
    assert.ok(await h.client.mpFinishHostEnemyPhase(h.c, vm.runInContext('actionToken', h.client)));
    assert.ok(h.last('RUN_ENDED') && !h.last('ROUND_START') && !h.last('COMBAT_END'));
    assert.equal(h.ending, false);
  }

  // Verdict bypasses TURN_READY. A fatal curse must still wait for the guest's deltas.
  {
    const h = inquisitor(true);
    h.c._mpInquisitorLocked = true;
    h.c._mpVerdictHandledTurn = 1;
    h.game.hp = 1;
    h.c.hand = [{ ...h.client.cloneCard('cur_ascenders_bane'), special: 'curse_damage' }];
    h.client.animateCurseCardTrigger = async (card, token, opts) => { opts.onApply(); return true; };
    const turn = h.start();
    await settle();
    assert.ok(h.mp.localDowned && h.mp.enemyPhaseWaiter && !h.mp.turnReadySnap);
    h.receive({ event: 'END_TURN_DONE', payload: { turnNum: 1 } });
    await turn;
    assert.equal(h.last('ENEMY_PHASE_START').payload.turnNum, 1);
    assert.equal(h.last('ROUND_START').payload.turnNum, 2);
  }

  for (const id of ['en_boss_ddos', 'en_hc_puppeteer']) {
    const g = encounter(false, id);
    g.e.hp = 1;
    g.c.aesSlots = ['sub', 'shift'];
    await g.client.triggerAesEndOfTurnNodes(vm.runInContext('actionToken', g.client));
    assert.ok(!g.e.hp && g.c.block > 0 && !g.client.allEnemiesDefeated(g.c.enemies));
    const dead = { ...g.client.mpSerializeEnemy(g.e), _splitTriggered: id === 'en_hc_puppeteer' };
    g.receive({ event: 'ENEMY_SYNC', payload: { enemies: [dead] } });
    assert.ok(g.c._mpCombatEnded, 'Host confirmation must clear the provisional death');

    const echo = encounter(false, id);
    const strike = prepareFinisher(echo, 'des_strike');
    echo.c.enemies.pop();
    strike.draw = 1;
    Object.assign(echo.c, { aesEcho: 1, aesEchoUsedThisTurn: 0,
      drawPile: [echo.client.cloneCard('des_strike'), echo.client.cloneCard('des_strike')] });
    await echo.client.playCard(0, 0);
    assert.equal(echo.c.hand.length, 2, 'Both the original and echo must draw');
    assert.ok(!echo.c._mpCombatEnded);
  }

  for (const wedge of [true, false]) {
    const h = encounter(true, 'en_caesar');
    h.game.relics = ['rel_cipher_wedge', 'rel_tl_corridor_charm'];
    h.c.drawPile = [h.client.cloneCard('cur_ascenders_bane')];
    h.e.hp = 4;
    if (wedge) {
      h.client.triggerCipherWedge(h.c, { fromAllyName: '隊友', immediateDraw: true });
      await settle();
    } else await h.client.mpHandleAllySupport({ payload: { kind: 'draw', amount: 1 } });
    assert.equal(h.e.hp, 0);
    assert.equal(h.messages.filter(m => m.event === 'COMBAT_END').length, 1);
  }

  for (const quiet of [true, false]) {
    const g = encounter(false, 'en_caesar');
    g.game.deck = [g.client.cloneCard('cur_ascenders_bane')];
    g.game.relics = ['rel_hourglass', 'rel_tl_corridor_charm'];
    g.client.startVoidCombatFx = g.client.ensureExhaustFxCanvas = g.client.getExhaustFxSprites = () => {};
    await g.client.startCombatFromSnapshot({ kind: 'enemy', enemies: [g.e], combatSeed: 891,
      _mpCanonical: true, _mpQuietRestore: quiet });
    assert.equal(g.game.combat.hand.length, 1);
    assert.equal(g.game.combat.enemies[0].hp, quiet ? 60 : 53);
    assert.equal(g.messages.filter(m => m.event === 'ENEMY_DELTA').length, quiet ? 0 : 2);
  }

  // Phase two replaces ROUND_START while a guest is still waiting on phase one.
  {
    const g = encounter(false, 'en_caesar');
    g.game.ascension = 5;
    Object.assign(g.c, { kind: 'boss', bossPhase: 1, resolvingRound: true });
    const pending = g.client.mpWaitForHostRoundStart(vm.runInContext('actionToken', g.client));
    assert.equal(getEl('btn-end-turn').dataset.waitState, 'resolving');
    let phase;
    g.client.startCombatFromSnapshot = room => { phase = room.bossPhase; };
    g.receive({ event: 'COMBAT_INIT', payload: { kind: 'boss', bossPhase: 2, combatSeed: 892, enemies: [g.e] } });
    assert.equal(phase, 2);
    assert.ok(!g.mp.roundStartWaiter && !getEl('btn-end-turn').dataset.waitState);
    assert.ok((await pending).ended);
  }

  // A faster teammate can already have ended the new turn during local draws.
  for (const hostSide of [true, false]) {
    const p = encounter(hostSide, 'en_caesar');
    p.c.turnNum = 2;
    const other = hostSide ? 'p2' : 'p1';
    p.client.drawCardsAnimated = async () => p.client.mpHandleTurnReadyUpdate({
      readyMap: { [other]: true }, readyAliveCount: 1, aliveOnlineCount: 2, allAliveReady: false });
    await p.client.beginPlayerTurn(p.c, vm.runInContext('actionToken', p.client));
    assert.ok(p.mp.turnReadyMap[other] && !p.mp.localTurnEnded);
  }

  const downedHost = makeClient(true);
  downedHost.mp.localDowned = true;
  downedHost.game.hp = 0;
  downedHost.mp.turnReadySnap = { allAliveReady: true };
  const downedTurn = downedHost.client.mpRunHostEnemyTurnWhileDowned();
  assert.ok(downedHost.mp.enemyPhaseWaiter);
  downedHost.client.mpHandleServerMessage({ type: 'PLAYER_CONNECTION', playerId: 'p2', online: false });
  assert.equal(downedHost.mp.enemyPhaseWaiter, null);
  await downedTurn;
  assert.ok(downedHost.messages.some(m => m.event === 'ENEMY_PHASE_START'));

  console.log('[OK] Multiplayer co-op combat sync (scale, ENEMY_DELTA/SYNC, TURN_READY, combat bar, revive) passed.');
})().catch(err => {
  console.error(err);
  process.exit(1);
});
