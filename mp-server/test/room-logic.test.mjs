import test from 'node:test';
import assert from 'node:assert/strict';
import { GameRoomController } from '../src/room-logic.js';
import {
  EMPTY_ROOM_TTL_MS,
  HOST_GRACE_MS,
  isValidRoomCode,
  generateRoomCode,
  normalizeRoomCode,
  sanitizeHeroId, sanitizeSettings, defaultPlayerState,
  sanitizeName
} from '../src/protocol.js';

test('RSA and Archive survive room validation', () => {
  assert.equal(sanitizeHeroId('RSA'), 'RSA');
  assert.equal(defaultPlayerState('RSA').hp, 78);
  assert.equal(sanitizeSettings({act1Variant:'archive'}).act1Variant, 'archive');
});

class MockStorage {
  constructor() {
    this.map = new Map();
    this.alarm = null;
  }
  async get(key) {
    const val = this.map.get(key);
    return val === undefined ? undefined : structuredClone(val);
  }
  async put(key, val) {
    this.map.set(key, structuredClone(val));
  }
  async delete(key) {
    this.map.delete(key);
  }
  async deleteAll() {
    this.map.clear();
    this.alarm = null;
  }
  async setAlarm(when) {
    this.alarm = when;
  }
  async deleteAlarm() {
    this.alarm = null;
  }
}

class MockSocket {
  constructor(name) {
    this.name = name;
    this.sent = [];
    this.closed = null;
    this.attachment = null;
  }
  send(data) {
    if (this.closed) throw new Error('Socket closed');
    this.sent.push(typeof data === 'string' && data.startsWith('{') ? JSON.parse(data) : data);
  }
  close(code, reason) {
    this.closed = { code, reason };
  }
  serializeAttachment(val) {
    this.attachment = structuredClone(val);
  }
  deserializeAttachment() {
    return this.attachment ? structuredClone(this.attachment) : null;
  }
  lastOfType(type) {
    for (let i = this.sent.length - 1; i >= 0; i--) {
      const m = this.sent[i];
      if (m && typeof m === 'object' && m.type === type) return m;
    }
    return null;
  }
  allOfType(type) {
    return this.sent.filter(m => m && typeof m === 'object' && m.type === type);
  }
}

function createHarness() {
  const storage = new MockStorage();
  const sockets = new Set();
  let nowMs = 1_700_000_000_000;
  let idSeq = 0;

  const makeController = () => new GameRoomController({
    storage,
    getWebSockets: () => Array.from(sockets).filter(ws => !ws.closed),
    setAlarm: (when) => storage.setAlarm(when),
    deleteAlarm: () => storage.deleteAlarm(),
    now: () => nowMs,
    makeId: () => `p${++idSeq}`,
    makeToken: () => `tok_${idSeq}_${Math.random().toString(36).slice(2, 8)}`,
    makeSeed: () => 20261224
  });

  return {
    storage,
    sockets,
    get now() { return nowMs; },
    advance(ms) { nowMs += ms; },
    makeController,
    newSocket(label) {
      const ws = new MockSocket(label);
      sockets.add(ws);
      return ws;
    }
  };
}

test('room code helpers enforce safe 4-char alphabet', () => {
  for (let i = 0; i < 50; i++) {
    const code = generateRoomCode();
    assert.equal(isValidRoomCode(code), true, `Expected valid room code: ${code}`);
    assert.equal(/[01IO]/.test(code), false);
  }
  assert.equal(normalizeRoomCode(' ab-3k '), 'AB3K');
  assert.equal(isValidRoomCode('AB0K'), false);
  assert.equal(sanitizeName('  玩家一號\n測試  ').length <= 16, true);
});

