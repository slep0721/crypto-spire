'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'crypto_spire.html'), 'utf8');

// Structural checks
for (const token of [
  'id="mp-reconnect-banner"',
  'id="mp-save-banner"',
  'id="mp-room-name-input"',
  'id="mp-save-lobby-banner"',
  'id="mp-setting-dread"',
  'id="mp-setting-ending"',
  'id="mp-ally-support-pop"',
  'id="mp-rest-ally-panel"',
  'id="mp-chest-panel"',
  'id="end-btn-mp-lobby"',
  'id="end-btn-solo-replay"'
]) {
  assert.ok(html.includes(token), `Missing expected co-op element: ${token}`);
}

const scriptMatch = html.match(/<script>\r?\n([\s\S]*?)\r?\n<\/script>/);
assert.ok(scriptMatch, 'Inline <script> missing');

function makeSandbox() {
  const els = new Map();
  const makeEl = (id = '') => {
    const classes = new Set();
    const el = {
      id,
      tagName: 'DIV',
      dataset: {},
      style: { setProperty() {}, removeProperty() {}, display: '' },
      className: '',
      get innerHTML() { return this._html || ''; },
      set innerHTML(value) { this._html = value; this.children.length = 0; },
      textContent: '',
      value: '',
      checked: false,
      hidden: false,
      disabled: false,
      isConnected: true,
      offsetWidth: 0,
      children: [],
      attributes: {},
      classList: {
        add(...xs) { xs.forEach(x => classes.add(x)); },
        remove(...xs) { xs.forEach(x => classes.delete(x)); },
        toggle(x, force) {
          const next = force === undefined ? !classes.has(x) : !!force;
          if (next) classes.add(x); else classes.delete(x);
          return next;
        },
        contains(x) { return classes.has(x); }
      },
      setAttribute(k, v) { el.attributes[k] = String(v); },
      getAttribute(k) { return el.attributes[k] ?? null; },
      removeAttribute(k) { delete el.attributes[k]; },
      appendChild(c) { el.children.push(c); return c; },
      insertBefore(child, ref) {
        if (child === ref) return child;
        const old = el.children.indexOf(child);
        if (old >= 0) el.children.splice(old, 1);
        el.children.splice(ref ? el.children.indexOf(ref) : el.children.length, 0, child);
        return child;
      },
      append(...children) { el.children.push(...children); },
      replaceChildren(...children) { el.children = children; },
      remove() {},
      querySelector(sel) {
        if (sel === '.end-turn-txt') return el._txt || (el._txt = makeEl(id + '-txt'));
        if (sel === '.mp-vote-pins') return el.children.find(c => c.className === 'mp-vote-pins') || null;
        return null;
      },
      querySelectorAll() { return []; },
      addEventListener() {},
      removeEventListener() {},
      getBoundingClientRect() { return { left: 0, top: 0, width: 120, height: 100, right: 120, bottom: 100 }; },
      closest() { return null; }
    };
    return el;
  };
  const getEl = (id) => {
    if (!els.has(id)) els.set(id, makeEl(id));
    return els.get(id);
  };
  const makeStore = () => {
    const map = new Map();
    return {
      getItem: (k) => map.has(k) ? map.get(k) : null,
      setItem: (k, v) => map.set(k, String(v)),
      removeItem: (k) => map.delete(k)
    };
  };
  const ls = makeStore();
  const ss = makeStore();
  const sent = [];
  const toasts = [];
  class MockAudio {
    constructor() { this.volume = 1; this.loop = false; this.paused = true; }
    play() { return Promise.resolve(); }
    pause() {}
    load() {}
    addEventListener() {}
    removeEventListener() {}
  }
  let timeoutId = 0;
  const timeouts = new Map();
  const sandbox = {
    console, Math, Date, JSON, Array, Object, String, Number, Boolean, RegExp, Map, Set, Promise, Error, URL, URLSearchParams,
    parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
    performance: { now: () => Date.now() },
    TextEncoder,
    setTimeout: (fn, delay) => { const id = ++timeoutId; timeouts.set(id, { fn, delay }); return id; },
    clearTimeout: (id) => timeouts.delete(id), setInterval: () => 1, clearInterval: () => {},
    requestAnimationFrame: () => 1, cancelAnimationFrame: () => {},
    localStorage: ls, sessionStorage: ss,
    Audio: MockAudio,
    navigator: { userAgent: 'node-test', clipboard: { writeText: () => Promise.resolve() } },
    location: { href: 'https://slep0721.github.io/crypto-spire/', protocol: 'https:', search: '' },
    window: null,
    document: {
      hidden: false, activeElement: null,
      body: makeEl('body'), documentElement: makeEl('html'),
      fonts: { ready: Promise.resolve() },
      getElementById: getEl,
      createElement: (tag) => Object.assign(makeEl(), { tagName: tag.toUpperCase() }),
      createElementNS: (_ns, tag) => Object.assign(makeEl(), { tagName: tag.toUpperCase() }),
      createDocumentFragment: () => makeEl('frag'),
      querySelector: sel => sel === '.shop-leave-ribbon' ? getEl(sel) : null,
      querySelectorAll: () => [],
      addEventListener() {}, removeEventListener() {}
    },
    innerWidth: 1280, innerHeight: 720
  };
  sandbox.window = sandbox;
  sandbox.window.addEventListener = () => {};
  sandbox.window.removeEventListener = () => {};
  sandbox.window.matchMedia = () => ({ matches: false, addEventListener() {} });
  vm.createContext(sandbox);
  const script = scriptMatch[1].replace(/const sleep = .*?;/, 'const sleep = async () => {};')
    .replace('const animSleep =', 'var animSleep ='); // allow pausing individual draw frames
  vm.runInContext(script, sandbox, { filename: 'crypto_spire.html' });
  sandbox.ensureExhaustFxCanvas = () => {};
  sandbox.getExhaustFxSprites = () => {};
  const origToast = sandbox.showFsToast;
  sandbox.showFsToast = (msg) => { toasts.push(msg); if (typeof origToast === 'function') origToast(msg); };
  const ref = vm.runInContext(`({
    MP, SAVE_KEY, MP_SESSION_KEY, MP_SAVE_KEY,
    getG: () => G, setG: (v) => { G = v; },
    getScreen: () => currentScreenId,
    setBusy: (v) => { isBusy = v; },
    getToken: () => actionToken
  })`, sandbox);
  const setup = (isHost, extraPlayers = null) => {
    sent.length = 0;
    toasts.length = 0;
    ref.MP.roomCode = 'M7KP';
    ref.MP.connected = true;
    ref.MP.isHost = isHost;
    ref.MP.playerId = isHost ? 'p1' : 'p2';
    ref.MP.localName = isHost ? '房主甲' : '隊友乙';
    ref.MP.reconnectToken = isHost ? 'tok1' : 'tok2';
    ref.MP.room = { roomCode: 'M7KP', status: 'in_run', hostId: 'p1', maxPlayers: 4, settings: { ascension: 0, dreadMode: false, endingMode: false, act1Variant: 'corridor' } };
    ref.MP.players = extraPlayers || [
      { playerId: 'p1', slot: 0, name: '房主甲', heroId: 'DES', isHost: true, online: true, ready: false, state: { hp: 80, maxHp: 80, block: 0, alive: true } },
      { playerId: 'p2', slot: 1, name: '隊友乙', heroId: 'AES', isHost: false, online: true, ready: false, state: { hp: 76, maxHp: 76, block: 0, alive: true } }
    ];
    ref.MP.turnReadyMap = {};
    ref.MP.localTurnEnded = false;
    ref.MP.localDowned = false;
    ref.MP.ws = { readyState: 1, send: (s) => sent.push(JSON.parse(s)), close() {} };
  };
  const runTimeouts = (delay) => {
    for (const [id, timer] of [...timeouts]) {
      if (timer.delay === delay && timeouts.delete(id)) timer.fn();
    }
  };
  return { sandbox, ref, ls, ss, getEl, sent, toasts, setup, runTimeouts };
}

function startCheckpointRun(client, isHost, settings = {}) {
  client.setup(isHost);
  client.sandbox.startMultiplayerRun({ seed: 806, settings, players: client.ref.MP.players });
  const G = client.ref.getG();
  G.currentNodeId = Object.values(G.map.nodes).find(node => node.floor === 2).id;
  G.floor = 2;
  return G;
}

function rejoinRun(client, snapshot) {
  const { MP } = client.ref;
  client.sandbox.mpHandleServerMessage({
    type: 'WELCOME', isRejoin: true, isHost: MP.isHost, playerId: MP.playerId,
    reconnectToken: MP.reconnectToken, players: MP.players,
    room: { ...MP.room, status: 'in_run', act: snapshot?.act, floor: snapshot?.floor, currentNodeId: snapshot?.currentNodeId },
    hostSnapshot: snapshot ? { data: snapshot } : null
  });
}

function sendGuestCheckpoint(host, guest) {
  const message = guest.sent.findLast(m => m.event === 'PLAYER_SAVE_SYNC');
  assert.ok(message, 'Guest sends its personal checkpoint');
  host.sandbox.mpHandleRoomEvent({ ...message, fromPlayerId: guest.ref.MP.playerId });
  return message.payload;
}

function assertEventOpening(client, data) {
  const G = client.ref.getG();
  assert.equal(client.ref.getScreen(), 'scr-event');
  assert.equal(client.getEl('ev-opts').style.display, 'flex');
  assert.ok(client.getEl('ev-opts').children.length);
  assert.equal(client.getEl('ev-result').style.display, 'none');
  assert.equal(G.eventSeed, data.eventSeed);
  assert.equal(G.bathVisits, 0);
  assert.equal(G.combat, null);
  assert.equal(G.lootState, null);
  assert.equal(G._mpBattleVictory, null);
  assert.equal(client.ref.MP.localCheckpoint.eventData.eventId, data.eventId);
}

