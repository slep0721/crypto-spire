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