test('lobby flow: create, join up to 4, reject 5th, hero select, ready, start run', async () => {
  const h = createHarness();
  const ctrl = h.makeController();
  await ctrl.initRoom('ABCD');

  const clients = [];
  for (let i = 0; i < 4; i++) {
    const ws = h.newSocket(`c${i + 1}`);
    const res = await ctrl.handleConnect(ws, {
      roomCode: 'ABCD',
      name: `朋友${i + 1}`,
      heroId: ['DES', '3DES', 'AES', 'AES'][i]
    });
    assert.equal(res.ok, true);
    clients.push({ ws, ...res });
  }

  // First player is host.
  assert.equal(clients[0].ws.lastOfType('WELCOME').isHost, true);
  assert.equal(clients[1].ws.lastOfType('WELCOME').isHost, false);

  // 5th player rejected with ROOM_FULL (4002).
  const extra = h.newSocket('extra');
  const fullRes = await ctrl.handleConnect(extra, { roomCode: 'ABCD', name: '第五人' });
  assert.equal(fullRes.ok, false);
  assert.equal(fullRes.error, 'ROOM_FULL');
  assert.equal(extra.closed?.code, 4002);

  // Non-host cannot start run.
  await ctrl.handleMessage(clients[1].ws, JSON.stringify({ type: 'START_RUN' }));
  assert.equal(clients[1].ws.lastOfType('ERROR')?.code, 'HOST_ONLY');

  // Hero switch & ready.
  await ctrl.handleMessage(clients[1].ws, JSON.stringify({ type: 'SELECT_HERO', heroId: 'DES' }));
  await ctrl.handleMessage(clients[1].ws, JSON.stringify({ type: 'SET_READY', ready: true }));
  const roomUpd = clients[0].ws.lastOfType('ROOM_UPDATE');
  const p2 = roomUpd.players.find(p => p.playerId === clients[1].playerId);
  assert.equal(p2.heroId, 'DES');
  assert.equal(p2.ready, true);

  // Host starts run with deterministic shared seed.
  await ctrl.handleMessage(clients[0].ws, JSON.stringify({
    type: 'UPDATE_SETTINGS',
    settings: { ascension: 3, dreadMode: true, endingMode: false, act1Variant: 'human_city' }
  }));
  for (const c of clients.slice(1)) {
    await ctrl.handleMessage(c.ws, JSON.stringify({ type: 'SET_READY', ready: true }));
  }
  await ctrl.handleMessage(clients[0].ws, JSON.stringify({ type: 'START_RUN' }));
  assert.equal(clients[0].ws.lastOfType('ERROR')?.code, 'NOT_ALL_READY');
  assert.equal(ctrl.room.status, 'lobby');
  assert.equal(ctrl.room.seed, null);
  await ctrl.handleMessage(clients[0].ws, JSON.stringify({ type: 'SET_READY', ready: true }));
  await ctrl.handleMessage(clients[0].ws, JSON.stringify({ type: 'START_RUN' }));
  for (const c of clients) {
    const started = c.ws.lastOfType('RUN_STARTED');
    assert.equal(started.seed, 20261224);
    assert.equal(started.settings.ascension, 3);
    assert.equal(started.settings.act1Variant, 'human_city');
  }

  // New stranger cannot join mid-run.
  const late = h.newSocket('late');
  const lateRes = await ctrl.handleConnect(late, { roomCode: 'ABCD', name: '遲到者' });
  assert.equal(lateRes.ok, false);
  assert.equal(late.closed?.code, 4003);
});

test('start requires the solo host and every online teammate, ignoring disconnected slots', async () => {
  const h = createHarness();
  const ctrl = h.makeController();
  await ctrl.initRoom('R8NP');
  const host = h.newSocket('host');
  const guest = h.newSocket('guest');
  await ctrl.handleConnect(host, { roomCode: 'R8NP', name: 'Host' });
  const start = () => ctrl.handleMessage(host, JSON.stringify({ type: 'START_RUN' }));
  await start();
  assert.equal(host.lastOfType('ERROR').code, 'NOT_ALL_READY');
  await ctrl.handleConnect(guest, { roomCode: 'R8NP', name: 'Guest' });
  await ctrl.handleMessage(host, JSON.stringify({ type: 'SET_READY', ready: true }));
  await start();
  assert.equal(ctrl.room.status, 'lobby');
  await ctrl.handleDisconnect(guest);
  await start();
  assert.equal(ctrl.room.status, 'in_run');
  assert.ok(host.lastOfType('RUN_STARTED'));
});

