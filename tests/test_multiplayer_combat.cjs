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

  console.log('[OK] Multiplayer co-op combat sync (scale, ENEMY_DELTA/SYNC, TURN_READY, combat bar, revive) passed.');
})().catch(err => {
  console.error(err);
  process.exit(1);
});