(async () => {
  // Neow is personal. The host can reach the map before receiving even the first guest save.
  {
    const host = makeSandbox(), guest = makeSandbox();
    for (const client of [host, guest]) {
      client.setup(client === host);
      const { sandbox, ref, getEl } = client;
      sandbox.startMultiplayerRun({ seed: 98, settings: { ascension: 3 }, players: ref.MP.players });
      assert.equal(ref.getScreen(), 'scr-neow');
      assert.match(getEl('neow-choices').innerHTML, /對話/);
      assert.equal(ref.MP.localCheckpoint.checkpoint.phase, 'neow');
      assert.equal(ref.getG().neowOptions.length, 4);
      for (let slot = 0; slot < 100; slot++) {
        assert.ok(!sandbox.rollNeowOptions(null, slot).some(o => ['wing_boots', 'lament'].includes(o.id)));
      }
      sandbox.pickNeow('wing_boots');
      sandbox.pickNeow('lament');
      assert.equal(ref.getG().lamentCharges, 0);
      assert.equal(ref.MP.localCheckpoint.checkpoint.phase, 'neow');
      sandbox.openNeowOptions();
    }
    const initial = host.ref.MP.lastSaveSnapshot;
    const ids = client => JSON.stringify(client.ref.getG().neowOptions);
    const original = ids(host);
    rejoinRun(host, initial);
    assert.equal(ids(host), original);
    const G = host.ref.getG();
    G.neowOptions = host.sandbox.rollNeowOptions(['gold_100']);
    const gold = G.gold;
    host.sandbox.pickNeow('gold_100');
    assert.equal(G.floorSnapshot, null);
    assert.equal(G.gold, gold + 100);
    const done = host.ref.MP.lastSaveSnapshot;
    assert.equal(done.phase, 'neow_done');
    assert.match(G.neowFarewell, /額外獲得/);
    assert.equal(host.sent.findLast(m => m.type === 'PLAYER_STATE').state.gold, G.gold);
    const restored = makeSandbox();
    restored.setup(true);
    rejoinRun(restored, done);
    assert.equal(restored.getEl('neow-speech').textContent, G.neowFarewell);
    assert.match(restored.getEl('neow-choices').innerHTML, /離開/);
    restored.sandbox.pickNeow('gold_100');
    restored.sandbox.finishNeow('重複');
    assert.equal(restored.ref.getG().gold, G.gold);
    assert.deepEqual(restored.ref.getG().relics, G.relics);
    assert.deepEqual(restored.ref.getG().potions, G.potions);
    host.sandbox.openMainMap(true);
    const map = host.ref.MP.lastSaveSnapshot;
    assert.equal(map.phase, 'map');
    const fresh = makeSandbox();
    fresh.setup(false);
    rejoinRun(fresh, map);
    assert.equal(fresh.ref.getScreen(), 'scr-neow');
    assert.equal(ids(fresh), ids(guest));
    assert.equal(fresh.ref.getG().hp, guest.ref.getG().hp);
    const node = Object.values(G.map.nodes).find(n => n.floor === 1).id;
    host.sandbox.mpHandleMapNodeClick(node);
    assert.equal(host.sandbox.mpResolveMapVotes(true), false);
    host.sandbox.mpHostConfirmNode(node);
    assert.ok(!host.sent.some(m => m.type === 'ENTER_NODE'));
    host.sandbox.mpHandleServerMessage({ type: 'PLAYER_CONNECTION', playerId: 'p2', online: false });
    assert.ok(!host.sent.some(m => m.type === 'ENTER_NODE'), 'A disconnect cannot skip Neow');
    host.sandbox.mpHandleServerMessage({ type: 'PLAYER_CONNECTION', playerId: 'p2', online: true });
    sendGuestCheckpoint(host, guest);
    guest.sandbox.pickNeow(guest.ref.getG().neowOptions[3].id);
    const farewell = guest.ref.getG().neowFarewell;
    // Guest's local checkpoint is newer than the host's last upload.
    guest.ref.setG(null);
    rejoinRun(guest, map);
    assert.equal(guest.getEl('neow-speech').textContent, farewell);
    sendGuestCheckpoint(host, guest);
    assert.equal(host.sandbox.mpResolveMapVotes(true), false);
    guest.sandbox.openMainMap(true);
    guest.sent.length = 0;
    guest.sandbox.mpHandleServerMessage({ type: 'PLAYER_CONNECTION', playerId: 'p1', online: true });
    sendGuestCheckpoint(host, guest);
    assert.equal(host.sandbox.mpResolveMapVotes(true), true);
    assert.ok(host.sent.some(m => m.type === 'ENTER_NODE'));
    assert.equal(guest.sandbox.mpCheckpointApplies(initial.roster[0].checkpoint, { ...map, floor: 1 }), false);
  }

  // The guest can reach the map first. A resumed lobby must not broadcast a new opening save.
  {
    const host = makeSandbox(), guest = makeSandbox();
    host.setup(true);
    guest.setup(false);
    host.sandbox.startMultiplayerRun({ seed: 123 });
    guest.sandbox.startMultiplayerRun({ seed: 123 });
    guest.sandbox.pickNeow(guest.ref.getG().neowOptions[3].id);
    guest.sandbox.openMainMap(true);
    sendGuestCheckpoint(host, guest);
    const snapshot = host.ref.MP.lastSaveSnapshot;
    assert.equal(snapshot.phase, 'neow');
    const resumed = makeSandbox();
    resumed.setup(false);
    resumed.ref.MP.room.status = 'lobby';
    resumed.sandbox.mpHandleRoomEvent({ event: 'MP_SAVE_ROSTER', fromPlayerId: 'p1', payload: { roster: snapshot.roster, assignments: {} } });
    resumed.sandbox.mpHandleServerMessage({ type: 'RUN_STARTED', seed: 123 });
    assert.ok(!resumed.sent.some(m => m.event === 'PLAYER_SAVE_SYNC'));
    resumed.sandbox.mpHandleRoomEvent({ event: 'MP_RESUME_RUN', fromPlayerId: 'p1', payload: { snapshot } });
    assert.equal(resumed.ref.getScreen(), 'scr-map');
    assert.deepEqual(resumed.ref.getG().relics, guest.ref.getG().relics);
  }

  // Resolve mandatory card selections before committing the blessing and its cost.
  for (const act of ['remove', 'up_pick', 'pick_blue', 'hp_pick_gold']) {
    const { sandbox, ref, setup, sent } = makeSandbox();
    setup(false);
    sandbox.startMultiplayerRun({ seed: 101, players: ref.MP.players });
    const G = ref.getG(), hp = G.hp, count = G.deck.length;
    G.neowOptions = sandbox.rollNeowOptions([act, act, act]);
    sandbox.rollRelicByRarity = () => null;
    sandbox.playCardUpgradeAnim = async () => {};
    sandbox.spawnCardToDeckFly = () => {};
    let choose;
    sandbox.openCustomCardModal = (_, cards, callback, mandatory) => {
      assert.ok(mandatory && cards.length);
      choose = () => callback(cards[0]);
    };
    sandbox.pickNeow(act);
    assert.equal(ref.MP.localCheckpoint.checkpoint.phase, 'neow');
    assert.equal(G.hp, hp);
    await choose();
    const entry = ref.MP.localCheckpoint;
    assert.equal(entry.checkpoint.phase, 'neow_done');
    assert.equal(entry.hp, hp - (act === 'hp_pick_gold' ? 10 : 0));
    assert.equal(entry.deck.length, count + (act === 'remove' ? -1 : act === 'up_pick' ? 0 : 1));
    if (act === 'up_pick') assert.ok(entry.deck.some(c => c.upgraded));
    assert.equal(sent.findLast(m => m.type === 'PLAYER_STATE').state.deckSize, entry.deck.length);
  }

  // 1. Host fatal HP -> downed (not defeat) + host still runs enemy turn while downed
  {
    const { sandbox, ref, sent, setup } = makeSandbox();
    setup(true);
    sandbox.startMultiplayerRun({ seed: 101, settings: { ascension: 0, act1Variant: 'corridor' }, players: ref.MP.players });
    const G = ref.getG();
    G.hp = 0;
    G.combat = {
      kind: 'enemy', turnNum: 1, block: 0, energy: 3, maxEnergy: 3,
      drawPile: [], hand: [], discardPile: [], exhaustPile: [], aesSlots: [], aesMaxSlots: 4,
      enemies: [{
        uid: 'e1', id: 'en_caesar', name: '凱撒密使', art: 'caesar', behavior: 'normal',
        hp: 50, maxHp: 50, atk: 8, blkBase: 0, block: 0, vuln: 1, weak: 0, poison: 4, str: 0, artifact: 0, intangible: 0,
        intent: { cat: 'attack', baseDamage: 8, hits: 1, icon: '⚔️', label: '8' }
      }]
    };
    await sandbox.triggerCombatDefeat(ref.getToken());
    assert.strictEqual(ref.MP.localDowned, true, 'Host should enter downed state when teammate is alive');
    assert.ok(!G.runRecorded, 'Host must NOT end the run while teammate is still alive');
    assert.ok(!sent.some(m => m.event === 'RUN_ENDED'), 'Host must NOT emit RUN_ENDED while teammate lives');

    sent.length = 0;
    await sandbox.mpRunHostEnemyTurnWhileDowned();
    const resMsg = sent.find(m => m.type === 'COMBAT_RELAY' && m.event === 'ENEMY_TURN_RESULT');
    const rsMsg = sent.find(m => m.type === 'COMBAT_RELAY' && m.event === 'ROUND_START');
    assert.ok(resMsg, 'Downed host must broadcast ENEMY_TURN_RESULT');
    assert.strictEqual(resMsg.payload.poisonTicks[0].dmg, 4, 'Poison tick should be recorded in ENEMY_TURN_RESULT');
    assert.ok(rsMsg, 'Downed host must broadcast ROUND_START');
    assert.strictEqual(G.combat.enemies[0].hp, 46, 'Poison should damage enemy on downed host turn');
    assert.strictEqual(G.combat.enemies[0].poison, 3);
    assert.strictEqual(G.combat.turnNum, 2);
    assert.strictEqual(ref.MP.localDowned, true, 'Host stays downed until revived');
  }

  // 2. Party wipe -> RUN_ENDED, solo save preserved, #end-btn-mp-lobby shown, RESTART_LOBBY returns to lobby
  {
    const { sandbox, ref, ls, getEl, sent, setup } = makeSandbox();
    ls.setItem(ref.SAVE_KEY, '{"solo":"keep-me"}');
    setup(true, [
      { playerId: 'p1', slot: 0, name: '房主甲', heroId: 'DES', isHost: true, online: true, ready: false, state: { hp: 0, maxHp: 80, alive: false } },
      { playerId: 'p2', slot: 1, name: '隊友乙', heroId: 'AES', isHost: false, online: true, ready: false, state: { hp: 0, maxHp: 76, alive: false } }
    ]);
    sandbox.startMultiplayerRun({ seed: 202, settings: { ascension: 0, act1Variant: 'corridor' }, players: ref.MP.players });
    const G = ref.getG();
    G.hp = 0;
    G.combat = { kind: 'enemy', turnNum: 1, enemies: [], drawPile: [], hand: [], discardPile: [], exhaustPile: [], aesSlots: [], aesMaxSlots: 4 };
    await sandbox.triggerCombatDefeat(ref.getToken());
    assert.ok(sent.some(m => m.event === 'RUN_ENDED' && m.payload.victory === false), 'Host wipe must broadcast RUN_ENDED');
    assert.strictEqual(ls.getItem(ref.SAVE_KEY), '{"solo":"keep-me"}', 'Multiplayer defeat must NOT wipe solo save');
    assert.strictEqual(getEl('end-btn-mp-lobby').style.display, '', 'Host end screen must show 回大廳再戰 button');
    assert.strictEqual(getEl('end-btn-mp-lobby').disabled, false, 'Host rematch button should be enabled');
    assert.strictEqual(getEl('end-btn-solo-replay').style.display, 'none', 'Solo replay button hidden in MP');

    sent.length = 0;
    sandbox.mpRequestRestartLobby();
    assert.ok(sent.some(m => m.type === 'RESTART_LOBBY'), 'Host clicking rematch sends RESTART_LOBBY');
    sandbox.mpHandleServerMessage({
      type: 'ROOM_UPDATE',
      room: { ...ref.MP.room, status: 'lobby', votes: {} },
      players: ref.MP.players
    });
    assert.strictEqual(ref.getScreen(), 'scr-mp-lobby', 'ROOM_UPDATE lobby transition should return to lobby');
    assert.strictEqual(ref.getG(), null, 'Active run G should be cleared after returning to lobby');
  }

  // 3. A5 Double Boss phase 2 sync & scaling
  {
    const { sandbox, ref, sent, setup } = makeSandbox();
    setup(true);
    sandbox.startMultiplayerRun({ seed: 303, settings: { ascension: 5, act1Variant: 'corridor' }, players: ref.MP.players });
    const G = ref.getG();
    G.combat = {
      kind: 'boss', bossPhase: 1, turnNum: 1, block: 0, energy: 3, maxEnergy: 3,
      drawPile: [], hand: [], discardPile: [], exhaustPile: [], aesSlots: [], aesMaxSlots: 4,
      enemies: [{ uid: 'b1', id: 'en_boss', name: '暴力破解巨像', hp: 0, maxHp: 386 }]
    };
    sent.length = 0;
    sandbox.winCombat();
    const initP2 = sent.find(m => m.type === 'COMBAT_RELAY' && m.event === 'COMBAT_INIT');
    assert.ok(initP2, 'A5 Boss phase 1 win on host must broadcast COMBAT_INIT for phase 2');
    assert.strictEqual(initP2.payload.bossPhase, 2);
    assert.strictEqual(initP2.payload.partyScale, 2.3, '2P boss phase 2 must carry 2.3x partyScale');
    assert.ok(!sent.some(m => m.event === 'COMBAT_END'), 'Must not emit premature COMBAT_END before phase 2 boss');
  }

  // 4. Puppeteer split & en_boss stagger via ENEMY_DELTA + bruteDamage=null sync
  {
    const { sandbox, ref, sent, setup } = makeSandbox();
    setup(true);
    sandbox.startMultiplayerRun({ seed: 404, settings: { ascension: 0, act1Variant: 'human_city' }, players: ref.MP.players });
    const G = ref.getG();
    G.combat = {
      kind: 'enemy', turnNum: 1, block: 0, energy: 3, maxEnergy: 3,
      drawPile: [], hand: [], discardPile: [], exhaustPile: [], aesSlots: [], aesMaxSlots: 4,
      enemies: [{
        uid: 'pup', id: 'en_hc_puppeteer', name: '偶劇師', art: 'hc_puppeteer', behavior: 'hc_puppeteer',
        hp: 10, maxHp: 60, atk: 8, blkBase: 0, block: 0, vuln: 0, weak: 0, poison: 0, str: 0, artifact: 0, intangible: 0,
        intent: { cat: 'attack', baseDamage: 8, hits: 1 }
      }, {
        uid: 'col', id: 'en_boss', name: '暴力破解巨像', art: 'boss_colossus', behavior: 'boss',
        hp: 200, maxHp: 200, atk: 16, blkBase: 16, block: 0, vuln: 0, weak: 0, poison: 0, str: 4, artifact: 0, intangible: 0,
        bruteDamage: 70, bruteThreshold: 76,
        intent: { cat: 'attack', baseDamage: 16, hits: 1 }
      }]
    };
    sent.length = 0;
    sandbox.mpApplyEnemyDeltaOnHost({ uid: 'pup', dHp: 10 }, 'p2');
    assert.strictEqual(G.combat.enemies.filter(e => e.id === 'en_hc_puppet').length, 2, 'Two puppets must spawn alongside the colossus');
    assert.strictEqual(G.combat.enemies[2].hp, 34, '2P normal puppet HP should scale 17 * 2.0 = 34');
    assert.strictEqual(G.combat.enemies[2].intent.cat, 'stun');

    sandbox.mpApplyEnemyDeltaOnHost({ uid: 'col', dHp: 10 }, 'p2');
    const col = G.combat.enemies.find(e => e.uid === 'col');
    assert.strictEqual(col.bruteDamage, null, 'Host must set bruteDamage=null on stagger');
    assert.strictEqual(col.str, 0, 'Staggered colossus strength resets to 0');
    assert.strictEqual(col.intent.cat, 'stun', 'Staggered colossus intent becomes stun');

    // Non-host applying ENEMY_SYNC must overwrite local bruteDamage with null
    const client = makeSandbox();
    client.setup(false);
    client.sandbox.startMultiplayerRun({ seed: 404, settings: { ascension: 0, act1Variant: 'human_city' }, players: client.ref.MP.players });
    const CG = client.ref.getG();
    CG.combat = {
      kind: 'boss', turnNum: 1, block: 0, energy: 3, maxEnergy: 3,
      drawPile: [], hand: [], discardPile: [], exhaustPile: [], aesSlots: [], aesMaxSlots: 4,
      enemies: [{ uid: 'col', id: 'en_boss', name: '暴力破解巨像', hp: 200, maxHp: 200, str: 4, bruteDamage: 70, bruteThreshold: 76, intent: { cat: 'attack' } }]
    };
    const syncMsg = sent.filter(m => m.event === 'ENEMY_SYNC').pop();
    client.sandbox.mpApplyRemoteEnemies(syncMsg.payload.enemies);
    assert.strictEqual(CG.combat.enemies[0].bruteDamage, null, 'Client must clear stale bruteDamage when remote sends null');
    assert.strictEqual(CG.combat.enemies[0].intent.cat, 'stun');
    assert.strictEqual(CG.combat.enemies.filter(e => e.id === 'en_hc_puppet').length, 2, 'Client must receive both spawned puppets');
  }

  // 5. Potion-only throw (energy support removed) + 24 multiplayer-only co-op cards & batch ALLY_SUPPORT
  {
    const { sandbox, ref, sent, getEl, setup } = makeSandbox();
    // Solo / no run must exclude all mpOnly cards
    ref.setG(null);
    const soloPool = sandbox.availableCardTemplates();
    assert.strictEqual(soloPool.some(c => c.mpOnly), false, 'Home compendium / solo pool must exclude mpOnly cards');

    setup(false);
    sandbox.startMultiplayerRun({ seed: 505, settings: { ascension: 0, act1Variant: 'corridor' }, players: ref.MP.players });
    const G = ref.getG();
    const mpPool = sandbox.availableCardTemplates().filter(c => c.mpOnly);
    assert.strictEqual(mpPool.length, 24, 'Multiplayer pool must include exactly 24 mpOnly co-op cards');
    for (const heroId of ['DES', '3DES', 'AES', 'RSA']) {
      const heroMp = mpPool.filter(c => c.hero === heroId);
      assert.strictEqual(heroMp.length, 6, `${heroId} must have 6 mpOnly co-op cards`);
      for (const rarity of ['common','uncommon','rare']) {
        assert.equal(heroMp.filter(c => c.rarity === rarity).length, 2);
      }
      for (const c of heroMp) {
        const svg = sandbox.getCardArtSVG(c.art);
        assert.ok(svg && svg.includes('<svg'), `Co-op card ${c.id} must have custom SVG art`);
        const up = sandbox.cloneCard(c.id, true);
        assert.strictEqual(up.upgraded, true, `Co-op card ${c.id} must upgrade cleanly`);
      }
    }

    G.combat = {
      kind: 'enemy', turnNum: 1, block: 0, energy: 3, maxEnergy: 3, bonusStr: 0, artifact: 0,
      drawPile: [], hand: [], discardPile: [], exhaustPile: [], aesSlots: [], aesMaxSlots: 4,
      enemies: [{ uid: 'e1', id: 'en_caesar', name: '凱撒', hp: 50, maxHp: 50, intent: { cat: 'defend', label: '防禦', blk: 4 } }]
    };
    G.potions = ['pot_regen', null, null];

    // Popover must NOT offer energy-for-block / energy-for-energy buttons anymore
    sandbox.mpOpenAllySupport('p1');
    const popHtml = getEl('mp-ally-support-pop').innerHTML;
    assert.ok(popHtml.includes('丟藥水給'), 'Popover should be titled for throwing potions');
    assert.ok(!popHtml.includes('+6盾 (1能)') && !popHtml.includes('+8盾 (1能)') && !popHtml.includes('+1能量 (1能)'), 'Energy support buttons must be removed');
    sent.length = 0;
    sandbox.mpSendAllySupport('p1', 'block', 6);
    assert.strictEqual(sent.length, 0, 'Direct block support must be disabled');
    assert.strictEqual(G.combat.energy, 3, 'Blocked direct support must not spend energy');

    sandbox.mpSendAllySupport('p1', 'potion', 0);
    assert.equal(G.mpStats.supportCount, 1);
    assert.strictEqual(G.potions[0], null, 'Sent potion should be consumed from sender belt');
    assert.strictEqual(sent[0].payload.potionId, 'pot_regen');
    assert.equal(sent[0].payload.turnNum, G.combat.turnNum);

    // Receiving pot_regen while downed revives ally!
    ref.MP.localDowned = true;
    G.hp = 0;
    await sandbox.mpHandleAllySupport({ fromPlayerId: 'p1', payload: { kind: 'potion', potionId: 'pot_regen', fromName: '房主甲' } });
    assert.strictEqual(ref.MP.localDowned, false, 'pot_regen support must revive downed ally');
    assert.ok(G.hp > 0, 'Revived ally HP must be > 0');

    // Batch card effect broadcast (including dex & heal revive)
    sent.length = 0;
    sandbox.mpBroadcastAllyCardEffect({ heal: 15, block: 12, energy: 1, str: 1, dex: 2, artifact: 1 }, '共鳴要塞');
    const batchMsg = sent.find(m => m.event === 'ALLY_SUPPORT' && m.payload.kind === 'batch');
    assert.ok(batchMsg && !batchMsg.toPlayerId && batchMsg.echo === false, 'Co-op card must broadcast batch ALLY_SUPPORT to all allies');

    ref.MP.localDowned = true;
    G.hp = 0;
    G.combat.block = 0;
    G.combat.energy = 1;
    G.combat.bonusStr = 0;
    G.combat.dexterity = 0;
    G.combat.artifact = 0;
    await sandbox.mpHandleAllySupport({ fromPlayerId: 'p1', payload: batchMsg.payload });
    assert.strictEqual(ref.MP.localDowned, false, 'Batch heal must revive downed ally');
    assert.strictEqual(G.hp, 15);
    assert.strictEqual(G.combat.block, 12);
    assert.strictEqual(G.combat.energy, 2);
    assert.strictEqual(G.combat.bonusStr, 1);
    assert.strictEqual(G.combat.dexterity, 2);
    assert.strictEqual(G.combat.artifact, 1);
    const beforeDraw = G.combat.hand.length;
    G.combat.drawPile.push(sandbox.cloneCard('des_mp_key_share', false));
    await sandbox.mpHandleAllySupport({ payload: { kind: 'batch', draw: 1 } });
    assert.strictEqual(G.combat.hand.length, beforeDraw + 1);
    const regular = sandbox.mpSerializeEnemy(G.combat.enemies[0]);
    assert.strictEqual(regular.clockCharge, undefined);
    assert.strictEqual(regular.coreProtocol, undefined);

    // Reworked hero-identity checks for DES / 3DES / AES mpOnly cards
    const desCommon = sandbox.cloneCard('des_mp_relay_strike', false);
    const desUncommon = sandbox.cloneCard('des_mp_key_share', false);
    const desRare = sandbox.cloneCard('des_mp_feistel_link', false);
    assert.strictEqual(desCommon.vuln, 1, 'DES MP common should apply vulnerable');
    assert.ok(desUncommon.aoe && desUncommon.vuln === 2, 'DES MP uncommon should apply AoE vulnerable');
    assert.ok(desRare.aoe && desRare.vuln === 2 && desRare.energyGain === 1 && desRare.draw === 1, 'DES MP rare should apply AoE vuln + self energy/draw');
    assert.strictEqual(sandbox.calcCardRawDmg(desCommon, { vuln: 0 }), 6);
    assert.strictEqual(sandbox.calcCardRawDmg(desCommon, { vuln: 1 }), 10, 'DES MP common deals +4 vs vulnerable');
    assert.strictEqual(sandbox.calcCardRawDmg(sandbox.cloneCard('des_mp_relay_strike', true), { vuln: 1 }), 14, 'DES MP common+ deals +6 vs vulnerable');

    const tdesCommon = sandbox.cloneCard('tdes_mp_triple_guard', false);
    const tdesRare = sandbox.cloneCard('tdes_mp_sanctuary_pulse', false);
    const tdesRareUp = sandbox.cloneCard('tdes_mp_sanctuary_pulse', true);
    assert.ok(tdesCommon.aoe && tdesCommon.weak === 1 && tdesCommon.block === 10, '3DES MP common gives 10 block + AoE weak');
    assert.ok(tdesRare.cost === 2 && tdesRare.block === 16 && tdesRare.draw === 1 && !tdesRare.desc.includes('回復'), '3DES MP rare focuses on fortress block/dex/artifact, not heal');
    assert.strictEqual(tdesRareUp.cost, 1, '3DES MP rare+ costs 1');

    const aesRare = sandbox.cloneCard('aes_mp_quantum_link', false);
    const aesRareUp = sandbox.cloneCard('aes_mp_quantum_link', true);
    assert.ok(aesRare.cost === 2 && aesRare.block === 15 && aesRare.energyGain === 2, 'AES MP rare gives 15 block + 2 self energy');
    assert.strictEqual(aesRareUp.cost, 1, 'AES MP rare+ costs 1');
  }

  // Exercise actual plays, WebSocket serialization and delivery on separate clients.
  function supportPeer(host) {
    const peer = makeSandbox();
    const g = startCheckpointRun(peer, host);
    peer.sandbox.spawnExhaustEmberVFX = () => {};
    g.relics = [];
    g.deck = Array.from({ length: 18 }, () => peer.sandbox.cloneCard('des_strike'));
    return { ...peer, g, s: peer.sandbox, mp: peer.ref.MP };
  }
  function supportRoom() {
    return { kind: 'enemy', combatSeed: 781, mpAttempt: 2, _mpCanonical: true,
      enemies: ['a', 'b'].map(uid => ({ uid, id: 'en_caesar', name: '凱撒', hp: 200, maxHp: 200,
        block: 0, weak: 0, vuln: 0, str: 0, artifact: 0, intent: { cat: 'defend', blk: 4 } })) };
  }
  function receive(peer, payload) {
    return peer.s.mpHandleCombatEvent({ event: 'ALLY_SUPPORT', fromPlayerId: peer.mp.isHost ? 'p2' : 'p1',
      payload: { combatSeed: 781, mpAttempt: 2, ...payload } });
  }
  {
    const p = supportPeer(true);
    p.s.mpCountStat('damageDealt',35);
    p.s.mpCountStat('kills',1);
    p.s.mpSaveRoomCheckpoint('map');
    const saved = p.mp.lastSaveSnapshot;
    const restored = makeSandbox();
    restored.setup(true);
    assert.ok(restored.sandbox.mpRestoreFromSnapshot(saved));
    assert.equal(restored.ref.getG().mpStats.damageDealt,35);
    restored.sandbox.showEnding(true);
    assert.ok(restored.getEl('mp-results').innerHTML.includes('輸出 MVP'));
    assert.equal(restored.getEl('mp-results').hidden,false);
  }
  // Migration must use the existing lobby, map and event state.
  for (const mode of ['lobby','map','event']) {
    const p = makeSandbox();
    const { sandbox:s, ref:{MP}, getEl, sent } = p;
    p.setup(false);
    const room = { ...MP.room, hostId:'p2', status: mode === 'lobby' ? 'lobby' : 'in_run' };
    if (mode !== 'lobby') {
      const g = startCheckpointRun(p,false);
      if (mode === 'map') {
        s.openMainMap(false);
        room.votes = { p2:g.map.nodes[g.currentNodeId].next[0] };
      } else {
        s.openEventFromId('ev_mp_oath',false,789);
        s.mpSaveRoomCheckpoint('event',{ eventId:'ev_mp_oath',eventSeed:789 });
        getEl('ev-opts').children[1].onclick();
      }
    }
    const players = [{ ...MP.players[0], online:false, isHost:false, hostTimedOut:true },
      { ...MP.players[1], isHost:true, ready:true }];
    s.mpHandleServerMessage({ type:'HOST_CHANGED', room, players, oldHostId:'p1', newHostId:'p2',
      newHostName:'乙', reason:'timeout' });
    if (mode === 'lobby') {
      assert.equal(getEl('mp-btn-start').disabled, false);
      assert.equal(getEl('mp-setting-dread').disabled, false);
      assert.ok(getEl('mp-player-grid').innerHTML.includes('mp-kick-btn'));
    } else if (mode === 'map') {
      assert.equal(sent.find(m => m.type === 'ENTER_NODE')?.nodeId,room.votes.p2);
    } else assert.equal(sent.find(m => m.event === 'EVENT_DECISION')?.payload.action,'mp_oath_seal');
  }
  // All nine additions run through the real play pipeline, both ranks.
  for (const up of [false, true]) {
    const host = supportPeer(true), guest = supportPeer(false);
    for (const [id, ally, mark] of [
      ['des_mp_trace', null, up ? 3 : 2], ['des_mp_net', null, up ? 2 : 1],
      ['des_mp_breach', { str: up ? 3 : 2 }, up ? 4 : 3],
      ['tdes_mp_cover', { block: up ? 14 : 10 }], ['tdes_mp_escort', { dex: up ? 3 : 2, artifact: 1 }],
      ['tdes_mp_lifeline', { heal: up ? 12 : 8, block: up ? 18 : 14 }],
      ['aes_mp_cache', { energy: 1, draw: up ? 2 : 1 }], ['aes_mp_conduit', { energy: 1, artifact: 1 }],
      ['aes_mp_resonance', { energy: up ? 2 : 1, draw: 2 }]
    ]) {
      const card = guest.s.cloneCard(id, up);
      assert.notEqual(guest.s.cloneCard(id, true).desc, guest.s.cloneCard(id).desc);
      assert.ok(!guest.s.getCardArtSVG(id).includes('undefined'));
      guest.g.hero.id = card.hero;
      for (const peer of [host, guest]) await peer.s.startCombatFromSnapshot(supportRoom());
      guest.mp.players = guest.mp.players.slice(0, 2);
      guest.mp.players.push({ playerId:'p3', online:true, slot:2, state:{ hp:1, alive:true } });
      Object.assign(guest.g.combat, { hand:[card], energy:3 });
      guest.sent.length = host.sent.length = 0;
      await guest.s.playCard(0, 0);
      const packet = guest.sent.find(m => m.event === 'ALLY_SUPPORT');
      if (ally) {
        assert.equal(packet.toPlayerId, id.startsWith('tdes') || id === 'aes_mp_cache' ? 'p3' : undefined, id);
        for (const key in ally) assert.equal(packet.payload[key], ally[key], id);
      }
      if (id === 'aes_mp_conduit') assert.equal(guest.g.combat.aesSlots.length, up ? 2 : 1);
      if (id === 'aes_mp_resonance') assert.equal(guest.g.combat.aesFocus, up ? 2 : 1);
      if (mark) {
        for (const m of guest.sent.filter(m => m.event === 'ENEMY_DELTA')) host.s.mpHandleCombatEvent({ ...m, fromPlayerId:'p2' });
        const e = host.g.combat.enemies[0];
        assert.equal(e.coopMark, mark, id);
        if (id === 'des_mp_net') assert.equal(host.g.combat.enemies[1].coopMark, mark);
        host.s.mpApplyEnemyDeltaOnHost({ uid:e.uid, attackHit:true, dHp:2 }, 'p2');
        assert.equal(host.sent.findLast(m => m.event === 'ALLY_SUPPORT').payload.amount, 3);
        const sync = host.sent.findLast(m => m.event === 'ENEMY_SYNC');
        guest.s.mpHandleCombatEvent(sync);
        assert.equal(guest.g.combat.enemies[0].coopMark, mark - 1);
        const block = host.g.combat.block;
        host.s.hitEnemy(e, 1, false, true);
        assert.equal(host.g.combat.block, block + (mark > 1 ? 3 : 0));
        assert.equal(e.coopMark, Math.max(0, mark - 2));
      }
    }
    assert.equal(guest.g.mpStats.cardsPlayed, 9);
    assert.equal(guest.g.mpStats.supportCount, 7);
    assert.ok(guest.g.mpStats.blockGained > 0);
  }
  {
    const p = supportPeer(false);
    await p.s.startCombatFromSnapshot(supportRoom());
    const { s, mp, g } = p;
    g.combat.turnNum = 3;
    const before = g.combat;
    const players = [{ ...mp.players[1], isHost:true, state:{ hp:0, alive:false } },
      { playerId:'p3', name:'丙', heroId:'DES', online:true, slot:2, state:{hp:40, alive:true, turnReady:true} }];
    mp.localDowned = true;
    g.hp = 0;
    let advanced = 0;
    s.mpRunHostEnemyTurnWhileDowned = () => advanced++;
    p.sent.length = 0;
    s.mpHandleServerMessage({ type:'HOST_CHANGED', newHostId:'p2', newHostName:'乙', oldHostId:'p1',
      reason:'left', room:{...mp.room,hostId:'p2'}, players });
    assert.equal(g.combat, before);
    assert.ok(mp.isHost && s.mpHostAvailable());
    assert.equal(mp.hostId, 'p2');
    assert.equal(advanced, 1);
    const sync = p.sent.find(m => m.event === 'ENEMY_SYNC');
    assert.equal(sync.payload.combatSeed, 781);
    assert.equal(sync.payload.turnNum, 3);
    assert.equal(p.sent.find(m => m.type === 'HOST_SNAPSHOT').snapshot.roster.length, 2);
    assert.equal(s.mpPartyResults().length, 3, 'Keep the departed host in the results');
    assert.equal(p.sent.find(m => m.type === 'HOST_SNAPSHOT').snapshot.roomData.enemies[0].hp, 200);
    assert.ok(p.toasts.some(t => t.includes('房主已轉移給')));
  }
  {
    const p = supportPeer(true);
    const { s, mp, g, getEl, ls } = p;
    await s.startCombatFromSnapshot(supportRoom());
    g.combat.hand = [s.cloneCard('des_mp_trace', true)];
    s.mpSyncLocalState(true);
    const state = p.sent.findLast(m => m.type === 'PLAYER_STATE').state;
    assert.deepEqual(state.handIds, ['des_mp_trace+']);
    assert.equal(state.deckIds.length, g.deck.length);
    assert.equal(state.drawCount, g.combat.drawPile.length);
    getEl('mp-inspector').showModal = function() { this.open = true; };
    getEl('mp-inspector').close = function() { this.open = false; };
    mp.localTurnEnded = true;
    s.mpOpenInspector('p2');
    s.mpHandleServerMessage({ type:'PLAYER_STATE_UPDATE', playerId:'p2',
      state:{...state, hp:37, relicIds:['rel_iv'], statusSummary:[{id:'bonusStr',val:4}]} });
    const body = getEl('mp-inspect-body').innerHTML;
    for (const label of ['追跡切割+', '37/', '力量 4', '抽牌堆', '消耗堆', 'mp-inspect-relic']) assert.ok(body.includes(label), label);
    assert.equal(getEl('mp-inspect-support').hidden, true);
    s.mpCloseInspector();
    s.mpApplyEnemyDeltaOnHost({ uid:'a', dHp:888 }, 'p2');
    s.gainPlayerBlock(g.combat, 12);
    s.mpEnterDownedState();
    s.mpEnterDownedState();
    assert.equal(g.mpStats.downedCount, 1);
    const rows = s.mpPartyResults();
    assert.equal(rows[1].damageDealt, 200);
    assert.equal(rows[1].kills, 1);
    const badges = rows.flatMap(r => r.badges);
    assert.equal(badges.length, new Set(badges).size);
    assert.ok(badges.includes('👑 輸出 MVP') && !badges.includes('🤝 最佳輔助'));
    const key = vm.runInContext('STATS_KEY', s);
    const old = { date:1, hero:'DES', deck:[], relics:[], potions:[], act:1, floor:1 };
    ls.setItem(key, JSON.stringify({ plays:1, wins:0, bestFloor:{}, bestTimeSec:null, runs:[old] }));
    s.showEnding(false);
    assert.ok(getEl('mp-results').innerHTML.includes('多人冒險戰績總覽'));
    const st = JSON.parse(ls.getItem(key));
    assert.deepEqual(st.runs[1], old);
    assert.equal(st.runs[0].mpParty[1].kills, 1);
    s.openHomeStats();
    assert.ok(getEl('stats-body').children.some(row => row.children[0]?.textContent.includes('聯機（2人）')));
  }
  {
    const p = makeSandbox();
    const s = p.sandbox;
    p.setup(true);
    const mp = p.ref.MP;
    mp.room.status = 'lobby';
    assert.equal(s.mpLobbyPrefs().ascension, 0);
    s.mpUpdateSetting('difficulty', 7);
    s.mpUpdateSetting('act1Variant','human_city');
    assert.deepEqual(JSON.parse(JSON.stringify(s.mpLobbyPrefs())),
      { ascension:5, dreadMode:true, endingMode:true, act1Variant:'human_city' });
    let copied;
    s.navigator.clipboard.writeText = async value => { copied = value; };
    Object.assign(s.location,{ origin:'https://example.org', pathname:'/game/', href:'https://example.org/game/?token=bad#private' });
    s.mpCopyInviteLink();
    assert.equal(copied, 'https://example.org/game/?room=M7KP');
    s.navigator.clipboard.writeText = async () => { throw new Error('denied'); };
    const create = s.document.createElement;
    s.document.createElement = tag => Object.assign(create(tag), { select() { copied = this.value; } });
    s.document.execCommand = op => op === 'copy';
    await s.mpCopyText('backup', '已複製');
    assert.equal(copied,'backup');
    let settings;
    s.fetch = async (url, opts) => {
      settings = JSON.parse(opts.body).settings;
      return { ok:true, json:async () => ({roomCode:'M7KP'}) };
    };
    s.mpConnectWs = () => {};
    await s.mpCreateRoom();
    assert.equal(settings.endingMode,true);
    assert.equal(settings.act1Variant,'human_city');
    for (const code of ['A0IO','ABCDE','A-B1','ABC','1234']) assert.equal(s.mpInviteCode('?room='+code),'');
    s.location.search = '?room=m7kp';
    mp.initialized = false;
    s.mpInitUI();
    assert.equal(p.getEl('mp-code-input').value, 'M7KP');
    assert.equal(p.ref.getScreen(), 'scr-mp-lobby');
  }
  const quantum = { kind: 'batch', cardName: '量子糾纏', energy: 2, draw: 2 };
  {
    const host = supportPeer(true), guest = supportPeer(false);
    for (const up of [false, true]) for (const echo of [false, true]) {
      const cases = [
        ['des_mp_relay_strike', 1, {}, { block: up ? 7 : 5 }],
        ['des_mp_key_share', 1, { block: up ? 9 : 6 }, { block: up ? 9 : 6, str: 2 }],
        ['des_mp_feistel_link', up ? 0 : 1, { energy: 1, draw: 1 }, { energy: 1, str: 2, draw: 1 }],
        ['tdes_mp_triple_guard', 1, { block: up ? 13 : 10 }, { block: up ? 11 : 8 }],
        ['tdes_mp_shared_bastion', 2, { block: up ? 16 : 12 }, { block: up ? 14 : 10, artifact: 1 }],
        ['tdes_mp_sanctuary_pulse', up ? 1 : 2, { block: 16, dex: 2, artifact: 1, draw: 1 },
          { block: up ? 18 : 12, dex: 2, artifact: 1 }],
        ['aes_mp_sync_channel', 1, { node: 'shift' }, { block: up ? 7 : 4, draw: 1 }],
        ['aes_mp_matrix_boost', 1, { focus: up ? 2 : 1 }, { artifact: 1, str: 1 }],
        ['aes_mp_quantum_link', up ? 1 : 2, { block: 15, energy: 2, node: 'key' }, { energy: 2, draw: 2 }]
      ];
      for (const [id, cost, self, ally] of cases) {
        const [src, dst] = up ? [host, guest] : [guest, host];
        const card = src.s.cloneCard(id, up);
        const label = id + (up ? '+' : '') + (echo ? ' echo' : '');
        src.g.hero.id = card.hero;
        for (const peer of [src, dst]) await peer.s.startCombatFromSnapshot(supportRoom());
        const c = src.g.combat, d = dst.g.combat;
        const initialBlock = id === 'tdes_mp_sanctuary_pulse' && up ? 21 : 0;
        Object.assign(c, { hand: [card], energy: 3, block: initialBlock, aesEcho: Number(echo) });
        const strike = id === 'des_mp_relay_strike';
        if (strike && up) c.enemies[0].vuln = 1;
        const preview = src.s.formatCardDescDynamic(card, c.enemies[0], true);
        const allyText = preview.split('全體隊友獲得')[1]?.split('；')[0];
        assert.ok(allyText, label);
        for (const [field, unit] of Object.entries({ energy: '點能量', block: '點格擋',
          str: '點力量', dex: '點敏捷', artifact: '層人工製品' })) {
          if (field === 'block' && id === 'tdes_mp_sanctuary_pulse') {
            assert.ok(allyText.includes('目前格擋一半（至少 12 點）'), label);
          } else if (ally[field]) assert.ok(allyText.includes(ally[field] + ' ' + unit), label);
          else assert.ok(!allyText.includes(unit), label);
        }
        assert.equal(allyText.match(/抽 (\d+) 張牌/)?.[1] || '0', String(ally.draw || 0), label);
        if (strike) assert.ok(preview.startsWith('造成 ' + (up ? 8 : 6) + ' 點傷害') && preview.includes('目前'));
        assert.equal(card.cost, cost, label);
        src.sent.length = 0;
        await src.s.playCard(0, 0);
        const packets = src.sent.filter(m => m.event === 'ALLY_SUPPORT');
        const count = echo ? 2 : 1;
        assert.equal(packets.length, count, label);
        assert.equal(c.energy, 3 - cost + (self.energy || 0) * count, label);
        assert.equal(c.hand.length, strike ? Number(up) + Number(echo) : (self.draw || 0) * count, label);
        assert.equal(c.block, initialBlock + (self.block || 0) * count +
          (echo && (self.dex || id === 'des_mp_key_share') ? 2 : 0), label);
        assert.deepEqual([c.bonusStr, c.dexterity, c.artifact, c.aesFocus],
          [0, (self.dex || 0) * count, (self.artifact || 0) * count, (self.focus || 0) * count], label);
        assert.deepEqual([...c.aesSlots], self.node ? Array(count).fill(self.node) : [], label);
        assert.equal(c.exhaustPile.length, Number(card.exhaust), label);
        if (strike) {
          assert.equal(c.enemies[0].hp, 200 - (up ? 24 : 8) - (echo ? (up ? 21 : 15) : 0), label);
          assert.equal(c.enemies[0].vuln, Number(up) + (up ? 2 : 1) * count, label);
          assert.equal(c.enemies[1].vuln, 0);
        } else if (card.hero === 'DES') {
          assert.equal(c.desStance, echo ? 'L' : 'R', label);
          for (const e of c.enemies) assert.equal(e.vuln, (up && id === 'des_mp_key_share' ? 3 : 2) * count, label);
        } else if (id === 'tdes_mp_triple_guard') {
          for (const e of c.enemies) assert.equal(e.weak, (up ? 2 : 1) * count, label);
        }
        // End voluntarily with only enough energy to act after receiving support.
        d.energy = ally.energy ? 0 : 1;
        const before = d.energy;
        const btn = dst.getEl('btn-end-turn');
        dst.sent.length = dst.toasts.length = 0;
        await dst.s.endPlayerTurn();
        assert.ok(dst.mp.localTurnEnded && btn.classList.contains('mp-waiting'), label);
        for (const [i, m] of packets.entries()) {
          assert.equal(m.type, 'COMBAT_RELAY');
          assert.ok(!m.toPlayerId && m.echo === false);
          const expected = { block: 0, energy: 0, draw: 0, dex: 0, str: 0, artifact: 0, heal: 0, ...ally };
          if (i && id === 'tdes_mp_sanctuary_pulse') expected.block = up ? 27 : 17;
          assert.deepEqual(m.payload, { kind: 'batch', combatSeed: 781, mpAttempt: 2, turnNum: 1,
            fromName: src.mp.localName, cardName: card.name, ...expected }, label);
          await dst.s.mpHandleCombatEvent({ ...m, type: 'COMBAT_EVENT', fromPlayerId: src.mp.playerId });
        }
        assert.deepEqual([d.energy, d.hand.length, d.block, d.bonusStr, d.dexterity, d.artifact],
          [before + (ally.energy || 0) * count, 5 + (ally.draw || 0) * count,
           packets.reduce((sum, m) => sum + m.payload.block, 0), (ally.str || 0) * count,
           (ally.dex || 0) * count, (ally.artifact || 0) * count], label);
        assert.equal(dst.getEl('energy-orb').textContent, d.energy + '/' + d.maxEnergy, label);
        assert.equal(dst.getEl('draw-count').textContent, d.drawPile.length, label);
        assert.deepEqual([d.nextTurnExtraDraw, d.nextTurnExtraEnergy], [0, 0], label);
        assert.equal(dst.mp.localTurnEnded, true, label);
        assert.equal(dst.mp.turnReadyMap[dst.mp.playerId], true, label);
        assert.deepEqual(dst.sent.filter(m => m.type === 'TURN_READY').map(m => m.ready), [true], label);
        assert.ok(!dst.toasts.some(t => t.includes('已取消結回')), label);
        assert.ok(!btn.disabled && btn.classList.contains('mp-waiting'), label);
        const bar = dst.getEl('mp-combat-bar');
        assert.match(bar.innerHTML, /is-me is-ready/, label);
        const handSize = d.hand.length, energy = d.energy;
        const index = ally.draw ? handSize - 1 : 0;
        await dst.s.playCard(index, 0);
        assert.deepEqual([d.hand.length, d.energy], [handSize, energy], label);
        dst.s.mpToggleTurnReady();
        assert.equal(dst.mp.localTurnEnded, false, label);
        assert.equal(dst.mp.turnReadyMap[dst.mp.playerId], false, label);
        assert.deepEqual(dst.sent.filter(m => m.type === 'TURN_READY').map(m => m.ready), [true, false], label);
        assert.ok(!btn.disabled && !btn.classList.contains('mp-waiting'), label);
        assert.doesNotMatch(bar.innerHTML, /is-me is-ready/, label);
        await dst.s.playCard(index, 0);
        assert.deepEqual([d.turnNum, d.hand.length, d.energy], [1, handSize - 1, energy - 1], label);
      }
    }
  }

  // The host has already spent next-turn counters when the guest sends support.
  for (const host of [true, false]) {
    const p = supportPeer(host);
    const { s, g, mp } = p;
    await s.startCombatFromSnapshot(supportRoom());
    const c = g.combat;
    c._mpEndTurnDone = { p2: 1 };
    c.block = 19;
    c.nextTurnExtraEnergy = 1;
    if (!host) c.pendingEnemyPhaseStart = { turnNum: 1, enemies: c.enemies };
    const banners = [];
    s.showTurnBanner = async title => {
      banners.push(title);
      if (title === '敵方回合' && !host) {
        // The next round already started on the host. Even buffs must wait until after enemy attacks.
        s.mpHandleCombatEvent({ event: 'ROUND_START', payload: { turnNum: 2, enemies: c.enemies } });
        await receive(p, { kind: 'batch', turnNum: 2, block: 12, dex: 2, artifact: 1 });
        await receive(p, { kind: 'batch', block: 4, draw: 1 }); // legacy sender
        await receive(p, { kind: 'potion', turnNum: 2, potionId: 'pot_block' });
        assert.deepEqual([c.block, c.dexterity, c.artifact, c.nextTurnExtraDraw], [19, 0, 0, 0]);
      }
      if (title !== '我方回合') return;
      assert.equal(c.turnNum, 2);
      assert.equal(c.nextTurnExtraEnergy, 0);
      if (host) assert.ok(p.sent.some(m => m.event === 'ROUND_START' && m.payload.turnNum === 2));
      await receive(p, { ...quantum, turnNum: 2 });
      await receive(p, { kind: 'batch', turnNum: 2, energy: 1, draw: 1, str: 2 });
      await receive(p, { kind: 'potion', turnNum: 2, potionId: 'pot_energy' });
    };
    await s.endPlayerTurn({ mpExecuteNow: true });
    assert.deepEqual(banners, ['敵方回合', '我方回合']);
    assert.deepEqual([c.turnNum, c.energy, c.hand.length, c.block, c.bonusStr, c.dexterity, c.artifact],
      [2, c.maxEnergy + 6, host ? 8 : 9, host ? 0 : 28, 2, host ? 0 : 2, host ? 0 : 1]);
    assert.equal(c.nextTurnExtraEnergy + c.nextTurnExtraDraw, 0);
    assert.equal(c.pendingNextTurnPotions?.length || 0, 0);
    assert.ok(!mp.localTurnEnded && !c.resolvingRound && !vm.runInContext('isBusy', s));
    await s.endPlayerTurn();
    assert.ok(mp.localTurnEnded);
    const energy = c.energy, handSize = c.hand.length;
    await receive(p, { ...quantum, turnNum: 2, block: 7 });
    assert.deepEqual([mp.localTurnEnded, c.turnNum, c.energy, c.hand.length],
      [true, 2, energy + 2, Math.min(10, handSize + 2)]);
    assert.deepEqual([c.nextTurnExtraEnergy, c.nextTurnExtraDraw, c.block], [0, 0, host ? 7 : 35]);
  }

  // Healing and legacy single effects also apply while waiting for the other player.
  {
    const p = supportPeer(false);
    await p.s.startCombatFromSnapshot(supportRoom());
    p.g.hp = p.g.maxHp - 5;
    await p.s.endPlayerTurn();
    await receive(p, { kind: 'batch', heal: 3 });
    assert.equal(p.g.hp, p.g.maxHp - 2);
    const c = p.g.combat;
    await receive(p, { kind: 'energy', amount: 2 });
    await receive(p, { kind: 'draw', amount: 1 });
    assert.deepEqual([c.energy, c.hand.length, c.nextTurnExtraEnergy, c.nextTurnExtraDraw],
      [c.maxEnergy + 2, 6, 0, 0]);
    assert.ok(p.mp.localTurnEnded && p.mp.turnReadyMap.p2);
    await p.s.endPlayerTurn(); // Click the waiting button to cancel.
    await p.s.playCard(5, 0);
    assert.deepEqual([c.energy, c.hand.length], [c.maxEnergy + 1, 5]);
    await p.s.endPlayerTurn();
    assert.ok(p.mp.localTurnEnded && p.getEl('btn-end-turn').classList.contains('mp-waiting'));
    assert.deepEqual(p.sent.filter(m => m.type === 'TURN_READY').map(m => m.ready), [true, false, true]);
  }

  // A server readiness snapshot following the card must not undo a forced end.
  for (const flag of ['_mpInquisitorLocked', 'resolvingRound', 'beforeEnemyPhase']) {
    const p = supportPeer(false);
    await p.s.startCombatFromSnapshot(supportRoom());
    const c = p.g.combat;
    await p.s.endPlayerTurn();
    c[flag] = true;
    p.sent.length = 0;
    await receive(p, quantum);
    p.s.mpHandleTurnReadyUpdate({ readyMap: { p1: false, p2: false }, allAliveReady: false });
    assert.ok(c[flag] && p.mp.localTurnEnded, flag);
    assert.ok(!p.sent.some(m => m.type === 'TURN_READY'), flag);
    assert.deepEqual([c.energy, c.hand.length, c.nextTurnExtraEnergy, c.nextTurnExtraDraw],
      [c.maxEnergy, 5, 2, 2], flag);
  }

  // The guest may be in a shared event, in the intro or mid-draw when turn one support arrives.
  {
    const p = supportPeer(false);
    const { s, g, mp } = p;
    const room = supportRoom();
    mp.eventVote = {};
    s.mpHandleCombatEvent({ event: 'COMBAT_INIT', payload: { ...room, nodeId: g.currentNodeId, act: g.act } });
    assert.ok(mp.queuedCombatInit && !g.combat);
    await receive(p, { ...quantum, turnNum: 1 });
    await receive(p, { ...quantum, turnNum: 1, combatSeed: 812 });
    await receive(p, { ...quantum, turnNum: 1, mpAttempt: 1 });
    mp.eventVote = null;
    const queued = mp.queuedCombatInit;
    mp.queuedCombatInit = null;
    s.showTurnBanner = async () => receive(p, { kind: 'batch', turnNum: 1, block: 5 });
    let duringDraw = false;
    s.animSleep = async ms => {
      if (duringDraw || ms !== 48) return;
      duringDraw = true;
      await receive(p, { kind: 'batch', turnNum: 1, block: 4, draw: 1 });
      assert.equal(g.combat.hand.length, 1);
    };
    await s.startCombatFromSnapshot(queued);
    const c = g.combat;
    assert.ok(duringDraw);
    assert.deepEqual([c.energy, c.hand.length, c.block], [c.maxEnergy + 2, 8, 9]);
    await receive(p, { ...quantum, combatSeed: 812 });
    await receive(p, { ...quantum, mpAttempt: 1 });
    assert.deepEqual([c.energy, c.hand.length], [c.maxEnergy + 2, 8]);
    for (const flag of ['riftEyeActive', 'drawLocked']) {
      c[flag] = true;
      await receive(p, quantum);
      assert.equal(c.hand.length, 8);
      c[flag] = false;
    }
    c.hand.push(c.drawPile.pop());
    await receive(p, quantum);
    assert.deepEqual([c.hand.length, c.energy], [10, c.maxEnergy + 8]);
    assert.equal(c.nextTurnExtraDraw + c.nextTurnExtraEnergy, 0);
  }

  // A local card draw, two ally draws and a potion must never share an animation or a draw counter.
  {
    const p = supportPeer(true);
    const { s, g, toasts, ref } = p;
    await s.startCombatFromSnapshot(supportRoom());
    const c = g.combat;
    c.hand = [s.cloneCard('des_mp_feistel_link')];
    let resume, active = 0, peak = 0;
    const draw = s.drawCardSequence;
    s.drawCardSequence = async (...args) => {
      peak = Math.max(peak, ++active);
      await draw(...args);
      active--;
    };
    s.animSleep = ms => ms === 48 && !resume ? new Promise(resolve => { resume = resolve; }) : Promise.resolve();
    const playing = s.playCard(0, 0);
    assert.ok(resume);
    await receive(p, quantum);
    await receive(p, quantum);
    await receive(p, { kind: 'potion', potionId: 'pot_swift' });
    assert.equal(c.hand.length, 1);
    resume();
    await playing;
    assert.equal(peak, 1);
    assert.equal(c.hand.length, 8);
    assert.equal(c.energy, c.maxEnergy + 4);
    assert.equal(toasts.filter(t => t.includes('量子糾纏') && t.includes('抽2')).length, 2);
    assert.ok(!vm.runInContext('isBusy', s));
    c.hand.length = 0;
    resume = null;
    const first = receive(p, quantum);
    g.relics = ['rel_cipher_wedge'];
    s.triggerCipherWedge(c, { fromAllyName: '隊友', immediateDraw: true });
    await receive(p, quantum);
    assert.ok(resume && vm.runInContext('isBusy', s));
    await s.endPlayerTurn({ mpExecuteNow: true });
    assert.equal(c.turnNum, 1);
    resume();
    await first;
    assert.equal(c.hand.length, 5);
    assert.equal(peak, 1);
    assert.ok(!vm.runInContext('isBusy', s));
    c.hand.length = 0;
    c.drawPile = Array.from({ length: 10 }, () => s.cloneCard('des_strike'));
    resume = null;
    const independent = s.drawCardsAnimated(2, ref.getToken());
    await receive(p, quantum);
    assert.equal(c.hand.length, 1);
    resume();
    await independent;
    assert.equal(c.hand.length, 4);
    assert.equal(peak, 1);
    c.hand.length = 0;
    resume = null;
    const stale = receive(p, quantum);
    await receive(p, quantum);
    const releaseOld = resume;
    const previousToken = ref.getToken();
    await s.startCombatFromSnapshot({ ...supportRoom(), mpAttempt: 3 });
    assert.notEqual(ref.getToken(), previousToken);
    releaseOld();
    await stale;
    assert.deepEqual([g.combat.energy, g.combat.hand.length], [g.combat.maxEnergy, 5]);
  }

  // Future-turn revival must initialize the missed hand before later support in the same turn.
  {
    const p = supportPeer(false);
    const { s, g, mp } = p;
    await s.startCombatFromSnapshot(supportRoom());
    const c = g.combat;
    mp.localDowned = true;
    g.hp = 0;
    await receive(p, { kind: 'potion', potionId: 'pot_regen', turnNum: 2 });
    await receive(p, { ...quantum, turnNum: 2 });
    assert.ok(mp.localDowned);
    s.mpHandleCombatEvent({ event: 'ROUND_START', payload: { turnNum: 2, enemies: c.enemies } });
    await new Promise(resolve => setImmediate(resolve));
    assert.ok(!mp.localDowned && g.hp > 0);
    assert.deepEqual([c.turnNum, c.energy, c.hand.length], [2, c.maxEnergy + 2, 7]);
    assert.ok(!vm.runInContext('isBusy', s));
  }

  // Modal potions never leave the belt. Turn-sensitive effects survive a finished hand.
  {
    const peer = makeSandbox();
    const { sandbox, ref, sent, getEl, toasts } = peer;
    const g = startCheckpointRun(peer, true);
    await sandbox.startCombatFromSnapshot(sandbox.createEncounterRoomData('enemy'));
    const c = g.combat;
    g.potions = ['pot_attack', 'pot_skill', 'pot_power', 'pot_colorless'];
    ref.MP.players[1].state.turnReady = true;
    sandbox.mpOpenAllySupport('p2');
    const pop = getEl('mp-ally-support-pop').innerHTML;
    assert.match(pop, /mp-support-ended-tag/);
    assert.match(pop, /選牌藥水僅限自己使用/);
    for (const [i, pid] of g.potions.entries()) {
      assert.ok(!vm.runInContext('MP_SUPPORT_POTIONS', sandbox).has(pid));
      sandbox.mpSendAllySupport('p2', 'potion', i);
      assert.equal(g.potions[i], pid);
    }
    assert.ok(!sent.some(m => m.event === 'ALLY_SUPPORT'));
    const support = payload => sandbox.mpHandleAllySupport({ fromPlayerId: 'p2', payload });
    const before = { hand: c.hand.length, energy: c.energy, block: c.block };
    await sandbox.endPlayerTurn();
    await support({ kind: 'potion', potionId: 'pot_artifact' });
    assert.ok(ref.MP.localTurnEnded && ref.MP.turnReadyMap[ref.MP.playerId]);
    assert.deepEqual([c.artifact, c.nextTurnExtraDraw, c.hand.length], [1, 1, before.hand]);
    c._mpInquisitorLocked = true;
    await support({ kind: 'batch', energy: 1, draw: 1, block: 6, artifact: 1, str: 2, dex: 3 });
    assert.ok(toasts.some(t => t.includes('⏳ 下回 +1能 / +1抽')));
    assert.equal(c.block, before.block + 6);
    assert.equal(c.bonusStr, 2);
    assert.equal(c.dexterity, 3);
    await support({ kind: 'energy', amount: 2 });
    c._mpInquisitorLocked = false;
    ref.MP.localTurnEnded = false;
    c.beforeEnemyPhase = true;
    await support({ kind: 'draw', amount: 1 });
    assert.equal(c.artifact, 2);
    c.beforeEnemyPhase = false;
    c.resolvingRound = true;
    const deferred = ['pot_swift', 'pot_energy', 'pot_memory', 'pot_blessing', 'pot_overclock'];
    for (const potionId of deferred) await support({ kind: 'potion', potionId });
    assert.equal(c.pendingNextTurnPotions.length, deferred.length);
    assert.equal(c.nextTurnExtraDraw, 3);
    assert.equal(c.nextTurnExtraEnergy, 3);
    assert.equal(c.energy, before.energy);
    assert.equal(c.hand.length, before.hand);
    const applied = [];
    sandbox.applyCombatPotion = async (pot, idx) => {
      assert.equal(idx, -1);
      assert.equal(c.turnNum, 2);
      assert.equal(c.hand.length, 8);
      assert.equal(c.energy, c.maxEnergy + 3);
      applied.push(pot.id);
    };
    c.resolvingRound = false;
    c._mpEndTurnDone = { p2: 1 };
    c.enemies = [c.enemies[0]];
    c.enemies[0].intent = { cat: 'defend', blk: 5 };
    await sandbox.endPlayerTurn({ mpExecuteNow: true });
    assert.deepEqual(applied, deferred);
    assert.equal(c.pendingNextTurnPotions.length, 0);
    assert.equal(c.nextTurnExtraDraw + c.nextTurnExtraEnergy, 0);
  }

  // Campfire eligibility is rechecked at click time and on delivery.
  {
    const h = makeSandbox();
    const G = startCheckpointRun(h, true);
    const { sandbox: s, ref: { MP }, sent, getEl, toasts } = h;
    s.showScreen('scr-rest');
    const ally = MP.players[1];
    MP.players.push({ ...ally, playerId: 'p3', state: { hp: 80, maxHp: 80 } });
    let spent = 0;
    s.finishNode = () => spent++;
    for (const [online, state, tag] of [
      [false, {}, 'is-ally-offline'], [true, { hp: 76 }, 'is-ally-full'],
      [true, { screen: 'scr-combat' }, 'is-ally-away'], [true, { nodeId: 'other' }, 'is-ally-away']
    ]) {
      ally.online = online;
      ally.state = { hp: 30, maxHp: 76, nodeId: G.currentNodeId, screen: 'scr-map', ...state };
      s.mpRenderRestPanel();
      assert.match(getEl('mp-rest-ally-panel').innerHTML, new RegExp(tag + '" disabled'));
      s.mpSendCampfireMend('p2', 23);
    }
    ally.state.nodeId = G.currentNodeId;
    MP.ws.readyState = 3;
    s.mpSendCampfireMend('p2', 23);
    assert.equal(spent, 0);
    MP.ws.readyState = 1;
    s.mpSendCampfireMend('p2', 23);
    assert.equal(spent, 1);
    assert.equal(G.mpStats.supportCount, 1);
    const msg = sent.find(m => m.event === 'CAMPFIRE_MEND');
    assert.equal(msg.payload.nodeId, G.currentNodeId);
    assert.equal(msg.payload.act, G.act);
    const mend = change => s.mpHandleRoomEvent({ ...msg, payload: { ...msg.payload, ...change } });
    G.hp = G.maxHp - 3;
    mend({ act: G.act + 1 });
    mend({ nodeId: 'elsewhere' });
    G.combat = {};
    mend({});
    G.combat = null;
    s.showScreen('scr-combat');
    mend({});
    assert.equal(G.hp, G.maxHp - 3);
    s.showScreen('scr-map');
    mend({});
    assert.equal(G.hp, G.maxHp);
    assert.match(toasts.at(-1), /[+]3 HP/);
    const count = toasts.length;
    mend({});
    assert.equal(toasts.length, count);
  }

  // The party grant can precede loot construction or arrive after opening the map.
  for (const timing of ['early', 'loot', 'map']) {
    const h = makeSandbox();
    const G = startCheckpointRun(h, true);
    const s = h.sandbox;
    await s.startCombatFromSnapshot(s.createEncounterRoomData('elite'));
    for (const e of G.combat.enemies) e.hp = 0;
    G.combat.enemies[0].id = 'en_black_poodle';
    const joined = () => s.mpHandleRoomEvent({ event: 'POODLE_JOINED', payload: { nodeId: G.currentNodeId } });
    if (timing === 'early') joined();
    s.winCombat();
    const relic = G.lootState.items.find(it => it.type === 'relic');
    if (timing === 'early') {
      assert.ok(!relic);
      continue;
    }
    assert.equal(relic.relicId, 'rel_black_poodle');
    G.lootState.items = [relic];
    G._returnBattleLoot = timing === 'map' ? G.lootState : { items: [relic] };
    if (timing === 'map') s.showScreen('scr-map');
    joined();
    joined();
    assert.equal(G.relics.filter(id => id === 'rel_black_poodle').length, 1);
    assert.equal(G.lootState.items.length, 0);
    assert.equal(G._returnBattleLoot, null);
    assert.ok(h.getEl('btn-return-loot').hidden);
    if (timing === 'loot') {
      assert.equal(h.getEl('loot-proceed-btn').textContent, '前進 ➔');
      G.lootState.items.push(relic);
      s.claimLootItem(0);
      assert.match(h.toasts.at(-1), /已持有/);
      assert.equal(G.lootState.items.length, 0);
    }
  }

  for (const phase of ['shop', 'merchant', 'loot', 'rest', 'event', 'map']) {
    const h = makeSandbox();
    const G = startCheckpointRun(h, true);
    const { sandbox: s, ref: { MP }, sent } = h;
    const expectedKey = phase === 'merchant' ? 'shop' : phase;
    s.showScreen('scr-map');
    const state = sent.findLast(m => m.type === 'PLAYER_STATE').state;
    assert.equal(state.screen, 'scr-map');
    assert.equal(state.nodeId, G.currentNodeId);
    const ally = MP.players[1];
    MP.rosterByPlayerId.p2 = { checkpoint: { phase: 'shop' } };
    assert.equal(s.mpGetPlayerRoomActivity(ally).key, 'shop');
    MP.votes = { p1: Object.values(G.map.nodes).find(n => n.floor === 3).id };
    MP.votes.p2 = MP.votes.p1;
    assert.equal(s.mpGetPlayerRoomActivity(ally), null);
    ally.state.screen = 'scr-' + phase;
    assert.equal(s.mpGetPlayerRoomActivity(ally)?.key || 'map', expectedKey);
    delete MP.votes.p2;
    s.mpRenderMapBar();
    const bar = h.getEl('mp-map-bar');
    if (phase !== 'map') {
      assert.ok(bar.innerHTML.includes('data-activity="' + expectedKey + '"'));
      assert.match(bar.innerHTML, /mp-map-busy-warn/);
      assert.equal(s.mpResolveMapVotes(true), false);
      assert.match(bar.innerHTML, /is-armed.*強制出發/);
      h.runTimeouts(6000);
      assert.equal(MP.forceResolveArmedUntil, 0);
      assert.equal(s.mpResolveMapVotes(true), false);
      assert.ok(!sent.some(m => m.type === 'ENTER_NODE'));
    }
    assert.equal(s.mpResolveMapVotes(true), true);
    assert.equal(sent.filter(m => m.type === 'ENTER_NODE').length, 1);
    assert.equal(MP.forceResolveArmedUntil, 0);
  }

  // 6. CAMPFIRE_MEND & CHEST conflict tie-break
  {
    const { sandbox, ref, sent, setup } = makeSandbox();
    setup(true);
    sandbox.startMultiplayerRun({ seed: 606, settings: { ascension: 0, act1Variant: 'corridor' }, players: ref.MP.players });
    const G = ref.getG();
    G.currentNodeId = 'f2_n0';
    G.hp = 30;
    sandbox.mpHandleRoomEvent({ event: 'CAMPFIRE_MEND', fromPlayerId: 'p2', payload: { healAmount: 24, fromName: '隊友乙' } });
    assert.strictEqual(G.hp, 54, 'CAMPFIRE_MEND must heal recipient');

    sent.length = 0;
    sandbox.mpCreateAndBroadcastChestOffer('f2_n0');
    const offer = sent.find(m => m.event === 'CHEST_OFFER');
    assert.ok(offer && offer.payload.relicIds.length === 2, '2P chest offer should contain 2 distinct relics');
    const contestedRelic = offer.payload.relicIds[0];
    // Both players pick the SAME relic -> host tie-breaks and assigns remaining relic to loser
    sandbox.mpPickChestRelic(contestedRelic);
    sandbox.mpHandleRoomEvent({ event: 'CHEST_PICK', fromPlayerId: 'p2', payload: { nodeId: 'f2_n0', relicId: contestedRelic } });
    const resMsg = sent.find(m => m.event === 'CHEST_RESULT');
    assert.ok(resMsg, 'Host must emit CHEST_RESULT when all online players picked');
    const a1 = resMsg.payload.assignments.p1;
    const a2 = resMsg.payload.assignments.p2;
    assert.ok(a1 && a2 && a1 !== a2, 'Tie-break must assign distinct relics to both players');
    assert.strictEqual(resMsg.payload.contested.length, 1, 'Contested array should record the tie-break');
  }

  for (const hostMirror of [true,false]) {
    const h = makeSandbox(), g = makeSandbox();
    const H = startCheckpointRun(h, true, { ascension: 2 }), P = startCheckpointRun(g, false, { ascension: 2 });
    (hostMirror ? H : P).relics.push('rel_mirror');
    h.sandbox.mpCreateAndBroadcastChestOffer(H.currentNodeId);
    const offer = h.sent.find(m => m.event === 'CHEST_OFFER');
    const base = offer.payload.baseGold;
    assert.ok(base >= 35 && base <= 59);
    assert.equal(offer.payload.goldAmt, Math.round(base * 0.8));
    g.sandbox.mpHandleRoomEvent({ ...offer, fromPlayerId: 'p1' });
    assert.equal(g.ref.MP.chestOffer.baseGold, base);
    for (const peer of [h, g]) {
      peer.sandbox.mpRenderChestPanel();
      const mirror = (peer === h) === hostMirror;
      const panel = peer.getEl('mp-chest-panel').innerHTML;
      assert.equal(panel.includes('mp-chest-mirror-bonus'), mirror);
      assert.equal(peer.sandbox.mpCalcPersonalChestGold({ goldAmt: 40 }).totalGold, mirror ? 68 : 40);
    }
    h.sandbox.mpResolveChestOffer();
    const result = h.sent.find(m => m.event === 'CHEST_RESULT');
    assert.equal(result.payload.baseGold, base);
    g.sandbox.mpHandleRoomEvent({ ...result, fromPlayerId: 'p1' });
    assert.equal(H.lootState.items[0].amount, Math.round((base + (hostMirror ? 35 : 0)) * 0.8));
    assert.equal(P.lootState.items[0].amount, Math.round((base + (hostMirror ? 0 : 35)) * 0.8));
  }

  // 7. STS2-style multiplayer SL (Save & Quit -> Host from Save -> Claim Slot -> Resume) + sessionStorage reconnect
  {
    const host = makeSandbox();
    host.ls.setItem(host.ref.SAVE_KEY, '{"solo":"untouched"}');
    host.setup(true);
    host.sandbox.startMultiplayerRun({ seed: 707, settings: { ascension: 1, act1Variant: 'corridor' }, players: host.ref.MP.players });
    const HG = host.ref.getG();
    host.sandbox.openMainMap(true);
    HG.floor = 3;
    HG.hp = 52;
    HG.gold = 222;
    host.sandbox.mpHandleRoomEvent({
      event: 'PLAYER_SAVE_SYNC',
      fromPlayerId: 'p2',
      payload: {
        playerId: 'p2', slot: 1, name: '隊友乙', heroId: 'AES', isHost: false,
        checkpoint: { act: 1, nodeId: null, phase: 'map', revision: 0 },
        hp: 44, maxHp: 76, gold: 180, deck: [{ id: 'aes_strike', upgraded: true }], relics: ['rel_fips'], potions: [null, null, null]
      }
    });
    host.sandbox.mpSaveAndQuit();
    assert.strictEqual(host.ls.getItem(host.ref.SAVE_KEY), '{"solo":"untouched"}', 'MP save & quit must not touch solo save');
    assert.ok(host.ls.getItem(host.ref.MP_SAVE_KEY), 'Host must persist cs_mp_save_v1');
    assert.ok(!host.ss.getItem(host.ref.MP_SESSION_KEY), 'Closed rooms must not offer stale reconnect');
    assert.ok(host.sent.some(m => m.type === 'LEAVE'));

    // Reconnect banner renders on entry view
    host.ref.MP.roomCode = '';
    host.ref.MP.room = null;
    host.sandbox.mpRenderLobby();
    assert.ok(!host.getEl('mp-reconnect-banner').innerHTML.includes('M7KP'));
    assert.ok(host.getEl('mp-save-banner').innerHTML.includes('第 3 層'), 'Entry view should show STS2 save card');

    // Restore from host snapshot on WELCOME rejoin
    const savedSnap = JSON.parse(host.ls.getItem(host.ref.MP_SAVE_KEY));
    host.sandbox.mpHandleServerMessage({
      type: 'WELCOME',
      playerId: 'p1',
      reconnectToken: 'tok1',
      isHost: true,
      isRejoin: true,
      room: { roomCode: 'M7KP', status: 'in_run', hostId: 'p1', maxPlayers: 4, settings: savedSnap.settings, votes: {} },
      players: host.ref.MP.players,
      hostSnapshot: { savedAt: savedSnap.savedAt, data: savedSnap }
    });
    const restoredG = host.ref.getG();
    assert.ok(restoredG && restoredG.isMultiplayer, 'WELCOME rejoin should restore multiplayer run');
    assert.strictEqual(restoredG.hp, 52, 'Restored host HP matches saved snapshot');
    assert.strictEqual(restoredG.gold, 222, 'Restored host gold matches saved snapshot');
    assert.strictEqual(restoredG.floor, 3, 'Restored floor matches saved snapshot');

    // Teammate receives MP_RESUME_RUN with claimed slot
    const ally = makeSandbox();
    ally.setup(false);
    ally.sandbox.mpRestoreFromSnapshot(savedSnap, { p1: 0, p2: 1 });
    const AG = ally.ref.getG();
    assert.strictEqual(AG.hero.id, 'AES');
    assert.strictEqual(AG.hp, 44, 'Teammate restores exact saved HP');
    assert.strictEqual(AG.gold, 180, 'Teammate restores exact saved gold');
    assert.strictEqual(AG.deck[0].upgraded, true, 'Teammate restores upgraded card');
  }

  // Combat checkpoints precede all opening costs and survive both room resume paths.
  {
    const host = makeSandbox();
    const ally = makeSandbox();
    for (const client of [host, ally]) {
      client.setup(client === host);
      client.sandbox.startMultiplayerRun({ seed: 801, players: client.ref.MP.players });
      const G = client.ref.getG();
      G.currentNodeId = 'f1_n0';
      G.floor = 1;
      G.hp = client === host ? 52 : 44;
      G.lamentCharges = 2;
      G.potions = ['pot_block', 'pot_tainted', null];
      G.relics.push('rel_bloodkey', 'rel_salt', 'rel_red_mask', 'rel_toxic_stream');
    }
    const H = host.ref.getG();
    const room = host.sandbox.createEncounterRoomData('enemy');
    Object.assign(room, { combatSeed: 90871, _mpBroadcastInit: true });
    const openingHp = room.enemies[0].hp;
    await host.sandbox.startCombatFromSnapshot(room);
    const init = host.sent.findLast(message => message.event === 'COMBAT_INIT').payload;
    await ally.sandbox.startCombatFromSnapshot({ ...init, _mpCanonical: true });
    const originalDrawOrder = JSON.stringify([H.combat.hand, H.combat.drawPile].map(pile => pile.map(card => card.id)));
    const initialGuest = ally.sent.findLast(message => message.event === 'PLAYER_SAVE_SYNC');
    const forward = (message) => host.sandbox.mpHandleRoomEvent({ ...message, fromPlayerId: 'p2' });
    forward(initialGuest);
    host.runTimeouts(100);
    assert.equal(host.sent.findLast(m => m.type === 'HOST_SNAPSHOT').snapshot.roster[1].hp, 44);
    const locked = JSON.parse(host.ls.getItem(host.ref.MP_SAVE_KEY));
    assert.equal(locked.roster[0].hp, 52);
    assert.equal(locked.roster[0].lamentCharges, 2);
    assert.equal(locked.roomData.enemies[0].hp, openingHp);
    assert.equal(locked.roomData.enemies[0].poison, 0);
    assert.equal(locked.roomData.combatSeed, room.combatSeed);
    H.hp = 11;
    H.potions[0] = null;
    H.combat.enemies[0].hp = 0;
    H.combat.turnNum = 4;
    forward({ ...initialGuest, payload: {
      ...initialGuest.payload, hp: 2, potions: [null], checkpoint: { ...initialGuest.payload.checkpoint, revision: 99 }
    } });
    assert.deepEqual(JSON.parse(host.ls.getItem(host.ref.MP_SAVE_KEY)), locked);

    host.sandbox.mpHandleServerMessage({ type: 'PLAYER_CONNECTION', playerId: 'p2', online: true });
    const resume = host.sent.findLast(message => message.event === 'MP_RESUME_RUN');
    ally.sandbox.mpHandleRoomEvent({ ...resume, fromPlayerId: 'p1' });
    await new Promise(resolve => setImmediate(resolve));
    const R = host.ref.getG();
    assert.equal(R.hp, 49);
    assert.equal(ally.ref.getG().hp, 41);
    assert.equal(R.lamentCharges, 1);
    assert.equal(ally.ref.getG().lamentCharges, 1);
    assert.equal(R.potions[0], 'pot_block');
    assert.equal(R.combat.enemies[0].hp, openingHp);
    assert.equal(R.combat.enemies[0].poison, 3);
    assert.equal(R.combat.turnNum, 1);
    assert.equal(JSON.stringify([R.combat.hand, R.combat.drawPile].map(pile => pile.map(card => card.id))), originalDrawOrder);
    R.hp = 5;
    R.potions[1] = null;
    host.sandbox.mpSaveAndQuit();
    const saved = JSON.parse(host.ls.getItem(host.ref.MP_SAVE_KEY));
    assert.equal(saved.roster[0].hp, 52);
    assert.equal(saved.roster[0].potions[1], 'pot_tainted');
    assert.equal(saved.roomData.enemies[0].hp, openingHp);
    assert.deepEqual(host.sent.findLast(m => m.type === 'HOST_SNAPSHOT').snapshot, saved);

    const players = [host, ally].map((client, index) => ({
      playerId: `new-${index}`, slot: index, name: client.ref.MP.localName,
      heroId: saved.roster[index].heroId, isHost: index === 0, online: true
    }));
    for (const [index, client] of [host, ally].entries()) {
      client.setup(index === 0, players);
      Object.assign(client.ref.MP, { playerId: players[index].playerId, roomCode: 'NEW8' });
      Object.assign(client.ref.MP.room, { hostId: players[0].playerId, roomCode: 'NEW8' });
    }
    host.ref.MP.pendingResumeEmit = { snapshot: saved, assignments: { 'new-0': 0, 'new-1': 1 } };
    host.sandbox.mpHandleServerMessage({ type: 'RUN_STARTED', players });
    const reopened = host.sent.findLast(m => m.event === 'MP_RESUME_RUN');
    ally.sandbox.mpHandleRoomEvent({ ...reopened, fromPlayerId: 'new-0' });
    assert.equal(host.ref.MP.lastSaveSnapshot.roster[1].playerId, 'new-1');
    assert.equal(host.ref.getG().hp, 49);
    assert.equal(ally.ref.getG().hp, 41);
    assert.equal(ally.ref.getG().combat.combatSeed, room.combatSeed);

    const legacy = JSON.parse(JSON.stringify(saved));
    delete legacy.roster[0].checkpoint;
    legacy.roster[0].hp = 49;
    delete legacy.roomData.consumedLament;
    legacy.roomData.enemies[0].poison = 3;
    host.sandbox.mpRestoreFromSnapshot(legacy);
    assert.equal(host.ref.getG().hp, 49);
    assert.equal(host.ref.getG().combat.enemies[0].poison, 3);
  }

  // A1. A guest who missed Phase 2 victory finishes Act 1 from the epilogue checkpoint.
  {
    const host = makeSandbox();
    const guest = makeSandbox();
    const H = startCheckpointRun(host, true, { ascension: 5 });
    startCheckpointRun(guest, false, { ascension: 5 });
    const room = host.sandbox.createEncounterRoomData('boss', 2);
    await host.sandbox.startCombatFromSnapshot(room);
    await guest.sandbox.startCombatFromSnapshot({ ...room, combatSeed: H.combat.combatSeed });
    sendGuestCheckpoint(host, guest);
    host.sandbox.playTowerKnockdown = () => {};
    host.sandbox.winCombat();
    const snapshot = host.ref.MP.lastSaveSnapshot;
    assert.equal(snapshot.phase, 'epilogue');
    assert.equal(snapshot.battleVictory.bossPhase, 2);
    assert.equal(snapshot.roster[1].checkpoint.phase, 'combat');
    const legacy = JSON.parse(JSON.stringify(snapshot));
    delete legacy.battleVictory.bossPhase;
    for (const saved of [snapshot, legacy]) {
      const fresh = makeSandbox();
      fresh.setup(false);
      fresh.sandbox.playTowerKnockdown = () => fresh.sandbox.showScreen('scr-tower-epilogue');
      rejoinRun(fresh, saved);
      assert.equal(fresh.ref.getScreen(), 'scr-tower-epilogue');
      assert.equal(fresh.ref.getG().bossesDefeated, 1);
      assert.equal(fresh.ref.getG().combat.bossPhase, 2);
      assert.equal(fresh.ref.MP.localCheckpoint.checkpoint.phase, 'epilogue');
      assert.equal(fresh.ref.MP.waitingCombatInit, false);
    }
  }

  // A2. A short disconnect keeps each live room screen and resends the entry checkpoint.
  {
    const host = makeSandbox();
    const H = startCheckpointRun(host, true);
    host.sandbox.openMainMap(true);
    const mapSnapshot = host.ref.MP.lastSaveSnapshot;
    const openRooms = [
      ['scr-merchant', client => client.sandbox.enterMerchant(client.sandbox.generateShopData())],
      ['scr-shop', client => {
        client.sandbox.enterMerchant(client.sandbox.generateShopData());
        client.sandbox.browseMarket();
        client.ref.getG()._shopData.boughtCards.push(0);
      }],
      ['scr-event', client => {
        client.sandbox.openEventFromId('ev_royal_bath', false, 880);
        client.sandbox.mpSaveRoomCheckpoint('event', { eventId: 'ev_royal_bath', eventSeed: 880 });
        client.sandbox.runEventAction('bath_soak');
      }],
      ['scr-rest', client => {
        client.sandbox.showScreen('scr-rest');
        client.sandbox.mpSaveRoomCheckpoint('rest');
      }],
      ['scr-loot', client => {
        const gold = { id: 'gold', type: 'gold', amount: 15, label: '15 金幣', icon: '🪙' };
        client.sandbox.openLootScreen({ items: [gold, { ...gold, id: 'other_gold' }] });
        client.ref.getG().lootState.items.shift();
      }],
      ['scr-chest', client => client.sandbox.openChestRoom(client.sandbox.generateChestLoot())],
      ['scr-map', client => client.sandbox.openMainMap(true)]
    ];
    for (const [screen, open] of openRooms) {
      const guest = makeSandbox();
      const G = startCheckpointRun(guest, false);
      open(guest);
      G.gold += 21;
      const progress = JSON.stringify([G.gold, G.hp, G.bathVisits, G._shopData, G.lootState]);
      const checkpoint = JSON.parse(JSON.stringify(guest.ref.MP.localCheckpoint));
      const token = guest.ref.getToken();
      guest.sent.length = 0;
      rejoinRun(guest, mapSnapshot);
      assert.equal(guest.ref.getScreen(), screen);
      assert.strictEqual(guest.ref.getG(), G);
      assert.equal(guest.ref.getToken(), token);
      assert.equal(JSON.stringify([G.gold, G.hp, G.bathVisits, G._shopData, G.lootState]), progress);
      assert.equal(guest.sent.find(m => m.type === 'PLAYER_STATE').state.gold, G.gold);
      assert.deepEqual(guest.sent.find(m => m.event === 'PLAYER_SAVE_SYNC').payload, checkpoint);
    }

    host.sandbox.enterMerchant(host.sandbox.generateShopData());
    host.sandbox.browseMarket();
    H.gold -= 24;
    host.sent.length = 0;
    rejoinRun(host, { ...mapSnapshot, savedAt: 0 });
    assert.strictEqual(host.ref.getG(), H);
    assert.equal(host.ref.getScreen(), 'scr-shop');
    assert.equal(host.sent.find(m => m.type === 'PLAYER_STATE').state.gold, H.gold);
    assert.equal(host.sent.find(m => m.type === 'HOST_SNAPSHOT').snapshot.phase, 'shop');

    const nextNode = Object.values(H.map.nodes).find(node => node.floor === 3);
    for (const [act, nodeId, floor] of [[1, nextNode.id, nextNode.floor], [2, H.currentNodeId, H.floor]]) {
      const guest = makeSandbox();
      const G = startCheckpointRun(guest, false);
      rejoinRun(guest, { ...mapSnapshot, act, floor, currentNodeId: nodeId });
      assert.notStrictEqual(guest.ref.getG(), G);
      assert.equal(guest.ref.getG().act, act);
      assert.equal(guest.ref.getG().currentNodeId, nodeId);
    }

    const guest = makeSandbox();
    const G = startCheckpointRun(guest, false);
    await host.sandbox.startCombatFromSnapshot(host.sandbox.createEncounterRoomData('enemy'));
    const combat = host.ref.MP.lastSaveSnapshot;
    rejoinRun(guest, combat);
    assert.notStrictEqual(guest.ref.getG(), G);
    assert.equal(guest.ref.getScreen(), 'scr-combat');
    assert.equal(guest.ref.getG().combat.combatSeed, combat.roomData.combatSeed);
  }

  // A3. A guest can return to a campfire or event after the host has moved to the map.
  for (const phase of ['rest', 'event']) {
    const host = makeSandbox();
    const guest = makeSandbox();
    startCheckpointRun(host, true);
    const G = startCheckpointRun(guest, false);
    G.hp = 30;
    G.potions = [null, null, null];
    const eventData = { eventId: 'ev_tainted_potion', eventSeed: 349823 };
    for (const client of [host, guest]) {
      if (phase === 'rest') client.sandbox.showScreen('scr-rest');
      else client.sandbox.openEventFromId(eventData.eventId, false, eventData.eventSeed);
      client.sandbox.mpSaveRoomCheckpoint(phase, phase === 'event' ? eventData : null);
    }
    if (phase === 'rest') host.sandbox.restHeal();
    else host.sandbox.runEventAction('tainted_take_one');
    assert.equal(host.ref.getScreen(), 'scr-map');
    assert.equal(host.ref.MP.lastSaveSnapshot.phase, phase);
    assert.equal(host.ref.MP.lastSaveSnapshot.roster[0].hp, 80);
    if (phase === 'event') assert.deepEqual(host.ref.MP.lastSaveSnapshot.roomData, eventData);
    else assert.equal(host.ref.MP.lastSaveSnapshot.roomData, null);
    const beforeGuestSync = host.ref.MP.lastSaveSnapshot;
    const personal = sendGuestCheckpoint(host, guest);
    if (phase === 'event') assert.deepEqual(personal.eventData, eventData);
    const snapshot = host.ref.MP.lastSaveSnapshot;
    assert.equal(snapshot.roster[1].checkpoint.phase, phase);
    assert.equal(snapshot.roster[1].hp, 30);
    const fresh = makeSandbox();
    fresh.setup(false);
    rejoinRun(fresh, snapshot);
    guest.ref.setG(null);
    rejoinRun(guest, beforeGuestSync);
    for (const restored of [fresh, guest]) {
      const R = restored.ref.getG();
      assert.equal(restored.ref.getScreen(), `scr-${phase}`);
      assert.equal(R.hp, 30);
      if (phase === 'rest') {
        restored.sandbox.restHeal();
        assert.equal(R.hp, 30 + Math.round(R.maxHp * 0.30));
      } else {
        assert.equal(R.eventSeed, eventData.eventSeed);
        assert.equal(R.taintedPotionEventPending, true);
        restored.sandbox.runEventAction('tainted_take_two');
        restored.sandbox.runEventAction('tainted_take_one');
        assert.equal(R.potions.filter(id => id === 'pot_tainted').length, 2);
      }
      assert.equal(restored.ref.getScreen(), 'scr-map');
      assert.equal(restored.ref.MP.localCheckpoint.checkpoint.phase, phase);
    }
  }

  // A4. Only active combat restarts when a teammate reconnects. Lee's credits have their own checkpoint.
  {
    const host = makeSandbox();
    const guest = makeSandbox();
    const H = startCheckpointRun(host, true);
    startCheckpointRun(guest, false);
    host.sandbox.startLeeCombatFx = guest.sandbox.startLeeCombatFx = () => {};
    const room = host.sandbox.createEncounterRoomData('final_boss');
    // Guest skips first. Neither client may apply opening relics or draw until START.
    let finishHost, finishGuest;
    host.sandbox.playLeeChamberIntro = () => new Promise(r => { finishHost = r; });
    guest.sandbox.playLeeChamberIntro = () => new Promise(r => { finishGuest = r; });
    H.relics = guest.ref.getG().relics = ['rel_salt'];
    const opening = host.sandbox.startCombatFromSnapshot({ ...room, _mpBroadcastInit: true });
    const init = host.sent.findLast(m => m.event === 'COMBAT_INIT');
    const joining = guest.sandbox.startCombatFromSnapshot({ ...init.payload, _mpCanonical: true });
    finishGuest(true);
    await new Promise(setImmediate);
    const ready = guest.sent.findLast(m => m.event === 'COMBAT_INTRO_READY');
    assert.equal(ready.toPlayerId, 'p1');
    assert.match(guest.getEl('mp-intro-sync-banner').textContent, /終焉 Lee/);
    host.sandbox.mpHandleCombatEvent({ ...ready, fromPlayerId: 'p2' });
    assert.ok(!host.sent.some(m => m.event === 'COMBAT_INTRO_START'));
    for (const p of [host, guest]) {
      const c = p.ref.getG().combat;
      assert.ok(c._mpIntroLocked && c.enemies[0].artifact === 2 && !c.hand.length);
    }
    finishHost(true);
    await opening;
    const start = host.sent.findLast(m => m.event === 'COMBAT_INTRO_START');
    assert.equal(start.payload.combatSeed, H.combat.combatSeed);
    guest.sandbox.mpHandleCombatEvent({ ...start, fromPlayerId: 'p1' });
    await joining;
    for (const p of [host, guest]) {
      const c = p.ref.getG().combat;
      assert.ok(!p.ref.MP.introWaiter && !c._mpIntroLocked && c.hand.length);
      assert.equal(c.enemies[0].artifact, 1, 'Opening salt consumes exactly one Lee artifact');
    }
    sendGuestCheckpoint(host, guest);
    const oldCombat = host.ref.MP.lastSaveSnapshot;
    const restored = makeSandbox();
    restored.setup(true);
    restored.sandbox.startLeeCombatFx = () => {};
    restored.sandbox.playLeeChamberIntro = () => assert.fail('Restored Lee combat replayed the intro');
    assert.ok(restored.sandbox.mpRestoreFromSnapshot(oldCombat));
    assert.ok(!restored.ref.MP.introWaiter);
    const reconnectGuest = () => host.sandbox.mpHandleServerMessage({ type: 'PLAYER_CONNECTION', playerId: 'p2', online: true });
    host.sent.length = 0;
    H.runRecorded = true;
    reconnectGuest();
    H.runRecorded = false;
    host.sandbox.showScreen('scr-loot');
    reconnectGuest();
    host.sandbox.showScreen('scr-combat');
    assert.ok(!host.sent.some(m => m.event === 'MP_RESUME_RUN'));
    host.sandbox.playLeeDreadEpilogue = () => assert.equal(host.ref.MP.lastSaveSnapshot.phase, 'lee_epilogue');
    host.sandbox.winCombat();
    const snapshot = host.ref.MP.lastSaveSnapshot;
    assert.equal(snapshot.phase, 'lee_epilogue');
    assert.equal(host.ref.getScreen(), 'scr-combat', 'Lee credits can start over the battle screen');
    host.ref.MP.lastSaveSnapshot = oldCombat;
    reconnectGuest();
    assert.strictEqual(host.ref.getG(), H);
    assert.ok(!host.sent.some(m => m.event === 'MP_RESUME_RUN'));
    for (const isHost of [true, false]) {
      const fresh = makeSandbox();
      fresh.setup(isHost);
      let epilogueStarts = 0;
      fresh.sandbox.playLeeDreadEpilogue = () => { epilogueStarts++; };
      rejoinRun(fresh, snapshot);
      assert.equal(epilogueStarts, 1);
      assert.equal(fresh.ref.getG().bossesDefeated, 1);
      assert.equal(fresh.ref.MP.localCheckpoint.checkpoint.phase, 'lee_epilogue');
      assert.ok(!fresh.sent.some(m => m.event === 'MP_RESUME_RUN'));
    }
  }

  // The 15 s intro fallback works for Lee, and quiet reconnection bypasses it.
  {
    const p = makeSandbox();
    const g = startCheckpointRun(p, true);
    p.sandbox.startLeeCombatFx = () => {};
    let plays = 0;
    p.sandbox.playLeeChamberIntro = async () => { plays++; return true; };
    const room = p.sandbox.createEncounterRoomData('final_boss');
    const opening = p.sandbox.startCombatFromSnapshot(room);
    await new Promise(setImmediate);
    assert.ok(p.ref.MP.introWaiter && !g.combat.hand.length);
    p.runTimeouts(15000);
    assert.ok(!p.ref.MP.introWaiter);
    await opening;
    assert.ok(g.combat.hand.length && p.sent.some(m => m.event === 'COMBAT_INTRO_START'));
    const restore = p.sandbox.startCombatFromSnapshot({ ...room, _mpQuietRestore: true });
    assert.equal(plays, 1);
    assert.ok(!p.ref.MP.introWaiter);
    await restore;
    assert.ok(g.combat.hand.length);
  }

  // A short reconnect cannot rewind a guest already in the next act.
  for (const act of [2, 3]) {
    const host = makeSandbox(), guest = makeSandbox();
    const H = startCheckpointRun(host, true), P = startCheckpointRun(guest, false);
    H.act = act - 1;
    host.sandbox.mpSaveRoomCheckpoint('loot', {});
    Object.assign(P, { act, floor: 0, currentNodeId: null });
    guest.sandbox.openMainMap(true);
    guest.sent.length = 0;
    rejoinRun(guest, host.ref.MP.lastSaveSnapshot);
    assert.equal(guest.ref.getG(), P);
    assert.equal(guest.ref.getScreen(), 'scr-map');
    assert.equal(guest.sent.find(m => m.event === 'PLAYER_SAVE_SYNC').payload.checkpoint.act, act);
  }

  // The host may reach an act map before or after the guest.
  for (const act of [2, 3]) {
    const host = makeSandbox(), guest = makeSandbox();
    const H = startCheckpointRun(host, true), P = startCheckpointRun(guest, false);
    const phases = act === 2 ? ['wang', 'shop', 'chest', 'loot'] : ['act3_lee_farewell'];
    Object.assign(H, { act, floor: 0, currentNodeId: null });
    host.sandbox.openMainMap(true);
    assert.equal(host.sandbox.mpPendingNeowPlayer().playerId, 'p2');
    assert.equal(host.sandbox.mpResolveMapVotes(true), false);
    assert.match(host.toasts.at(-1), act === 2 ? /王條悟/ : /終幕/);
    assert.match(host.getEl('mp-map-bar').innerHTML, /mp-act-start-wait/);
    const fresh = makeSandbox();
    fresh.setup(false);
    fresh.sandbox.playAct3LeeFarewell = () => {};
    rejoinRun(fresh, host.ref.MP.lastSaveSnapshot);
    assert.equal(fresh.ref.MP.localCheckpoint.checkpoint.phase, phases[0]);
    Object.assign(P, { act, floor: 0, currentNodeId: null });
    for (const phase of phases) {
      guest.sandbox.mpSaveRoomCheckpoint(phase, {});
      sendGuestCheckpoint(host, guest);
      const saved = host.ref.MP.rosterByPlayerId.p2.checkpoint;
      assert.equal(saved.phase, phase);
      assert.ok(host.sandbox.mpCheckpointApplies(saved, host.ref.MP.lastSaveSnapshot));
      assert.equal(host.sandbox.mpPendingNeowPlayer().playerId, 'p2');
      guest.sandbox.mpHandleMapNodeClick('blocked');
      assert.ok(!guest.sent.some(m => m.type === 'MAP_VOTE'));
    }
    let checked = 0;
    host.sandbox.mpCheckAutoResolveMapVotes = () => checked++;
    guest.sandbox.openMainMap(true);
    sendGuestCheckpoint(host, guest);
    assert.equal(checked, 1);
    assert.ok(!host.sandbox.mpPendingNeowPlayer());
    assert.ok(!host.getEl('mp-map-bar').innerHTML.includes('mp-act-start-wait'));
  }
  {
    const host = makeSandbox(), guest = makeSandbox();
    const H = startCheckpointRun(host, true), P = startCheckpointRun(guest, false);
    host.sandbox.mpSaveRoomCheckpoint('loot', {});
    Object.assign(P, { act: 2, floor: 0, currentNodeId: null });
    guest.sandbox.openMainMap(true);
    sendGuestCheckpoint(host, guest);
    Object.assign(H, { act: 2, floor: 0, currentNodeId: null });
    host.sandbox.openMainMap(true);
    assert.ok(!host.sandbox.mpPendingNeowPlayer());
  }
  for (const screen of ['scr-loot','scr-neow','scr-tower-epilogue','scr-act-transition']) {
    const guest = makeSandbox();
    const P = startCheckpointRun(guest, false);
    P.act = screen === 'scr-loot' ? 2 : 3;
    guest.sandbox.showScreen(screen);
    const map = guest.sandbox.buildFinalEndingMap();
    const nodeId = Object.values(map.nodes).find(n => n.floor === 1).id;
    const msg = { type: 'NODE_ENTERED', nodeId, act: 3, floor: 1, payload: { kind: 'rest' } };
    guest.sandbox.mpHandleServerMessage(msg);
    assert.equal(guest.ref.getScreen(), screen);
    assert.equal(guest.ref.MP.queuedNodeEntered.nodeId, nodeId);
    guest.sandbox.mpHandleServerMessage({ ...msg, act: 1, nodeId: 'stale' });
    Object.assign(P, { act: 3, floor: 0, map, currentNodeId: null });
    guest.sandbox.openMainMap(true);
    assert.equal(P.currentNodeId, nodeId);
    assert.equal(P.floor, 1);
    assert.equal(guest.ref.getScreen(), 'scr-rest');
    assert.equal(guest.ref.MP.queuedNodeEntered, null);
  }

  // Only the five route, combat and multi-round events wait for votes.
  // A guest still watching a transition may skip a whole combat.
  {
    const guest = makeSandbox();
    const G = startCheckpointRun(guest, false);
    const { sandbox: s, ref: { MP } } = guest;
    s.showScreen('scr-tower-epilogue');
    s.mpHandleServerMessage({ type: 'NODE_ENTERED', act: 3, nodeId: 'first' });
    s.mpHandleCombatEvent({ event: 'COMBAT_INIT', fromPlayerId: 'p1',
      payload: { act: 3, nodeId: 'first', combatSeed: 77 } });
    assert.equal(MP.queuedCombatInit.nodeId, 'first');
    s.mpHandleServerMessage({ type: 'NODE_ENTERED', act: 3, nodeId: 'rest' });
    assert.equal(MP.queuedCombatInit, null);
    MP.queuedCombatInit = { act: G.act + 1, nodeId: G.currentNodeId };
    s.startCombatFromSnapshot = () => assert.fail('stale combat');
    s.startPartyEncounter();
    assert.ok(MP.waitingCombatInit && !MP.queuedCombatInit);
  }

  const expedition = ['ev_mp_exchange', 'ev_mp_relay', 'ev_mp_mirror', 'ev_mp_oath', 'ev_mp_cache'];
  {
    const p = makeSandbox();
    const g = startCheckpointRun(p,true);
    g.unknownOdds = { enemy:0, shop:0, treasure:0 };
    for (const route of ['corridor','human_city']) for (const coop of [false,true]) {
      g.isMultiplayer = coop;
      g.act1Variant = route;
      const ids = new Set();
      for (let i=0; i<300; i++) {
        const vals = [0.99,i/300,0.5];
        ids.add(p.sandbox.planMapVisit({type:'event',floor:8}, () => vals.shift()).eventId);
      }
      for (const id of expedition) assert.equal(ids.has(id),coop,id);
    }
  }
  for (const eventId of expedition) {
    const host = makeSandbox(), replay = makeSandbox();
    const g = startCheckpointRun(host,true);
    g.hp = 20;
    g.potions = [null,null,null];
    host.sandbox.openEventFromId(eventId,false,234);
    host.sandbox.mpSaveRoomCheckpoint('event', { eventId, eventSeed:234 });
    host.getEl('ev-opts').children[1].onclick();
    assert.ok(host.sandbox.mpResolveEventVotes(true));
    const snap = host.ref.MP.lastSaveSnapshot;
    assert.equal(snap.eventDecisions.length, 1, eventId);
    replay.setup(true);
    assert.ok(replay.sandbox.mpRestoreFromSnapshot(snap));
    const outcome = g => JSON.stringify([g.hp,g.maxHp,g.gold,g.potions,g.deck.map(c=>[c.id,c.upgraded])]);
    assert.equal(outcome(replay.ref.getG()),outcome(g),eventId);
    const guest = makeSandbox();
    const other = startCheckpointRun(guest,false);
    other.hp = 20;
    other.potions = [null,null,null];
    guest.sandbox.openEventFromId(eventId,true,234);
    host.sandbox.mpSendEventState('p2');
    const state = host.sent.findLast(m => m.event === 'EVENT_VOTE_STATE');
    guest.sandbox.mpHandleRoomEvent({...state,fromPlayerId:'p1'});
    const once = outcome(other);
    guest.sandbox.mpHandleRoomEvent({...state,fromPlayerId:'p1'});
    assert.equal(outcome(other),once);
    assert.equal(guest.ref.MP.eventVote,null);
  }
  const sharedEvents = [...expedition, 'ev_black_poodle', 'ev_beast_arena', 'ev_face_fear', 'ev_hc_sewer_gate', 'ev_royal_bath'];
  for (const eventId of sharedEvents) {
    const host = makeSandbox(), guest = makeSandbox();
    for (const client of [host, guest]) {
      const G = startCheckpointRun(client, client === host);
      G.hp = 40;
      G.potions = [null, null, null];
      client.sandbox.openEventFromId(eventId, false, 123);
      assert.equal(client.getEl('mp-event-vote-bar').hidden, false);
      assert.equal(client.getEl('scr-event').dataset.mpEventMode, 'shared');
      assert.ok(client.sandbox.mpIsSharedEventSnapshot({ phase: 'event', roomData: { eventId } }));
    }
    const pick = (client, i) => client.getEl('ev-opts').children[i].onclick();
    const relay = () => host.sandbox.mpHandleRoomEvent({ ...guest.sent.findLast(m => m.event === 'EVENT_VOTE'), fromPlayerId: 'p2' });
    pick(guest, 1);
    relay();
    const choice = ['ev_face_fear','ev_hc_sewer_gate'].includes(eventId) ? 2 : 0;
    pick(guest, choice);
    relay();
    assert.equal(host.sandbox.mpEventVoteStatus().total, 1);
    assert.ok(!host.sent.some(m => m.event === 'EVENT_DECISION'));
    pick(host, choice);
    const decision = host.sent.find(m => m.event === 'EVENT_DECISION');
    assert.equal(decision.payload.isLottery, false);
    assert.equal(decision.payload.candidates[0].probability, 1);
    assert.equal(decision.payload.candidates[0].count, 2);
    guest.sandbox.mpHandleRoomEvent({ ...decision, fromPlayerId: 'p1' });
    if (eventId === 'ev_royal_bath') {
      relay();
      guest.sandbox.mpHandleRoomEvent({ ...decision, fromPlayerId: 'p1' });
      for (const client of [host, guest]) {
        assert.equal(client.ref.getG().bathVisits, 1);
        assert.equal(client.ref.MP.eventVote.key.voteRound, 1);
        assert.equal(client.sandbox.mpEventVoteStatus().total, 0);
        pick(client, 1);
      }
      relay();
      assert.equal(host.sent.findLast(m => m.event === 'EVENT_DECISION').payload.action, 'leave');
    }
  }
  for (const actions of [['bath_soak','bath_drink'], ['bath_soak','bath_drink','bath_soak']]) {
    const host = makeSandbox();
    startCheckpointRun(host, true);
    if (actions.length === 3) host.ref.MP.players.push({ playerId: 'p3', online: true, name: '丙' });
    host.sandbox.openEventFromId('ev_royal_bath');
    const key = host.ref.MP.eventVote.key;
    let animated = 0;
    host.sandbox.playCardUpgradeAnim = async () => {};
    host.sandbox.mpPlayEventLotteryAnimation = (decision, done) => {
      animated++;
      assert.equal(host.sandbox.mpResolveEventVotes(true), false);
      done();
      done();
    };
    actions.forEach((action, i) => host.sandbox.mpHandleRoomEvent({
      event: 'EVENT_VOTE', fromPlayerId: 'p' + (i + 1), payload: { ...key, action }
    }));
    const d = host.sent.find(m => m.event === 'EVENT_DECISION').payload;
    assert.equal(animated, 1);
    assert.equal(d.isLottery, true);
    assert.equal(d.candidates[0].probability, (actions.length - 1) / actions.length);
    assert.equal(d.candidates[1].probability, 1 / actions.length);
    assert.equal(host.sandbox.mpDrawEventAction(d.candidates, d.lotterySeed).action, d.action);
    let minority = 0;
    for (let seed = 1; seed <= 3000; seed++) {
      if (host.sandbox.mpDrawEventAction(d.candidates, seed).action === actions[1]) minority++;
    }
    assert.ok(Math.abs(minority / 3000 - 1 / actions.length) < 0.035);
  }
  {
    const host = makeSandbox();
    startCheckpointRun(host, true).hp = 40;
    const { sandbox: s, ref: { MP } } = host;
    s.openEventFromId('ev_royal_bath');
    const key = MP.eventVote.key;
    let finish;
    s.mpPlayEventLotteryAnimation = (_, done) => { finish = done; };
    s.mpApplyEventDecision({ ...key, votes: {}, action: 'bath_soak', isLottery: true });
    const early = { ...key, voteRound: 1, action: 'leave' };
    assert.equal(s.mpReceiveEventVote('p2', { ...early, voteRound: 2 }), false);
    assert.equal(s.mpReceiveEventVote('p2', { ...early, nodeId: 'elsewhere' }), false);
    assert.ok(s.mpReceiveEventVote('p2', early));
    finish();
    assert.equal(MP.eventVote.votes.p2, 'leave');
    assert.ok(s.mpReceiveEventVote('p1', early));
    assert.equal(host.sent.findLast(m => m.event === 'EVENT_DECISION').payload.voteRound, 1);
  }
  {
    const host = makeSandbox(), guest = makeSandbox();
    const H = startCheckpointRun(host, true), P = startCheckpointRun(guest, false);
    H.hp = 40;
    P.hp = 6;
    const max = P.maxHp;
    for (const client of [host, guest]) client.sandbox.openEventFromId('ev_royal_bath', false, 173);
    assert.equal(host.sandbox.mpResolveEventVotes(true), false);
    guest.getEl('ev-opts').children[0].onclick();
    assert.ok(!guest.sent.some(m => m.event === 'EVENT_VOTE'));
    assert.equal(guest.sandbox.eventUnavailable('bath_soak'), '生命值不足');
    host.getEl('ev-opts').children[0].onclick();
    host.getEl('mp-event-vote-bar').children[0].onclick();
    const d = host.sent.find(m => m.event === 'EVENT_DECISION');
    guest.sandbox.mpHandleRoomEvent({ ...d, fromPlayerId: 'p2' });
    assert.equal(P.bathVisits || 0, 0);
    guest.sandbox.mpPlayEventLotteryAnimation = (_, complete) => complete();
    guest.sandbox.mpHandleRoomEvent({ ...d, payload: { ...d.payload, isLottery: true }, fromPlayerId: 'p1' });
    assert.equal(P.hp, 6);
    assert.equal(P.maxHp, max);
    assert.equal(H.hp, 34);
    assert.equal(guest.ref.getScreen(), 'scr-event');
    assert.equal(guest.ref.MP.eventVote.key.voteRound, 1);
    assert.equal(host.ref.MP.eventVote.key.voteRound, 1);
    assert.equal(P.eventSeed, 173);
    assert.match(guest.getEl('mp-bath-protect-banner').textContent, /池邊暫歇/);
    assert.ok(!P._mpBathProtectedNotice && !P.runRecorded);
    P.hp = 7;
    P.isMultiplayer = false;
    guest.sandbox.runEventAction('bath_soak');
    assert.equal(P.hp, 7);
    assert.equal(P.bathVisits, 1);
  }
  for (const eventId of ['ev_tainted_potion', 'ev_assembly_court', 'ev_arena_bounty', 'ev_altar']) {
    const host = makeSandbox(), guest = makeSandbox();
    for (const c of [host, guest]) {
      const g = startCheckpointRun(c, c === host);
      g.hp = 30;
      g.gold = 100;
      g.potions = c === guest ? ['pot_block', 'pot_block', null] : [null, null, null];
      c.sandbox.playCardUpgradeAnim = async () => {};
      c.sandbox.openEventFromId('ev_royal_bath');
      c.sandbox.openEventFromId(eventId);
      assert.equal(c.getEl('scr-event').dataset.mpEventMode, 'personal');
      assert.equal(c.getEl('mp-event-vote-bar').hidden, true);
      assert.equal(c.ref.MP.eventVote, null);
      assert.ok(!c.sandbox.mpIsSharedEventSnapshot({ phase: 'event', roomData: { eventId } }));
      const events = vm.runInContext('GAME_DATA.events', c.sandbox);
      for (const ev of events) assert.equal(c.sandbox.mpIsSharedVoteEvent(ev.id), sharedEvents.includes(ev.id));
    }
    const H = host.ref.getG(), P = guest.ref.getG();
    host.getEl('ev-opts').children[eventId === 'ev_tainted_potion' ? 2 : 0].onclick();
    assert.equal(P.hp, 30);
    assert.equal(P.gold, 100);
    guest.getEl('ev-opts').children[eventId === 'ev_tainted_potion' ? 0 : eventId === 'ev_altar' ? 2 : 1].onclick();
    for (const c of [host, guest]) {
      assert.equal(c.sent.filter(m => m.event === 'EVENT_CHOICE').length, 1);
      assert.ok(!c.sent.some(m => m.event === 'EVENT_VOTE'));
    }
    if (eventId === 'ev_tainted_potion') {
      assert.equal(H.potions.filter(id => id === 'pot_tainted').length, 3);
      assert.equal(P.potions.filter(id => id === 'pot_tainted').length, 1);
    } else if (eventId === 'ev_assembly_court') {
      assert.equal(H.hp, 40);
      assert.equal(P.maxHp, 41);
    } else if (eventId === 'ev_arena_bounty') {
      assert.ok(H.gold > P.gold && P.hp > H.hp);
    } else {
      assert.equal(H.hp, 22);
      assert.equal(P.hp, 30);
    }
  }
  {
    const host = makeSandbox();
    startCheckpointRun(host, true);
    host.sandbox.eventUnavailable = a => a === 'leave' ? '' : '生命值不足';
    host.sandbox.openEventFromId('ev_royal_bath');
    const fallback = host.getEl('ev-opts').children.at(-1);
    assert.equal(fallback.dataset.eventAction, 'leave');
    fallback.onclick();
    host.sandbox.mpHandleServerMessage({ type: 'PLAYER_CONNECTION', playerId: 'p2', online: false });
    assert.equal(host.sent.find(m => m.event === 'EVENT_DECISION').payload.action, 'leave');
  }

  // A reconnecting guest replays only the missed bath rounds, then sees the current votes.
  {
    const host = makeSandbox(), guest = makeSandbox();
    const data = { eventId: 'ev_royal_bath', eventSeed: 455 };
    for (const client of [host, guest]) {
      startCheckpointRun(client, client === host).hp = 40;
      client.sandbox.openEventFromId(data.eventId, false, data.eventSeed);
      client.sandbox.mpSaveRoomCheckpoint('event', data);
    }
    sendGuestCheckpoint(host, guest);
    host.getEl('ev-opts').children[0].onclick();
    host.sandbox.mpResolveEventVotes(true);
    host.getEl('ev-opts').children[1].onclick();
    guest.ref.setG(null);
    rejoinRun(guest, host.ref.MP.lastSaveSnapshot);
    host.sandbox.mpHandleRoomEvent({ ...guest.sent.findLast(m => m.event === 'EVENT_VOTE_REQUEST'), fromPlayerId: 'p2' });
    const state = host.sent.findLast(m => m.event === 'EVENT_VOTE_STATE');
    assert.equal(state.toPlayerId, 'p2');
    for (let i = 0; i < 2; i++) guest.sandbox.mpHandleRoomEvent({ ...state, fromPlayerId: 'p1' });
    assert.equal(guest.ref.getG().hp, 34);
    assert.equal(guest.ref.MP.eventVote.key.voteRound, 1);
    assert.equal(guest.ref.MP.eventVote.votes.p1, 'leave');
  }
  for (const action of ['arena_hard', 'arena_elite']) {
    const host = makeSandbox(), guest = makeSandbox();
    for (const client of [host, guest]) {
      startCheckpointRun(client, client === host);
      client.sandbox.openEventFromId('ev_beast_arena');
      client.getEl('ev-opts').children.find(b => b.dataset.eventAction === action).onclick();
    }
    host.sandbox.mpHandleRoomEvent({ ...guest.sent.findLast(m => m.event === 'EVENT_VOTE'), fromPlayerId: 'p2' });
    const d = host.sent.find(m => m.event === 'EVENT_DECISION');
    let complete;
    if (action === 'arena_elite') {
      // Simulate a guest still highlighting a split result when COMBAT_INIT arrives.
      d.payload.isLottery = true;
      guest.sandbox.mpPlayEventLotteryAnimation = (_, done) => { complete = done; };
    }
    for (let i = 0; i < 2; i++) guest.sandbox.mpHandleRoomEvent({ ...d, fromPlayerId: 'p1' });
    if (!complete) assert.equal(guest.ref.MP.waitingCombatInit, true);
    const init = host.sent.filter(m => m.event === 'COMBAT_INIT');
    assert.equal(init.length, 1);
    guest.sandbox.mpHandleCombatEvent({ ...init[0], fromPlayerId: 'p1' });
    if (complete) {
      assert.ok(guest.ref.MP.queuedCombatInit);
      complete();
      assert.equal(guest.ref.MP.queuedCombatInit, null);
    }
    await new Promise(resolve => setImmediate(resolve));
    for (const client of [host, guest]) assert.equal(client.ref.getScreen(), 'scr-combat');
  }

  // A5. Shared adoption and repeatable event actions preserve the pre-event checkpoint.
  {
    const host = makeSandbox();
    const guest = makeSandbox();
    const H = startCheckpointRun(host, true);
    const G = startCheckpointRun(guest, false);
    const eventData = { eventId: 'ev_black_poodle', eventSeed: 513 };
    for (const client of [host, guest]) {
      client.sandbox.openEventFromId(eventData.eventId, false, eventData.eventSeed);
      client.sandbox.mpSaveRoomCheckpoint('event', eventData);
    }
    sendGuestCheckpoint(host, guest);
    const before = JSON.stringify(host.ref.MP.lastSaveSnapshot);
    const guestBefore = JSON.stringify(guest.ref.MP.localCheckpoint);
    host.sent.length = 0;
    guest.sent.length = 0;
    host.getEl('ev-opts').children[0].onclick();
    host.sandbox.mpResolveEventVotes(true);
    const decision = host.sent.find(m => m.event === 'EVENT_DECISION');
    const poodleJoined = host.sent.find(m => m.event === 'POODLE_JOINED');
    assert.ok(decision && poodleJoined);
    guest.sandbox.mpHandleRoomEvent({ ...poodleJoined, fromPlayerId: 'p1' });
    guest.sandbox.mpHandleRoomEvent({ ...decision, fromPlayerId: 'p1' });
    assert.equal(H.relics.filter(id => id === 'rel_black_poodle').length, 1);
    assert.equal(G.relics.filter(id => id === 'rel_black_poodle').length, 1);
    assert.equal(JSON.stringify(host.ref.MP.lastSaveSnapshot), before);
    assert.equal(JSON.stringify(guest.ref.MP.localCheckpoint), guestBefore);
    assert.ok(!guest.sent.some(m => m.event === 'PLAYER_SAVE_SYNC'));
    assert.equal(guest.getEl('ev-result').style.display, 'block');
    host.sandbox.finishNode();
    assert.equal(host.ref.getScreen(), 'scr-map');
    assert.equal(host.ref.MP.lastSaveSnapshot.phase, 'event');
    assert.ok(!host.ref.MP.lastSaveSnapshot.roster[0].relics.includes('rel_black_poodle'));
    const fresh = makeSandbox();
    fresh.setup(false);
    rejoinRun(fresh, host.ref.MP.lastSaveSnapshot);
    assert.equal(fresh.ref.getScreen(), 'scr-event');
    assert.ok(!fresh.ref.getG().relics.includes('rel_black_poodle'));
    assert.ok(!fresh.ref.MP.localCheckpoint.relics.includes('rel_black_poodle'));
    // While host is still online on the map, a reconnecting guest replays host's decision via EVENT_VOTE_REQUEST/STATE.
    host.sandbox.mpHandleRoomEvent({ ...fresh.sent.findLast(m => m.event === 'EVENT_VOTE_REQUEST'), fromPlayerId: 'p2' });
    fresh.sandbox.mpHandleRoomEvent({ ...host.sent.findLast(m => m.event === 'EVENT_VOTE_STATE'), fromPlayerId: 'p1' });
    assert.equal(fresh.getEl('ev-result').style.display, 'block');
    assert.ok(fresh.ref.getG().relics.includes('rel_black_poodle'));
    guest.sandbox.finishNode();
    assert.equal(guest.ref.getScreen(), 'scr-map');
    assert.equal(guest.ref.MP.localCheckpoint.checkpoint.phase, 'event');
    assert.ok(!guest.ref.MP.localCheckpoint.relics.includes('rel_black_poodle'));
  }

  // Non-battle loot remains part of the opening event until the map.
  {
    const host = makeSandbox();
    const H = startCheckpointRun(host, true);
    const data = { eventId: 'ev_arena_bounty', eventSeed: 913 };
    H.gold = 92;
    host.sandbox.openEventFromId(data.eventId, false, data.eventSeed);
    host.sandbox.mpSaveRoomCheckpoint('event', data);
    host.sandbox.runEventAction('bounty_cards');
    assert.equal(host.ref.getScreen(), 'scr-loot');
    assert.ok(H.gold > 92);
    host.sandbox.mpSaveAndQuit();
    const saved = JSON.parse(host.ls.getItem(host.ref.MP_SAVE_KEY));
    assert.equal(saved.phase, 'event');
    assert.equal(saved.roster[0].gold, 92);
    const fresh = makeSandbox();
    fresh.setup(true);
    rejoinRun(fresh, saved);
    assertEventOpening(fresh, data);
    assert.equal(fresh.ref.getG().gold, 92);
  }

  // Exercise shared decisions through both sides of the relay, including cached guest saves.
  for (const action of ['arena_flee', 'poodle_adopt', 'poodle_fight', 'guest_first']) {
    const host = makeSandbox();
    const guest = makeSandbox();
    const data = { eventId: action === 'arena_flee' ? 'ev_beast_arena' : 'ev_black_poodle', eventSeed: 231 };
    for (const client of [host, guest]) {
      const G = startCheckpointRun(client, client === host);
      G.hp = 42;
      G.gold = client === host ? 90 : 71;
      G.potions[0] = 'pot_block';
      G.lamentCharges = 2;
      client.sandbox.openEventFromId(data.eventId, false, data.eventSeed);
      client.sandbox.mpSaveRoomCheckpoint('event', data);
    }
    sendGuestCheckpoint(host, guest);
    const online = () => host.sandbox.mpHandleServerMessage({ type: 'PLAYER_CONNECTION', playerId: 'p2', online: true });
    online();
    assert.ok(!host.sent.some(m => m.event === 'MP_RESUME_RUN'));
    const relay = event => ({ ...host.sent.findLast(m => m.event === event), fromPlayerId: 'p1' });
    host.getEl('ev-opts').children[action === 'poodle_fight' ? 1 : 0].onclick();
    host.sandbox.mpResolveEventVotes(true);
    guest.sandbox.mpHandleRoomEvent(relay('EVENT_DECISION'));
    if (action === 'poodle_fight') {
      guest.sandbox.mpHandleCombatEvent(relay('COMBAT_INIT'));
      await new Promise(resolve => setImmediate(resolve));
      for (const client of [host, guest]) {
        assert.equal(client.ref.getScreen(), 'scr-combat');
        const G = client.ref.getG();
        G.hp = 9;
        G.potions[0] = null;
        G.lamentCharges = 0;
        client.ref.MP.turnReadyMap = { p1: true };
      }
    } else if (action === 'arena_flee') {
      for (const client of [host, guest]) {
        assert.equal(client.ref.getScreen(), 'scr-loot');
        assert.equal(client.ref.getG().gold, 0);
      }
    } else {
      assert.equal(host.getEl('ev-result').style.display, 'block');
      if (action === 'guest_first') {
        guest.sandbox.finishNode();
        assert.equal(guest.ref.getScreen(), 'scr-map');
        assert.equal(guest.ref.MP.localCheckpoint.checkpoint.phase, 'event');
        assert.equal(host.ref.MP.lastSaveSnapshot.roster[1].checkpoint.phase, 'event');
        assert.ok(!host.ref.MP.lastSaveSnapshot.roster[1].relics.includes('rel_black_poodle'));
      }
    }
    const opening = host.ref.MP.lastSaveSnapshot;
    assert.equal(opening.phase, 'event');
    assert.equal(opening.roster[0].gold, 90);
    if (action !== 'poodle_fight') {
      const screen = host.ref.getScreen();
      online();
      assert.equal(host.ref.getScreen(), screen);
      assert.ok(!host.sent.some(m => m.event === 'MP_RESUME_RUN'));
      assert.equal(relay('EVENT_VOTE_STATE').toPlayerId, 'p2');
      if (action === 'poodle_adopt') {
        guest.ref.setG(null);
        rejoinRun(guest, opening);
        guest.sandbox.mpHandleRoomEvent(relay('EVENT_VOTE_STATE'));
        assert.ok(guest.ref.getG().relics.includes('rel_black_poodle'));
        assert.equal(guest.ref.MP.eventVote, null);
        continue;
      }
    }
    if (action === 'guest_first' || action === 'arena_flee') {
      host.ref.setG(null);
      rejoinRun(host, opening);
    } else {
      guest.ref.setG(null);
      rejoinRun(guest, opening);
      online();
    }
    assert.ok(relay('MP_RESUME_RUN').payload);
    guest.sandbox.mpHandleRoomEvent(relay('MP_RESUME_RUN'));
    for (const client of [host, guest]) {
      assertEventOpening(client, data);
      const G = client.ref.getG();
      assert.equal(G.sharedEvent, data.eventId);
      assert.equal(G.gold, client === host ? 90 : 71);
      assert.equal(G.hp, 42);
      assert.equal(G.potions[0], 'pot_block');
      assert.equal(G.lamentCharges, 2);
      assert.ok(!G.relics.includes('rel_black_poodle'));
      assert.equal(Object.keys(client.ref.MP.turnReadyMap).length, 0);
    }
    if (action === 'poodle_fight') {
      assert.ok(host.sent.some(m => m.type === 'RESET_TURN_READY'));
      host.getEl('ev-opts').children[1].onclick();
      host.sandbox.mpResolveEventVotes(true);
      await new Promise(resolve => setImmediate(resolve));
      host.sandbox.winCombat();
      const won = host.ref.MP.lastSaveSnapshot;
      assert.equal(won.phase, 'loot');
      assert.ok(won.roomData.battle && won.battleVictory);
      guest.ref.setG(null);
      rejoinRun(guest, won);
      assert.equal(guest.ref.getScreen(), 'scr-loot');
      assert.ok(guest.ref.getG().lootState.battle);
    }
  }

  // A shared event decision can arrive while the guest is disconnected.
  {
    const host = makeSandbox();
    const guest = makeSandbox();
    startCheckpointRun(host, true);
    const G = startCheckpointRun(guest, false);
    const eventData = { eventId: 'ev_beast_arena', eventSeed: 818 };
    for (const client of [host, guest]) {
      client.sandbox.openEventFromId(eventData.eventId, false, eventData.eventSeed);
      client.sandbox.mpSaveRoomCheckpoint('event', eventData);
    }
    sendGuestCheckpoint(host, guest);
    host.getEl('ev-opts').children[0].onclick();
    host.sandbox.mpResolveEventVotes(true);
    assert.equal(host.ref.MP.lastSaveSnapshot.phase, 'event');
    host.sandbox.openMainMap(true);
    assert.equal(host.ref.getScreen(), 'scr-map');
    assert.equal(host.ref.MP.lastSaveSnapshot.phase, 'event');
    rejoinRun(guest, host.ref.MP.lastSaveSnapshot);
    assert.strictEqual(guest.ref.getG(), G);
    assert.equal(guest.ref.getScreen(), 'scr-event');
    host.sandbox.mpHandleRoomEvent({ ...guest.sent.findLast(m => m.event === 'EVENT_VOTE_REQUEST'), fromPlayerId: 'p2' });
    guest.sandbox.mpHandleRoomEvent({ ...host.sent.findLast(m => m.event === 'EVENT_VOTE_STATE'), fromPlayerId: 'p1' });
    assert.equal(guest.ref.getScreen(), 'scr-loot');
    assert.equal(G.gold, 0);
    assert.equal(G.lootState.items[0].id, 'arena_flee_cards');
  }

  {
    const host = makeSandbox();
    const H = startCheckpointRun(host, true);
    H.hp = 40;
    const maxHp = H.maxHp;
    const eventData = { eventId: 'ev_royal_bath', eventSeed: 452 };
    const guest = makeSandbox();
    startCheckpointRun(guest, false);
    guest.sandbox.openEventFromId(eventData.eventId, false, eventData.eventSeed);
    guest.sandbox.mpSaveRoomCheckpoint('event', eventData);
    host.sandbox.openEventFromId(eventData.eventId, false, eventData.eventSeed);
    host.sandbox.mpSaveRoomCheckpoint('event', eventData);
    sendGuestCheckpoint(host, guest);
    const opening = host.ref.MP.lastSaveSnapshot;
    host.sandbox.runEventAction('bath_soak');
    host.sandbox.runEventAction('bath_soak');
    host.sandbox.mpSyncPlayerSaveToHost();
    assert.equal(H.bathVisits, 2);
    assert.equal(H.hp, 27);
    assert.equal(H.maxHp, maxHp + 5);
    assert.strictEqual(host.ref.MP.lastSaveSnapshot, opening);
    const fresh = makeSandbox();
    fresh.setup(true);
    rejoinRun(fresh, opening);
    assert.equal(fresh.ref.getScreen(), 'scr-event');
    assert.equal(fresh.ref.getG().eventSeed, eventData.eventSeed);
    assertEventOpening(fresh, eventData);
    assert.equal(fresh.ref.getG().hp, 40);
    assert.equal(fresh.ref.getG().maxHp, maxHp);
    host.sandbox.runEventAction('leave');
    host.sandbox.finishNode();
    assert.equal(host.ref.getScreen(), 'scr-map');
    assert.equal(host.ref.MP.lastSaveSnapshot.phase, 'event');
    assert.equal(host.ref.MP.lastSaveSnapshot.roster[0].maxHp, maxHp);
    const savedBath = JSON.parse(JSON.stringify(host.ref.MP.lastSaveSnapshot));
    assert.deepEqual(savedBath.roomData, eventData);
    delete savedBath.roster[1].eventData;
    const late = makeSandbox();
    late.setup(false);
    rejoinRun(late, savedBath);
    assert.equal(late.ref.getScreen(), 'scr-event');
    assert.equal(late.ref.getG().eventSeed, eventData.eventSeed);
    assert.equal(late.ref.getG().bathVisits, 0);
  }

  // A delayed guest shop sync can never substitute the host's shelves.
  {
    const host = makeSandbox();
    const ally = makeSandbox();
    for (const client of [host, ally]) {
      client.setup(client === host);
      client.sandbox.startMultiplayerRun({ seed: 802, players: client.ref.MP.players });
      Object.assign(client.ref.getG(), { currentNodeId: 'f2_n0', floor: 2 });
      client.ref.getG().potions[0] = 'pot_tainted';
      client.sandbox.enterMerchant(client.sandbox.generateShopData(client.sandbox.mpShopRng()));
    }
    const initialStock = Array.from(ally.ref.getG()._shopData.cardIds);
    const shopSnap = host.ref.MP.lastSaveSnapshot;
    const allyOpening = ally.sent.findLast(m => m.event === 'PLAYER_SAVE_SYNC');
    const earlyReconnect = makeSandbox();
    earlyReconnect.setup(false);
    earlyReconnect.sandbox.mpRestoreFromSnapshot(shopSnap);
    assert.deepEqual(Array.from(earlyReconnect.ref.getG()._shopData.cardIds), initialStock);
    assert.notDeepEqual(Array.from(shopSnap.roomData.classIds), initialStock.slice(0, 5));

    host.sandbox.mpHandleRoomEvent({ ...allyOpening, fromPlayerId: 'p2' });
    host.runTimeouts(100);
    assert.deepEqual(host.sent.findLast(m => m.type === 'HOST_SNAPSHOT').snapshot.roster[1].shopData.cardIds, initialStock);
    const gold = host.ref.getG().gold;
    host.sandbox.throwAtMerchant(0);
    host.sandbox.browseMarket();
    host.ref.getG().gold -= 50;
    host.ref.getG()._shopData.boughtCards.push('test');
    host.ref.getG()._shopData.removed = true;
    host.sandbox.mpSaveAndQuit();
    assert.equal(host.ls.getItem(host.ref.SAVE_KEY), null);
    host.setup(true);
    host.sandbox.mpRestoreFromSnapshot(host.sandbox.mpLoadSavedRun());
    assert.equal(host.ref.getScreen(), 'scr-merchant');
    assert.equal(host.ref.getG().gold, gold);
    assert.equal(host.ref.getG().potions[0], 'pot_tainted');
    assert.equal(host.ref.getG()._shopData.boughtCards.length, 0);
    assert.equal(host.ref.getG()._shopData.removed, false);

    const solo = makeSandbox();
    solo.setup(false);
    solo.sandbox.startMultiplayerRun({ seed: 802, players: solo.ref.MP.players });
    const S = solo.ref.getG();
    S.isMultiplayer = false;
    const soloNode = Object.values(S.map.nodes).find(n => n.floor === 2);
    Object.assign(S, { floor: 2, currentNodeId: soloNode.id });
    S.potions[0] = 'pot_tainted';
    solo.sandbox.enterMerchant(solo.sandbox.generateShopData());
    const opening = solo.ls.getItem(solo.ref.SAVE_KEY);
    solo.sandbox.throwAtMerchant(0);
    solo.sandbox.browseMarket();
    assert.equal(solo.ls.getItem(solo.ref.SAVE_KEY), opening);
    solo.sandbox.leaveShop();
    const afterLeave = JSON.parse(solo.ls.getItem(solo.ref.SAVE_KEY));
    assert.equal(afterLeave.phase, 'shop');
    assert.equal(afterLeave.potions[0], 'pot_tainted');
    solo.sandbox.returnToShop();
    assert.equal(solo.ls.getItem(solo.ref.SAVE_KEY), opening);
  }

  // Shared chest offers and personal loot are restored even after the host leaves loot first.
  {
    const host = makeSandbox();
    const ally = makeSandbox();
    for (const client of [host, ally]) {
      client.setup(client === host);
      client.sandbox.startMultiplayerRun({ seed: 803, players: client.ref.MP.players });
      const G = client.ref.getG();
      G.currentNodeId = Object.values(G.map.nodes).find(node => node.floor === 2).id;
      G.floor = 2;
    }
    host.ref.getG().relics.push('rel_salt');
    host.sandbox.mpCreateAndBroadcastChestOffer(host.ref.getG().currentNodeId);
    const offer = host.sent.findLast(m => m.event === 'CHEST_OFFER').payload;
    const relicChecks = vm.runInContext(
      `(ids) => ids.every(id => !GAME_DATA.relics[id].hero && id !== 'rel_salt')`, host.sandbox
    );
    assert.ok(relicChecks(offer.relicIds));
    host.sandbox.openChestRoom(host.sandbox.generateChestLoot());
    host.sandbox.mpPickChestRelic(offer.relicIds[0]);
    const chest = host.ref.MP.lastSaveSnapshot;
    ally.sandbox.openChestRoom(ally.sandbox.generateChestLoot());
    rejoinRun(ally, chest);
    assert.equal(ally.ref.MP.chestOffer.nodeId, offer.nodeId);
    assert.equal(ally.ref.MP.chestPicks.p1, offer.relicIds[0]);
    host.sandbox.mpRestoreFromSnapshot(chest);
    assert.deepEqual(JSON.parse(JSON.stringify(host.ref.MP.chestOffer)), offer);
    assert.equal(host.ref.MP.chestPicks.p1, offer.relicIds[0]);
    host.sandbox.mpHandleRoomEvent({ event: 'CHEST_PICK', fromPlayerId: 'p2',
      payload: { nodeId: offer.nodeId, relicId: offer.relicIds[1] } });
    const result = host.sent.findLast(m => m.event === 'CHEST_RESULT');
    ally.sandbox.mpHandleRoomEvent({ ...result, fromPlayerId: 'p1' });
    const guestLoot = ally.sent.findLast(m => m.event === 'PLAYER_SAVE_SYNC');
    host.sandbox.mpHandleRoomEvent({ ...guestLoot, fromPlayerId: 'p2' });
    const opening = JSON.stringify(guestLoot.payload.lootState);
    const gold = ally.ref.getG().gold;
    ally.ref.getG().gold += offer.goldAmt;
    ally.ref.getG().lootState.items.shift();
    ally.sandbox.mpSyncPlayerSaveToHost();
    host.sandbox.leaveLoot();
    assert.equal(host.ref.getScreen(), 'scr-map');
    assert.equal(host.ref.MP.lastSaveSnapshot.phase, 'loot');
    ally.sandbox.mpRestoreFromSnapshot(host.ref.MP.lastSaveSnapshot);
    assert.equal(ally.ref.getScreen(), 'scr-loot');
    assert.equal(ally.ref.getG().gold, gold);
    assert.equal(JSON.stringify(ally.ref.getG().lootState), opening);
    const offline = makeSandbox();
    startCheckpointRun(offline, false);
    const saved = JSON.parse(JSON.stringify(host.ref.MP.lastSaveSnapshot));
    const absent = saved.roster.find(p => p.playerId === 'p2');
    absent.checkpoint = { act: saved.act, nodeId: 'previous', phase: 'map' };
    delete absent.lootState;
    offline.sandbox.mpRestoreFromSnapshot(saved);
    assert.equal(offline.ref.getScreen(), 'scr-loot');
    const items = offline.ref.getG().lootState.items;
    assert.equal(items[0].amount, offer.goldAmt);
    assert.equal(items[1].relicId, result.payload.assignments.p2);
    absent.checkpoint.nodeId = saved.currentNodeId;
    offline.sandbox.mpRestoreFromSnapshot(saved);
    assert.equal(offline.ref.getScreen(), 'scr-map');
  }

  // Slot swaps update both heroes. Unassigned players cannot inherit the host.
  {
    const host = makeSandbox(), guest = makeSandbox();
    startCheckpointRun(host, true);
    host.sandbox.mpSaveRoomCheckpoint('map');
    const snap = host.ref.MP.lastSaveSnapshot;
    const { MP } = host.ref;
    guest.setup(false);
    guest.ref.MP.room.status = MP.room.status = 'lobby';
    MP.pendingSaveToLoad = snap;
    host.sandbox.mpBroadcastSaveRoster();
    host.sandbox.mpClaimSaveSlot(1);
    const roster = host.sent.findLast(m => m.event === 'MP_SAVE_ROSTER');
    guest.sandbox.mpHandleRoomEvent({ ...roster, fromPlayerId: 'p1' });
    assert.equal(host.sent.findLast(m => m.type === 'SELECT_HERO').heroId, 'AES');
    assert.equal(guest.sent.findLast(m => m.type === 'SELECT_HERO').heroId, 'DES');
    const remapped = host.sandbox.mpReassignSnapshot(snap, MP.saveSlotAssignments);
    assert.equal(remapped.roster[0].heroId, 'AES');
    guest.ref.MP.playerId = 'extra';
    assert.equal(guest.sandbox.mpRestoreFromSnapshot(remapped), false);
  }

  // Leaving during the lottery pause must cancel callbacks and pending uploads.
  for (const exit of ['mpReturnToLobbyFromRun', 'mpSaveAndQuit', 'mpRoomClosed', 'mpLeaveRoom']) {
    const host = makeSandbox();
    startCheckpointRun(host, true);
    const { sandbox: s, ref: { MP } } = host;
    const timer = s.setTimeout(() => assert.fail('stale lottery'), 420);
    MP._eventLotteryCancel = () => s.clearTimeout(timer);
    s.mpShowEmote('p2', 'hi');
    s.mpPersistAndUploadSnapshot(MP.lastSaveSnapshot, true);
    let stopped = 0;
    s.skipCreditsRoll = s.stopWangVoice = s.stopLeeVoice = () => stopped++;
    s[exit]();
    assert.ok(stopped >= 3);
    assert.equal(MP.snapshotUploadTimer, null);
    assert.equal(MP._eventLotteryCancel, null);
    assert.deepEqual(Object.keys(MP.emotes), []);
    host.sent.length = 0;
    s.mpRenderLobby = () => assert.fail('stale emote');
    for (const delay of [100, 420, 2800]) host.runTimeouts(delay);
    assert.ok(!host.sent.some(m => m.type === 'HOST_SNAPSHOT'));
  }

  // Byte budgets count UTF-8 and preserve the resume phase when using targeted relays.
  {
    const host = makeSandbox();
    host.setup(true);
    host.sandbox.startMultiplayerRun({ seed: 804, players: host.ref.MP.players });
    const snap = JSON.parse(JSON.stringify(host.ref.MP.lastSaveSnapshot));
    snap.phase = 'loot';
    snap.roster[0].padding = '中'.repeat(22000);
    host.sent.length = 0;
    host.sandbox.mpRelayResumeSnapshot(snap);
    const relay = host.sent.find(m => m.event === 'MP_RESUME_RUN');
    assert.equal(relay.toPlayerId, 'p2');
    assert.equal(relay.payload.snapshot.phase, 'loot');
    assert.ok(Buffer.byteLength(JSON.stringify(relay), 'utf8') <= 64 * 1024);
    snap.roster[1].padding = '中'.repeat(22000);
    assert.equal(host.sandbox.mpResumeMessages(snap), null);
    delete snap.roster[1].padding;
    snap.roster[0].padding = '中'.repeat(45000);
    host.sandbox.mpPersistAndUploadSnapshot(snap);
    assert.ok(!host.sent.some(m => m.type === 'HOST_SNAPSHOT'));
    assert.equal(JSON.parse(host.ls.getItem(host.ref.MP_SAVE_KEY)).phase, 'loot');
  }

  // Regular enemies cannot trigger a speculative guest victory or a divergent route.
  {
    const { sandbox, ref, setup } = makeSandbox();
    setup(false);
    sandbox.startMultiplayerRun({ seed: 805, players: ref.MP.players });
    const G = ref.getG();
    await sandbox.startCombatFromSnapshot(sandbox.createEncounterRoomData('enemy'));
    for (const enemy of G.combat.enemies) enemy.hp = 0;
    sandbox.winCombat();
    assert.equal(G.battlesWon, 0);
    assert.equal(ref.getScreen(), 'scr-combat');
    sandbox.mpHandleCombatEvent({ event: 'ENEMY_SYNC', payload: { enemies: G.combat.enemies, elitesDefeated: 2 } });
    assert.equal(G.battlesWon, 1);
    assert.equal(ref.getScreen(), 'scr-loot');
    assert.equal(G.elitesDefeated, 0);
    let entered = false;
    sandbox.enterHiddenTrialAct = () => { entered = true; };
    sandbox.finishFirstAct();
    assert.equal(entered, true);
  }

  // Act transition and shop choices must work for guests without solo snapshots.
  {
    const { sandbox, ref, setup } = makeSandbox();
    setup(false);
    sandbox.startMultiplayerRun({ seed: 45, settings: { act1Variant: 'corridor' }, players: ref.MP.players });
    const G = ref.getG();
    G.act = 2;
    for (let i = 0; i < 64; i++) assert.ok(sandbox.rollNeowOptions().every(opt => opt.id !== 'wing_boots'));
    G.wangChoicePending = true;
    G.floorSnapshot = null;
    sandbox.pickWang('draw');
    assert.ok(G.relics.includes('rel_wang_draw'));
    sandbox.pickWang('shop');
    assert.ok(!G.wangWepDebt);
    for (let i = 0; i < 2; i++) sandbox.mpHandleRoomEvent({ event: 'POODLE_JOINED' });
    assert.equal(G.relics.filter(r => r === 'rel_black_poodle').length, 1);
    const shopVisit = sandbox.planMapVisit({ type: 'shop' }, () => { throw Error('Merchant must not roll a potion event'); });
    assert.equal(shopVisit.kind, 'shop');
    assert.equal(shopVisit.eventId, undefined);
    G.unknownOdds = { enemy: 0, shop: 0, treasure: 0 };
    const eventVisit = variant => Array.from({ length: 100 }, (_, i) => {
      G.act1Variant = variant;
      const values = [0.99, i / 100, 0.5];
      return sandbox.planMapVisit({ type: 'event', floor: 8 }, () => values.shift());
    }).find(visit => visit.eventId === 'ev_tainted_potion');
    G.act = 1;
    assert.ok(eventVisit('corridor'));
    assert.ok(eventVisit('human_city'));
    G.potions = ['pot_block', null, null];
    sandbox.openEventFromId('ev_tainted_potion');
    assert.ok(sandbox.eventUnavailable('tainted_take_three'));
    sandbox.runEventAction('tainted_take_three');
    assert.equal(G.potions.filter(id => id === 'pot_tainted').length, 0);
    sandbox.runEventAction('tainted_take_two');
    assert.equal(G.potions.filter(id => id === 'pot_tainted').length, 2);
    sandbox.runEventAction('tainted_take_one');
    assert.equal(G.potions.filter(id => id === 'pot_tainted').length, 2);
    G.potions = [null, null, null];
    sandbox.openEventFromId('ev_tainted_potion');
    sandbox.runEventAction('tainted_take_three');
    assert.equal(G.potions.filter(id => id === 'pot_tainted').length, 3);
    // Restoring an older save with a shop offer opens the regular merchant.
    sandbox.enterMerchant({ ...sandbox.generateShopData(), taintedOffer: true });
    const gold = G.gold;
    sandbox.throwAtMerchant(0);
    sandbox.throwAtMerchant(0);
    assert.equal(G.potions[0], null);
    assert.equal(G.gold, gold + 100);
    sandbox.browseMarket();
    assert.equal(G._shopData.browsing, true);
    sandbox.mpHandleServerMessage({ type: 'ROOM_CLOSED', reason: '房主已離開' });
    assert.ok(!ref.getG() && !ref.MP.connected);
  }

  // 8. Lobby settings (dreadMode / endingMode coupling) & HELLO rename
  {
    const { sandbox, ref, sent, getEl, setup } = makeSandbox();
    setup(true);
    ref.MP.room.status = 'lobby';
    sent.length = 0;
    sandbox.mpUpdateSetting('endingMode', true);
    const upd1 = sent.pop();
    assert.strictEqual(upd1.type, 'UPDATE_SETTINGS');
    assert.strictEqual(upd1.settings.endingMode, true);
    assert.strictEqual(upd1.settings.dreadMode, true, 'endingMode must auto-enable dreadMode');
    assert.strictEqual(upd1.settings.ascension, 5, 'endingMode must enforce A5');

    sandbox.mpUpdateSetting('ascension', 2);
    const upd2 = sent.pop();
    assert.strictEqual(upd2.settings.dreadMode, false, 'Lowering below A5 must clear dreadMode');
    assert.strictEqual(upd2.settings.endingMode, false, 'Lowering below A5 must clear endingMode');

    getEl('mp-room-name-input').value = '新暱稱王';
    sandbox.mpRenameInLobby();
    const hello = sent.find(m => m.type === 'HELLO');
    assert.ok(hello && hello.name === '新暱稱王', 'mpRenameInLobby must send HELLO with new name');
  }

  // 9. Regression: Unified solo/MP SL keeps room-opening checkpoint on map return until next node.
  {
    // 9a. Solo events (ev_tainted_potion, ev_arena_bounty, ev_royal_bath) preserve opening snapshot after finishNode.
    for (const [evId, action, extraCheck] of [
      ['ev_tainted_potion', 'tainted_take_two', R => assert.equal(R.potions.filter(Boolean).length, 0)],
      ['ev_arena_bounty', 'bounty_gold', R => assert.equal(R.gold, 80)],
      ['ev_arena_bounty', 'bounty_heal', R => { assert.equal(R.gold, 80); assert.equal(R.hp, 30); }],
      ['ev_royal_bath', 'bath_leave_after_soak', R => { assert.equal(R.hp, 30); assert.equal(R.maxHp, 80); assert.equal(R.bathVisits, 0); }]
    ]) {
      const solo = makeSandbox();
      solo.setup(false);
      solo.sandbox.startMultiplayerRun({ seed: 910, players: solo.ref.MP.players });
      const S = solo.ref.getG();
      S.isMultiplayer = false;
      const soloNode = Object.values(S.map.nodes).find(n => n.floor === 2);
      Object.assign(S, { floor: 2, currentNodeId: soloNode.id, hp: 30, maxHp: 80, gold: 80, potions: [null, null, null], bathVisits: 0 });
      solo.sandbox.saveFloorSnapshot('event', { eventId: evId, eventSeed: 777 });
      solo.sandbox.openEventFromId(evId, false, 777);
      if (action === 'bath_leave_after_soak') {
        solo.sandbox.runEventAction('bath_soak');
        solo.sandbox.runEventAction('bath_soak');
        solo.sandbox.runEventAction('leave');
      } else {
        solo.sandbox.runEventAction(action);
      }
      if (evId !== 'ev_tainted_potion') solo.sandbox.finishNode();
      assert.equal(solo.ref.getScreen(), 'scr-map');
      const saved = JSON.parse(solo.ls.getItem(solo.ref.SAVE_KEY));
      assert.equal(saved.phase, 'event', `solo ${evId}/${action} must keep event snapshot`);
      assert.equal(saved.roomData.eventId, evId);
      assert.equal(saved.roomData.eventSeed, 777);
      extraCheck(saved);
    }

    // 9b. MP host & guest shop: buy/throw, leaveShop, returnToShop, leaveShop, mpSaveAndQuit -> restore opening shop.
    const host = makeSandbox(), guest = makeSandbox();
    const H = startCheckpointRun(host, true);
    const G = startCheckpointRun(guest, false);
    for (const c of [host, guest]) {
      const P = c.ref.getG();
      P.gold = 200;
      P.potions = ['pot_tainted', null, null];
      c.sandbox.enterMerchant(c.sandbox.generateShopData(c.sandbox.mpShopRng()));
      const initialDeckSize = P.deck.length;
      c.sandbox.throwAtMerchant(0);
      c.sandbox.browseMarket();
      P.gold -= 75;
      P._shopData.boughtCards.push(0);
      c.sandbox.leaveShop();
      assert.equal(c.ref.getScreen(), 'scr-map');
      c.sandbox.returnToShop();
      assert.equal(c.ref.getScreen(), 'scr-shop');
      c.sandbox.leaveShop();
      assert.equal(c.ref.getScreen(), 'scr-map');
      assert.equal(c.ref.MP.localCheckpoint.checkpoint.phase, 'shop');
      assert.equal(c.ref.MP.localCheckpoint.gold, 200);
      assert.equal(c.ref.MP.localCheckpoint.potions[0], 'pot_tainted');
      assert.equal(c.ref.MP.localCheckpoint.deck.length, initialDeckSize);
      assert.equal(c.ref.MP.localCheckpoint.shopData.boughtCards.length, 0);
    }
    sendGuestCheckpoint(host, guest);
    host.sandbox.mpSaveAndQuit();
    const hostSaved = JSON.parse(host.ls.getItem(host.ref.MP_SAVE_KEY));
    assert.equal(hostSaved.phase, 'shop');
    assert.equal(hostSaved.roster[0].gold, 200);
    assert.equal(hostSaved.roster[1].gold, 200);
    const hRestore = makeSandbox(), gRestore = makeSandbox();
    hRestore.setup(true); gRestore.setup(false);
    hRestore.sandbox.mpRestoreFromSnapshot(hostSaved);
    gRestore.sandbox.mpRestoreFromSnapshot(hostSaved);
    for (const r of [hRestore, gRestore]) {
      assert.equal(r.ref.getScreen(), 'scr-merchant');
      assert.equal(r.ref.getG().gold, 200);
      assert.equal(r.ref.getG().potions[0], 'pot_tainted');
      assert.equal(r.ref.getG()._shopData.boughtCards.length, 0);
    }

    // 9c. Campfire: after restHeal() returns to map, CAMPFIRE_MEND / mpSyncPlayerSaveToHost cannot overwrite 'rest' opening.
    const rHost = makeSandbox();
    const RH = startCheckpointRun(rHost, true);
    RH.hp = 30;
    rHost.sandbox.showScreen('scr-rest');
    rHost.sandbox.mpSaveRoomCheckpoint('rest', null);
    const restOpening = rHost.ref.MP.lastSaveSnapshot;
    rHost.sandbox.restHeal();
    assert.equal(rHost.ref.getScreen(), 'scr-map');
    const afterRestHp = RH.hp;
    assert.ok(afterRestHp > 30);
    rHost.sandbox.mpHandleRoomEvent({
      event: 'CAMPFIRE_MEND', fromPlayerId: 'p2',
      payload: { healAmount: 10, fromName: '隊友', nodeId: RH.currentNodeId, act: RH.act }
    });
    assert.equal(RH.hp, afterRestHp + 10);
    rHost.sandbox.mpSyncPlayerSaveToHost();
    assert.strictEqual(rHost.ref.MP.lastSaveSnapshot, restOpening);
    assert.equal(rHost.ref.MP.lastSaveSnapshot.roster[0].hp, 30);

    // 9d. Loot: leaveLoot -> map -> returnToBattleLoot -> keeps loot opening checkpoint; next node commits post-room state.
    const lHost = makeSandbox();
    const LH = startCheckpointRun(lHost, true);
    LH.gold = 50;
    const lootObj = { title: '戰利品', battle: true, items: [{ id: 'g1', type: 'gold', amount: 25, label: '25 金幣', icon: '🪙' }] };
    lHost.sandbox.openLootScreen(lootObj, true);
    LH.gold = 75;
    lHost.sandbox.leaveLoot();
    assert.equal(lHost.ref.getScreen(), 'scr-map');
    assert.equal(lHost.ref.MP.lastSaveSnapshot.phase, 'loot');
    assert.equal(lHost.ref.MP.lastSaveSnapshot.roster[0].gold, 50);
    lHost.sandbox.returnToBattleLoot();
    assert.equal(lHost.ref.getScreen(), 'scr-loot');
    assert.equal(lHost.ref.MP.lastSaveSnapshot.roster[0].gold, 50);
    lHost.sandbox.leaveLoot();
    const nextNode = Object.values(LH.map.nodes).find(n => n.floor === 3);
    lHost.sandbox.enterMapNode(nextNode.id, { fromMpServer: true, visit: { kind: 'rest' } });
    assert.equal(lHost.ref.MP.lastSaveSnapshot.phase, 'rest');
    assert.equal(lHost.ref.MP.lastSaveSnapshot.currentNodeId, nextNode.id);
    assert.equal(lHost.ref.MP.lastSaveSnapshot.roster[0].gold, 75);

    // 9e. Act 1 Neow (floor 0, no nodeId) still commits 'map' checkpoint when entering map.
    const neowHost = makeSandbox();
    neowHost.setup(true);
    neowHost.sandbox.startMultiplayerRun({ seed: 911, players: neowHost.ref.MP.players });
    neowHost.sandbox.mpSaveRoomCheckpoint('neow_done');
    neowHost.sandbox.openMainMap(true);
    assert.equal(neowHost.ref.MP.lastSaveSnapshot.phase, 'map');
    assert.equal(neowHost.ref.MP.localCheckpoint.checkpoint.phase, 'map');
    neowHost.sandbox.mpSaveAndQuit();
    assert.equal(JSON.parse(neowHost.ls.getItem(neowHost.ref.MP_SAVE_KEY)).phase, 'map');
  }

  // 10. Regression: Disconnected teammate blocks auto-entering map node; reconnect stays on map with vote pin.
  {
    // 10a. 2P room: guest disconnects first -> host clicks node -> sends MAP_VOTE only (no ENTER_NODE).
    const host = makeSandbox(), guest = makeSandbox();
    const H = startCheckpointRun(host, true);
    const G = startCheckpointRun(guest, false);
    host.sandbox.openMainMap(true);
    guest.sandbox.openMainMap(true);
    const nextNode = Object.values(H.map.nodes).find(n => n.floor === 3).id;
    host.ref.MP.votes = { p2: nextNode };
    host.sandbox.mpHandleServerMessage({ type: 'PLAYER_CONNECTION', playerId: 'p2', online: false });
    assert.equal(host.ref.MP.votes.p2, undefined, 'Offline player vote must be cleared locally');
    host.sent.length = 0;
    host.sandbox.mpHandleMapNodeClick(nextNode);
    assert.ok(host.sent.some(m => m.type === 'MAP_VOTE' && m.nodeId === nextNode));
    assert.ok(!host.sent.some(m => m.type === 'ENTER_NODE'), 'Must NOT enter node while teammate is offline');
    const barHtml = host.getEl('mp-map-bar').innerHTML;
    assert.ok(barHtml.includes('1/2'), 'Map bar must show 1/2 vote count');
    assert.ok(barHtml.includes('1 位隊友離線'), 'Map bar must show offline teammate warning');
    assert.ok(barHtml.includes('結算 ▸'), 'Host keeps two-stage force resolve button');

    // Guest reconnects with G = null (reloaded/reopened) -> restores opening checkpoint & sees host's vote pin.
    const snap = host.ref.MP.lastSaveSnapshot;
    guest.ref.setG(null);
    guest.sandbox.mpHandleServerMessage({
      type: 'WELCOME',
      playerId: 'p2',
      reconnectToken: 'tok-p2',
      isHost: false,
      isRejoin: true,
      room: { ...guest.ref.MP.room, status: 'in_run', act: H.act, floor: H.floor, votes: { p1: nextNode } },
      players: [
        { playerId: 'p1', name: '房主', heroId: 'DES', isHost: true, online: true, state: { hp: H.hp, maxHp: H.maxHp, screen: 'scr-map' } },
        { playerId: 'p2', name: '隊友', heroId: 'AES', isHost: false, online: true, state: { hp: G.hp, maxHp: G.maxHp, screen: 'scr-map' } }
      ],
      hostSnapshot: { data: snap }
    });
    assert.equal(guest.ref.getG().floor, H.floor, 'Reconnecting guest must NOT be pulled into the voted node');
    assert.equal(guest.ref.MP.votes.p1, nextNode, 'Reconnecting guest must see host vote pin');

    // Two-stage force resolve warns about offline teammate first, then enters on second click.
    host.sent.length = 0;
    assert.equal(host.sandbox.mpResolveMapVotes(true), false);
    assert.ok(!host.sent.some(m => m.type === 'ENTER_NODE'));
    assert.ok(host.ref.MP.forceResolveArmedUntil > Date.now());
    assert.equal(host.sandbox.mpResolveMapVotes(true), true);
    assert.ok(host.sent.some(m => m.type === 'ENTER_NODE' && m.nodeId === nextNode));

    // 10b. Reverse order: host votes first, then guest disconnects -> still must NOT auto-enter node.
    const rev = makeSandbox();
    const R = startCheckpointRun(rev, true);
    rev.sandbox.openMainMap(true);
    const revNode = Object.values(R.map.nodes).find(n => n.floor === 3).id;
    rev.sent.length = 0;
    rev.sandbox.mpHandleMapNodeClick(revNode);
    assert.ok(!rev.sent.some(m => m.type === 'ENTER_NODE'));
    rev.sandbox.mpHandleServerMessage({ type: 'PLAYER_CONNECTION', playerId: 'p2', online: false });
    assert.ok(!rev.sent.some(m => m.type === 'ENTER_NODE'), 'Disconnect after vote must NOT auto-enter node');

    // Permanent PLAYER_LEFT removes offline slot and then auto-resolves remaining online votes.
    rev.sandbox.mpHandleServerMessage({ type: 'PLAYER_LEFT', playerId: 'p2', reason: 'leave' });
    assert.ok(rev.sent.some(m => m.type === 'ENTER_NODE' && m.nodeId === revNode));

    // 10c. 3P room: 1 offline, 2 online vote -> MAP_VOTES_UPDATE must NOT auto-enter node.
    const tri = makeSandbox();
    const T = startCheckpointRun(tri, true);
    tri.sandbox.openMainMap(true);
    const triNode = Object.values(T.map.nodes).find(n => n.floor === 3).id;
    tri.ref.MP.players.push({ playerId: 'p3', name: '隊友三', heroId: '3DES', isHost: false, online: false, state: { hp: 70, maxHp: 70, screen: 'scr-map' } });
    tri.sent.length = 0;
    tri.sandbox.mpHandleServerMessage({ type: 'MAP_VOTES_UPDATE', votes: { p1: triNode, p2: triNode } });
    assert.ok(!tri.sent.some(m => m.type === 'ENTER_NODE'), '3P room with 1 offline must NOT auto-enter on 2/3 votes');
  }

  console.log('[OK] All multiplayer features (combat, checkpoints and reconnects, shared events, campfire/chest, STS2 SL, lobby settings/HELLO) passed.');
})().catch(err => {
  console.error(err);
  process.exit(1);
});