test('simultaneous turn ready, dead/offline handling, combat relay, and map vote', async () => {
  const h = createHarness();
  const ctrl = h.makeController();
  await ctrl.initRoom('K7QM');

  const p1 = h.newSocket('p1');
  let p2 = h.newSocket('p2');
  const p3 = h.newSocket('p3');
  const r1 = await ctrl.handleConnect(p1, { roomCode: 'K7QM', name: 'Host', heroId: 'DES' });
  const r2 = await ctrl.handleConnect(p2, { roomCode: 'K7QM', name: 'Ally2', heroId: 'AES' });
  const r3 = await ctrl.handleConnect(p3, { roomCode: 'K7QM', name: 'Ally3', heroId: '3DES' });

  for (const ws of [p1, p2, p3]) {
    await ctrl.handleMessage(ws, JSON.stringify({ type: 'SET_READY', ready: true }));
  }
  await ctrl.handleMessage(p1, JSON.stringify({ type: 'START_RUN', seed: 999 }));

  // Map vote and host enter node.
  await ctrl.handleMessage(p2, JSON.stringify({ type: 'MAP_VOTE', nodeId: 'n_1_2' }));
  assert.equal(p1.lastOfType('MAP_VOTES_UPDATE').votes[r2.playerId], 'n_1_2');
  await ctrl.handleMessage(p1, JSON.stringify({ type: 'MAP_VOTE', nodeId: 'n_1_1' }));
  // Disconnecting clears the offline player's stale vote while keeping others intact.
  await ctrl.handleDisconnect(p2);
  const votesAfterDisc = p1.lastOfType('MAP_VOTES_UPDATE');
  assert.equal(votesAfterDisc.playerId, r2.playerId);
  assert.equal(votesAfterDisc.nodeId, null);
  assert.equal(votesAfterDisc.votes[r2.playerId], undefined);
  assert.equal(votesAfterDisc.votes[r1.playerId], 'n_1_1');
  assert.equal(ctrl.room.votes[r2.playerId], undefined);
  // Reconnect p2 before entering node so the rest of the test proceeds with 3 online players.
  const p2b = h.newSocket('p2b');
  const p2Rejoin = await ctrl.handleConnect(p2b, {
    roomCode: 'K7QM',
    playerId: r2.playerId,
    token: r2.reconnectToken
  });
  assert.equal(p2Rejoin.ok, true);
  assert.equal(p2b.lastOfType('WELCOME').room.votes[r1.playerId], 'n_1_1');
  assert.equal(p2b.lastOfType('WELCOME').room.votes[r2.playerId], undefined);
  p2 = p2b;
  await ctrl.handleMessage(p1, JSON.stringify({
    type: 'ENTER_NODE',
    nodeId: 'n_1_2',
    floor: 1,
    act: 1,
    roomKind: 'normal'
  }));
  assert.equal(p2.lastOfType('NODE_ENTERED').votesCleared, true);

  const updateLocation = async state => {
    await ctrl.handleMessage(p2, JSON.stringify({ type: 'PLAYER_STATE', state }));
    const update = p1.lastOfType('PLAYER_STATE_UPDATE');
    return [update.state.screen, update.state.nodeId];
  };
  assert.deepEqual(await updateLocation({}), ['', '']);
  const location = ['scr-shop', 'F2_node-1'];
  assert.deepEqual(await updateLocation({ screen: location[0], nodeId: location[1] }), location);
  assert.deepEqual(await updateLocation({ gold: 90 }), location);
  assert.deepEqual(await updateLocation({ screen: '<shop>', nodeId: 'a/b' }), location);
  assert.deepEqual(await updateLocation({ screen: 'a'.repeat(33), nodeId: 'b'.repeat(41) }), location);
  assert.deepEqual(await updateLocation({ screen: 1, nodeId: {} }), location);
  assert.deepEqual(await updateLocation({ screen: '', nodeId: '' }), ['', '']);

  // Player 3 is knocked out (alive: false) — only alive online players block End Turn.
  await ctrl.handleMessage(p3, JSON.stringify({
    type: 'PLAYER_STATE',
    state: { hp: 0, maxHp: 78, block: 0, alive: false }
  }));
  await ctrl.handleMessage(p1, JSON.stringify({ type: 'TURN_READY', ready: true }));
  assert.equal(p1.lastOfType('TURN_READY_UPDATE').allAliveReady, false);

  await ctrl.handleMessage(p2, JSON.stringify({ type: 'TURN_READY', ready: true }));
  const allReady = p1.lastOfType('TURN_READY_UPDATE');
  assert.equal(allReady.allAliveReady, true);
  assert.equal(allReady.aliveOnlineCount, 2);
  assert.equal(allReady.readyAliveCount, 2);

  // Unicast ENEMY_ACTION to host only (p3 should NOT receive it).
  const p3CombatBefore = p3.allOfType('COMBAT_EVENT').length;
  await ctrl.handleMessage(p2, JSON.stringify({
    type: 'COMBAT_RELAY',
    toPlayerId: r1.playerId,
    event: 'ENEMY_ACTION',
    payload: { targetIdx: 0, damage: 18 }
  }));
  assert.equal(p1.lastOfType('COMBAT_EVENT').event, 'ENEMY_ACTION');
  assert.equal(p3.allOfType('COMBAT_EVENT').length, p3CombatBefore);

  const phase = { type: 'COMBAT_RELAY', event: 'ENEMY_PHASE_START', payload: { turnNum: 1, enemies: [] } };
  await ctrl.handleMessage(p2, JSON.stringify(phase));
  assert.equal(p2.lastOfType('ERROR').code, 'HOST_ONLY');
  await ctrl.handleMessage(p2, JSON.stringify({
    type: 'COMBAT_RELAY', event: 'END_TURN_DONE', toPlayerId: r1.playerId, payload: { turnNum: 1 }
  }));
  assert.equal(p1.lastOfType('COMBAT_EVENT').event, 'END_TURN_DONE');
  assert.equal(p3.allOfType('COMBAT_EVENT').length, p3CombatBefore);
  await ctrl.handleMessage(p1, JSON.stringify(phase));
  assert.equal(p2.lastOfType('COMBAT_EVENT').event, 'ENEMY_PHASE_START');

  const verdict = { type: 'COMBAT_RELAY', event: 'INQUISITOR_VERDICT', echo: false,
    payload: { turnNum: 1, uid: 'inq', limit: 36, partyCount: 3, enemies: [] } };
  const before = p1.allOfType('COMBAT_EVENT').length;
  await ctrl.handleMessage(p2, JSON.stringify(verdict));
  assert.equal(p2.lastOfType('ERROR').code, 'FORBIDDEN');
  assert.equal(p1.allOfType('COMBAT_EVENT').length, before);
  await ctrl.handleMessage(p1, JSON.stringify(verdict));
  assert.equal(p1.allOfType('COMBAT_EVENT').length, before);
  assert.equal(p2.lastOfType('COMBAT_EVENT').event, verdict.event);
  assert.deepEqual(p3.lastOfType('COMBAT_EVENT').payload, verdict.payload);

  for (const event of ['KILL_CLAIM_GRANTED', 'ENEMY_BLOCK_BROKEN']) {
    const forged = { type: 'COMBAT_RELAY', event, payload: { combatSeed: 891, uid: 'test' } };
    if (event === 'KILL_CLAIM_GRANTED') forged.toPlayerId = r1.playerId;
    const errors = p2.allOfType('ERROR').length;
    const received = p3.allOfType('COMBAT_EVENT').length;
    await ctrl.handleMessage(p2, JSON.stringify(forged));
    assert.equal(p2.allOfType('ERROR').length, errors + 1);
    assert.equal(p2.lastOfType('ERROR').code, 'HOST_ONLY');
    assert.equal(p1.allOfType('COMBAT_EVENT').length, before);
    assert.equal(p3.allOfType('COMBAT_EVENT').length, received);
  }

  // Broadcast ROUND_START resets turnReady flags automatically.
  await ctrl.handleMessage(p1, JSON.stringify({
    type: 'COMBAT_RELAY',
    event: 'ROUND_START',
    payload: { round: 2 },
    echo: true
  }));
  assert.equal(p2.lastOfType('COMBAT_EVENT').event, 'ROUND_START');
  assert.equal(p1.lastOfType('COMBAT_EVENT').seq, 5);

  // Plain-text ping fallback.
  await ctrl.handleMessage(p2, 'ping');
  assert.equal(p2.sent[p2.sent.length - 1], 'pong');

  // Emote broadcasts to everyone.
  await ctrl.handleMessage(p2, JSON.stringify({ type: 'EMOTE', emoteId: 'vuln', text: '我先上易傷！' }));
  assert.equal(p1.lastOfType('EMOTE_EVENT').text, '我先上易傷！');
});

test('hibernation wake-up and reconnect token preserve room state and host snapshot', async () => {
  const h = createHarness();
  let ctrl = h.makeController();
  await ctrl.initRoom('W4TZ');

  const p1 = h.newSocket('p1');
  const p2 = h.newSocket('p2');
  const r1 = await ctrl.handleConnect(p1, { roomCode: 'W4TZ', name: '房主', heroId: 'AES' });
  const r2 = await ctrl.handleConnect(p2, { roomCode: 'W4TZ', name: '夥伴', heroId: 'DES' });

  for (const ws of [p1, p2]) {
    await ctrl.handleMessage(ws, JSON.stringify({ type: 'SET_READY', ready: true }));
  }
  await ctrl.handleMessage(p1, JSON.stringify({ type: 'START_RUN', seed: 4242 }));
  await ctrl.handleMessage(p1, JSON.stringify({
    type: 'HOST_SNAPSHOT',
    snapshot: { floor: 5, enemies: [{ id: 'en_boss', hp: 310 }] }
  }));
  assert.equal(p1.lastOfType('HOST_SNAPSHOT_ACK').savedAt, h.now);

  // Simulate Durable Object hibernation: destroy in-memory controller instance.
  ctrl = h.makeController();

  // P2 drops and reconnects using token after hibernation wake.
  p2.close(1006, 'Network drop');
  await ctrl.handleDisconnect(p2);

  const p2New = h.newSocket('p2-rejoin');
  const rejoin = await ctrl.handleConnect(p2New, {
    roomCode: 'W4TZ',
    playerId: r2.playerId,
    token: r2.reconnectToken
  });
  assert.equal(rejoin.ok, true);
  assert.equal(rejoin.isRejoin, true);
  const welcome = p2New.lastOfType('WELCOME');
  assert.equal(welcome.room.seed, 4242);
  assert.equal(welcome.hostSnapshot.data.floor, 5);
  assert.equal(welcome.players.length, 2);
  assert.equal(welcome.players.find(p => p.playerId === r2.playerId).online, true);

  // A dropped host can return during the grace period.
  p1.close(1006, 'Wifi drop');
  await ctrl.handleDisconnect(p1);
  assert.equal(ctrl.room.pendingHostMigrationAt, h.now + HOST_GRACE_MS);
  await ctrl.handleMessage(p2New, JSON.stringify({ type: 'TURN_READY', ready: true }));
  assert.equal(p2New.lastOfType('TURN_READY_UPDATE').allAliveReady, false);
  h.advance(1000);
  const hostAgain = h.newSocket('host-rejoin');
  await ctrl.handleConnect(hostAgain, { roomCode: 'W4TZ', playerId: r1.playerId, token: r1.reconnectToken });
  assert.equal(ctrl.room.pendingHostMigrationAt, null);
  assert.equal(hostAgain.lastOfType('TURN_READY_UPDATE').readyMap[r2.playerId], true);
  hostAgain.close(1006, 'Wifi drop');
  await ctrl.handleDisconnect(hostAgain);

  h.advance(HOST_GRACE_MS + 100);
  ctrl = h.makeController(); // another hibernation wake before alarm
  await ctrl.handleAlarm();

  const change = p2New.lastOfType('HOST_CHANGED');
  assert.equal(change.reason, 'timeout');
  assert.equal(change.newHostId, r2.playerId);
  assert.equal(change.oldHostId, r1.playerId);
  assert.equal(change.hostSnapshot.data.floor, 5);
  assert.equal(change.room.pendingHostMigrationAt, null);
  assert.equal(p2New.attachment.isHost, true);
  assert.equal(p2New.lastOfType('TURN_READY_UPDATE').allAliveReady, true);
  assert.equal((await h.storage.get('room')).hostId, r2.playerId);
  const old = h.newSocket('old');
  await ctrl.handleConnect(old, { roomCode: 'W4TZ', playerId: r1.playerId, token: r1.reconnectToken });
  assert.equal(old.lastOfType('WELCOME').isHost, false);
  await ctrl.handleMessage(old, JSON.stringify({ type: 'RESET_TURN_READY' }));
  assert.equal(old.lastOfType('ERROR').code, 'HOST_ONLY');
});

test('replacement sockets, guest readiness and resume heroes survive reconnects', async () => {
  const h = createHarness();
  const ctrl = h.makeController();
  await ctrl.initRoom('K7QM');
  const host = h.newSocket('host'), guest = h.newSocket('guest');
  const send = (ws, msg) => ctrl.handleMessage(ws, JSON.stringify(msg));
  await ctrl.handleConnect(host, { roomCode: 'K7QM' });
  const { playerId, reconnectToken: token } = await ctrl.handleConnect(guest, { roomCode: 'K7QM' });
  for (const ws of [host, guest]) await send(ws, { type: 'SET_READY', ready: true });
  await send(host, { type: 'START_RUN', resumeHeroes: { p1: 'AES' } });
  assert.equal(host.lastOfType('ERROR').code, 'ROSTER_CHANGED');
  assert.equal(ctrl.room.status, 'lobby');
  await send(host, { type: 'START_RUN', resumeHeroes: { p1: 'AES', p2: '3DES' } });
  assert.deepEqual(guest.lastOfType('RUN_STARTED').players.map(p => p.heroId), ['AES', '3DES']);

  // Keep the replaced socket visible until the close handshake completes.
  guest.close = () => {};
  const next = h.newSocket('replacement');
  const reconnect = ws => ctrl.handleConnect(ws, { roomCode: 'K7QM', playerId, token });
  await reconnect(next);
  await ctrl.handleDisconnect(guest);
  await send(host, { type: 'COMBAT_RELAY', event: 'ALLY_SUPPORT', toPlayerId: playerId });
  assert.equal(next.lastOfType('COMBAT_EVENT').event, 'ALLY_SUPPORT');
  assert.equal(guest.lastOfType('COMBAT_EVENT'), null);
  await send(next, { type: 'TURN_READY', ready: true });
  next.close(1006);
  await ctrl.handleDisconnect(next);
  assert.equal(ctrl.room.players[playerId].online, false);
  assert.equal(ctrl.room.players[playerId].state.turnReady, false);
  assert.equal(host.lastOfType('TURN_READY_UPDATE').readyMap[playerId], false);
  const back = h.newSocket('back');
  await reconnect(back);
  assert.equal(host.lastOfType('TURN_READY_UPDATE').aliveOnlineCount, 2);
  assert.equal(back.lastOfType('TURN_READY_UPDATE').readyMap[playerId], false);
  await send(back, { type: 'PLAYER_STATE', state: { alive: false } });
  await send(back, { type: 'TURN_READY', ready: true });
  assert.equal(ctrl.room.players[playerId].state.turnReady, false);
});

test('unoccupied room expires on the empty room TTL', async () => {
  const h = createHarness();
  const ctrl = h.makeController();
  await ctrl.initRoom('R8NP');
  h.advance(EMPTY_ROOM_TTL_MS + 1000);
  await ctrl.handleAlarm();
  assert.equal(await h.storage.get('room'), undefined);
});

test('event votes use sender identity and only the host can decide or sync a ballot', async () => {
  const h = createHarness();
  const ctrl = h.makeController();
  await ctrl.initRoom('R8NP');
  const host = h.newSocket('host'), guest = h.newSocket('guest');
  const a = await ctrl.handleConnect(host, { roomCode: 'R8NP', name: 'A' });
  const b = await ctrl.handleConnect(guest, { roomCode: 'R8NP', name: 'B' });
  const payload = { nodeId: 'n1', eventId: 'ev_royal_bath', voteRound: 1, action: 'leave' };
  const send = (ws, event) => ctrl.handleMessage(ws, JSON.stringify({
    type: 'ROOM_EVENT_RELAY', event, payload, fromPlayerId: a.playerId
  }));
  for (const event of ['EVENT_VOTE', 'EVENT_VOTE_REQUEST']) {
    await send(guest, event);
    assert.equal(host.lastOfType('ROOM_EVENT').fromPlayerId, b.playerId);
    assert.equal(host.lastOfType('ROOM_EVENT').event, event);
    assert.deepEqual(host.lastOfType('ROOM_EVENT').payload, payload);
  }
  for (const event of ['EVENT_DECISION', 'EVENT_VOTE_STATE']) {
    await send(guest, event);
    assert.equal(guest.lastOfType('ERROR').code, 'HOST_ONLY');
    assert.equal(host.lastOfType('ROOM_EVENT').event, 'EVENT_VOTE_REQUEST');
    await send(host, event);
    assert.equal(guest.lastOfType('ROOM_EVENT').event, event);
  }
});

test('ALLY_SUPPORT reaches every other player once per play, including Echo', async () => {
  const h = createHarness();
  const ctrl = h.makeController();
  await ctrl.initRoom('R8NP');
  const party = ['A', 'B', 'C', 'D'].map(name => h.newSocket(name));
  for (const ws of party) await ctrl.handleConnect(ws, { roomCode: 'R8NP', name: ws.name });
  const payload = { combatSeed: 781, mpAttempt: 2, turnNum: 3, kind: 'batch', cardName: '量子糾纏', energy: 2, draw: 2 };
  for (const sender of [party[0], party[1]]) {
    for (let i = 0; i < 2; i++) {
      await ctrl.handleMessage(sender, JSON.stringify({ type: 'COMBAT_RELAY', event: 'ALLY_SUPPORT', echo: false, payload }));
    }
    for (const ws of party) {
      const events = ws.allOfType('COMBAT_EVENT').filter(m => m.fromPlayerId === sender.attachment.playerId);
      assert.equal(events.length, ws === sender ? 0 : 2);
      for (const msg of events) {
        assert.equal(msg.event, 'ALLY_SUPPORT');
        assert.deepEqual(msg.payload, payload);
      }
    }
  }
});

for (const size of [2, 3]) {
  test(`ALLY_SUPPORT preserves readiness until a recipient cancels in a ${size}-player run`, async () => {
    const h = createHarness();
    const ctrl = h.makeController();
    await ctrl.initRoom('R8NP');
    const party = ['A', 'B', 'C'].slice(0, size).map(name => h.newSocket(name));
    const [caster, recipient] = party;
    const send = (ws, msg) => ctrl.handleMessage(ws, JSON.stringify(msg));
    const ready = (ws, value = true) => send(ws, { type: 'TURN_READY', ready: value });
    for (const ws of party) {
      await ctrl.handleConnect(ws, { roomCode: 'R8NP', name: ws.name });
      await send(ws, { type: 'SET_READY', ready: true });
    }
    await send(caster, { type: 'START_RUN', seed: 99 });
    for (const ws of party.slice(1)) await ready(ws);
    assert.equal(caster.lastOfType('TURN_READY_UPDATE').readyAliveCount, size - 1);
    const card = { type: 'COMBAT_RELAY', event: 'ALLY_SUPPORT', echo: false,
      payload: { kind: 'batch', cardName: '量子糾纏', energy: 2, draw: 2, turnNum: 1 } };
    for (const ws of party) ws.sent.length = 0;
    await send(caster, card);
    const saved = await h.storage.get('room');
    for (const ws of party) {
      const id = ws.attachment.playerId;
      assert.equal(saved.players[id].state.turnReady, ws !== caster);
      assert.equal(ws.allOfType('TURN_READY_UPDATE').length, 0);
      assert.deepEqual(ws.allOfType('COMBAT_EVENT').map(m => m.event), ws === caster ? [] : ['ALLY_SUPPORT']);
    }
    await ready(recipient, false);
    assert.equal(caster.lastOfType('TURN_READY_UPDATE').readyMap[recipient.attachment.playerId], false);
    await ready(caster);
    const waiting = caster.lastOfType('TURN_READY_UPDATE');
    assert.equal(waiting.readyAliveCount, size - 1);
    assert.equal(waiting.allAliveReady, false);
    await ready(recipient);
    assert.equal(caster.lastOfType('TURN_READY_UPDATE').allAliveReady, true);
  });
}

test('targeted potions and repeated card support preserve readiness for everyone', async () => {
  const h = createHarness();
  const ctrl = h.makeController();
  await ctrl.initRoom('R8NP');
  const [host, caster, other] = ['A', 'B', 'C'].map(name => h.newSocket(name));
  const send = (ws, msg) => ctrl.handleMessage(ws, JSON.stringify(msg));
  for (const ws of [host, caster, other]) {
    await ctrl.handleConnect(ws, { roomCode: 'R8NP', name: ws.name });
    await send(ws, { type: 'SET_READY', ready: true });
  }
  await send(host, { type: 'START_RUN', seed: 99 });
  for (const ws of [host, other]) await send(ws, { type: 'TURN_READY', ready: true });
  const support = payload => send(caster, { type: 'COMBAT_RELAY', event: 'ALLY_SUPPORT',
    toPlayerId: host.attachment.playerId, payload });
  for (const ws of [host, caster, other]) ws.sent.length = 0;
  await support({ kind: 'potion', potionId: 'pot_energy' });
  await support({ kind: 'batch', block: 8 });
  await support({ kind: 'batch', block: 8 });
  assert.deepEqual(host.allOfType('COMBAT_EVENT').map(m => m.payload.kind), ['potion', 'batch', 'batch']);
  assert.equal(host.allOfType('TURN_READY_UPDATE').length, 0);
  assert.equal(other.sent.length, 0);
  assert.equal(caster.sent.length, 0);
  assert.deepEqual(ctrl.computeTurnReadySnapshot().readyMap, {
    [host.attachment.playerId]: true, [caster.attachment.playerId]: false, [other.attachment.playerId]: true
  });
  await send(caster, { type: 'TURN_READY', ready: true });
  assert.equal(host.lastOfType('TURN_READY_UPDATE').allAliveReady, true);
});

test('kick removes a member and host LEAVE transfers the room to the lowest online slot', async () => {
  const h = createHarness();
  const ctrl = h.makeController();
  await ctrl.initRoom('R8NP');

  const p1 = h.newSocket('p1');
  let p2 = h.newSocket('p2');
  const p3 = h.newSocket('p3');
  const r1 = await ctrl.handleConnect(p1, { roomCode: 'R8NP', name: 'A' });
  const r2 = await ctrl.handleConnect(p2, { roomCode: 'R8NP', name: 'B' });
  const r3 = await ctrl.handleConnect(p3, { roomCode: 'R8NP', name: 'C' });

  // Host kicks P3.
  await ctrl.handleMessage(p1, JSON.stringify({ type: 'KICK', targetPlayerId: r3.playerId }));
  assert.equal(p3.lastOfType('KICKED')?.type, 'KICKED');
  assert.equal(p3.closed?.code, 4005);
  assert.equal(ctrl.room.playerOrder.length, 2);

  const intro = { type: 'COMBAT_RELAY', event: 'COMBAT_INTRO_START', payload: { combatSeed: 42, mpAttempt: 1 } };
  await ctrl.handleMessage(p2, JSON.stringify(intro));
  assert.equal(p2.lastOfType('ERROR').code, 'HOST_ONLY');
  assert.notEqual(p1.lastOfType('COMBAT_EVENT')?.event, intro.event);
  await ctrl.handleMessage(p2, JSON.stringify({ ...intro, event: 'COMBAT_INTRO_READY', toPlayerId: r1.playerId }));
  assert.equal(p1.lastOfType('COMBAT_EVENT').event, 'COMBAT_INTRO_READY');
  await ctrl.handleMessage(p1, JSON.stringify(intro));
  assert.equal(p2.lastOfType('COMBAT_EVENT').event, intro.event);
  assert.deepEqual(p2.lastOfType('COMBAT_EVENT').payload, intro.payload);

  await ctrl.handleMessage(p2, JSON.stringify({ type: 'COMBAT_RELAY', event: 'ROUND_START' }));
  assert.equal(p2.lastOfType('ERROR').code, 'HOST_ONLY');
  await ctrl.handleMessage(p1, JSON.stringify({ type: 'LEAVE' }));
  const change = p2.lastOfType('HOST_CHANGED');
  assert.equal(change.reason, 'left');
  assert.equal(change.newHostName, 'B');
  assert.equal(change.players.length, 1);
  assert.equal(change.players[0].isHost, true);
  assert.equal(p2.lastOfType('ROOM_UPDATE').room.hostId, r2.playerId);
  assert.equal(p1.attachment.isHost, false);
  assert.equal(p2.attachment.isHost, true);
  await ctrl.handleMessage(p2, JSON.stringify({ type: 'UPDATE_SETTINGS', settings: { ascension: 3 } }));
  assert.equal(ctrl.room.settings.ascension, 3);
  await ctrl.handleMessage(p2, JSON.stringify({ type: 'LEAVE' }));
  assert.equal(await h.storage.get('room'), undefined);
});

test('PLAYER_STATE alive change during in_run re-evaluates TURN_READY_UPDATE', async () => {
  const h = createHarness();
  const ctrl = h.makeController();
  await ctrl.initRoom('D2K9');

  const p1 = h.newSocket('p1');
  const p2 = h.newSocket('p2');
  await ctrl.handleConnect(p1, { roomCode: 'D2K9', name: 'Host' });
  await ctrl.handleConnect(p2, { roomCode: 'D2K9', name: 'Ally' });
  for (const ws of [p1, p2]) {
    await ctrl.handleMessage(ws, JSON.stringify({ type: 'SET_READY', ready: true }));
  }
  await ctrl.handleMessage(p1, JSON.stringify({ type: 'START_RUN', seed: 99 }));
  await ctrl.handleMessage(p1, JSON.stringify({ type: 'TURN_READY', ready: true }));
  assert.equal(p1.lastOfType('TURN_READY_UPDATE').allAliveReady, false);

  await ctrl.handleMessage(p2, JSON.stringify({
    type: 'PLAYER_STATE',
    state: { hp: 0, maxHp: 80, alive: false, turnReady: false }
  }));
  const update = p1.lastOfType('TURN_READY_UPDATE');
  assert.equal(update.aliveOnlineCount, 1);
  assert.equal(update.readyAliveCount, 1);
  assert.equal(update.allAliveReady, true);
});


test('migration skips offline slots, prefers a reused lower slot and closes when nobody is online', async () => {
  const h = createHarness(), c = h.makeController();
  await c.initRoom('ABCD');
  const join = async name => {
    const ws = h.newSocket(name);
    await c.handleConnect(ws, { roomCode: 'ABCD', name });
    return ws;
  };
  const a = await join('A'), b = await join('B'), d = await join('D'), e = await join('E');
  const leave = ws => c.handleMessage(ws, JSON.stringify({ type: 'LEAVE' }));
  await leave(d);
  const f = await join('F');
  b.close(1006);
  await c.handleDisconnect(b);
  await leave(a);
  assert.equal(e.lastOfType('HOST_CHANGED').newHostName, 'F');
  for (const ws of [e, f]) { ws.close(1006); await c.handleDisconnect(ws); }
  h.advance(HOST_GRACE_MS);
  await c.handleAlarm();
  assert.equal(await h.storage.get('room'), undefined);
});

test('PLAYER_STATE validates compact inspector data and counters and rejects oversized messages', async () => {
  const h = createHarness(), c = h.makeController();
  await c.initRoom('ABCD');
  const ws = h.newSocket('A');
  const { playerId } = await c.handleConnect(ws, { roomCode: 'ABCD' });
  const send = state => c.handleMessage(ws, JSON.stringify({ type: 'PLAYER_STATE', state }));
  const stats = { damageDealt: 120, blockGained: 0, downedCount: 0, kills: 1, cardsPlayed: 4, supportCount: 2 };
  const data = { handIds: ['attack+'], handCosts: [0], relicIds: ['rel_a'], deckIds: ['a', 'b+'], drawCount: 4,
    discardCount: 0, exhaustCount: 1, runStats: stats };
  await send(data);
  await send({ handIds: [1], handCosts: ['0'], relicIds: ['x+'], deckIds: Array(161).fill('a'),
    drawCount: -1, discardCount: '20', exhaustCount: 1000, runStats: { ...stats, kills: -1 } });
  await send({ handIds: ['a'.repeat(41)], relicIds: Array(65).fill('r'), deckIds: ['<div>'] });
  await send({ handIds: Array(21).fill('a') });
  for (const [key, v] of Object.entries(data)) assert.deepEqual(c.room.players[playerId].state[key], v);
  await send({ handIds: ['attack'], handCosts: [100] });
  assert.equal(c.room.players[playerId].state.handCosts, undefined);
  const full = { handIds: Array(20).fill('a'.repeat(40) + '+'), handCosts: Array(20).fill(99),
    relicIds: Array(64).fill('r'.repeat(40)), deckIds: Array(160).fill('b'.repeat(40) + '+') };
  await send(full);
  assert.equal(c.room.players[playerId].state.deckIds.length, 160);
  assert.ok(Buffer.byteLength(JSON.stringify(Array(4).fill(c.serializePlayers()[0]))) < 64 * 1024);
  await send({ deckIds: ['測'.repeat(23000)] });
  assert.equal(ws.lastOfType('ERROR').code, 'PAYLOAD_TOO_LARGE');
});
