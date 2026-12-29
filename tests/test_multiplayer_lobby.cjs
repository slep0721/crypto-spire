'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'crypto_spire.html'), 'utf8');

// 1. Check UI naming, home menu placement & live server URL
assert.ok(html.includes('<title>Crypto Spire · 密碼學尖塔 v1.6.0</title>'));
assert.ok(html.includes('<div class="home-version" aria-label="Crypto Spire · 密碼學尖塔 v1.6.0">CRYPTO SPIRE · v1.6.0</div>'));
assert.ok(html.includes('>🌐 聯機模式</button>'));
assert.ok(html.includes('<div class="mp-entry-title">聯機模式</div>'));
assert.ok(!html.includes('聯機模式(beta)'));
const lobby = html.match(/<section id="scr-mp-lobby"[^]*?<\/section>/)[0];
assert.ok(lobby.includes('id="mp-btn-invite" onclick="mpCopyInviteLink()">🔗 複製邀請連結'));
assert.ok(lobby.includes('id="mp-room-code-badge" onclick="mpCopyRoomCode()"'));
assert.ok(!/mp-emote|mpSendEmote|mp-room-strip|mp-room-controls/.test(lobby));
for (const id of ['mp-hero-info-card', 'mp-asc-capsule', 'mp-stone-row', 'mp-rename-popover']) {
  assert.ok(lobby.includes('id="' + id + '"'));
}
assert.ok(html.includes('https://crypto-spire-mp.franky33434010.workers.dev'), 'Should default to deployed Cloudflare Worker URL');
assert.ok(!html.includes('聯機共闘'), 'Should not retain old mode label 聯機共闘');
const homeMenuMatch = html.match(/<nav class="home-menu">([\s\S]*?)<\/nav>/);
assert.ok(homeMenuMatch, 'Missing .home-menu');
assert.ok(!homeMenuMatch[1].includes('新手教學'), 'Home menu should no longer have standalone 新手教學 button');
assert.ok(
  homeMenuMatch[1].indexOf('故事線') < homeMenuMatch[1].indexOf('聯機模式') &&
  homeMenuMatch[1].indexOf('聯機模式') < homeMenuMatch[1].indexOf('百科大全'),
  '聯機模式 should occupy the former 新手教學 slot between 故事線 and 百科大全'
);
assert.ok(html.includes('id="comp-mode-tutorial"'), 'Encyclopedia should include 新手教學 tab');
assert.ok(html.includes('id="comp-tutorial-pane"'), 'Encyclopedia should include 新手教學 pane');

// 2. Check save isolation guards
assert.ok(html.includes('if (!G || G.tutorial || G.isMultiplayer) return;'), 'saveFloorSnapshot must skip multiplayer runs');
assert.ok(html.includes('if (G && !G.isMultiplayer && G.floorSnapshot)'), 'saveAndQuit must skip multiplayer runs');
assert.ok(html.includes('if (wipeSave && !G?.tutorial && !wasMp) clearSaveData();'), 'exitToTitle must not wipe single-player save on multiplayer exit');

// 3. Boot game script in minimal DOM VM to verify deterministic seed parity & lobby/vote behavior
function makeEl(id = '') {
  const classes = new Set();
  const children = [];
  const el = {
    id,
    tagName: 'DIV',
    innerHTML: '',
    textContent: '',
    value: '',
    disabled: false,
    hidden: false,
    title: '',
    dataset: {},
    style: { setProperty() {}, removeProperty() {}, display: '' },
    children,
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
    setAttribute(k, v) { el[k] = v; },
    getAttribute(k) { return el[k]; },
    appendChild(c) { children.push(c); return c; },
    removeChild() {},
    remove() {},
    querySelector(sel) {
      if (sel === '.mp-vote-pins') return children.find(c => c.className === 'mp-vote-pins') || null;
      return null;
    },
    querySelectorAll() { return []; },
    addEventListener() {},
    removeEventListener() {},
    getBoundingClientRect() { return { left: 0, top: 0, right: 800, bottom: 600, width: 800, height: 600 }; },
    scrollTop: 0,
    clientHeight: 500
  };
  return el;
}

const byId = new Map();
const getEl = (id) => {
  if (!byId.has(id)) byId.set(id, makeEl(id));
  return byId.get(id);
};
const store = new Map();
const storage = {
  getItem: k => store.has(k) ? store.get(k) : null,
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: k => store.delete(k)
};

const scriptMatch = html.match(/<script>\r?\n([\s\S]*?)\r?\n<\/script>/);
assert.ok(scriptMatch, 'Missing <script> block');

const sentPackets = [];
const sandbox = {
  TextEncoder,
  console,
  Math,
  Date,
  JSON,
  Array,
  Object,
  String,
  Number,
  Boolean,
  Set,
  Map,
  RegExp,
  Error,
  URL,
  URLSearchParams,
  Promise,
  setTimeout: () => 1,
  clearTimeout() {},
  setInterval: () => 1,
  clearInterval() {},
  requestAnimationFrame: () => 1,
  localStorage: storage,
  sessionStorage: storage,
  Audio: class MockAudio { constructor() { this.loop = false; this.volume = 1; this.preload = ''; this.paused = true; } play() { return Promise.resolve(); } pause() {} addEventListener() {} },
  performance: { now: () => Date.now() },
  navigator: { userAgent: 'node-test' },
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
vm.runInContext(scriptMatch[1], sandbox, { filename: 'crypto_spire.html' });
const ctx = vm.runInContext('({ MP, SAVE_KEY, getG: () => G })', sandbox);

// Verify identical seed produces identical route, boss order, and map graph
const makeRun = (seed, heroId) => {
  ctx.MP.roomCode = 'K7QM';
  ctx.MP.connected = true;
  ctx.MP.playerId = 'p1';
  ctx.MP.players = [{ playerId: 'p1', name: 'Host', heroId, isHost: true, online: true, ready: true, state: { hp: 80, maxHp: 80 } }];
  ctx.MP.ws = { readyState: 1, send: (s) => sentPackets.push(JSON.parse(s)) };
  sandbox.startMultiplayerRun({
    seed,
    settings: { ascension: 2, act1Variant: 'random' },
    players: ctx.MP.players
  });
  const G = ctx.getG();
  return {
    variant: G.act1Variant,
    boss1: G.act1BossId,
    boss2: G.act1Boss2Id,
    nodeIds: Object.keys(G.map.nodes).sort(),
    nodeTypes: Object.keys(G.map.nodes).sort().map(k => G.map.nodes[k].type)
  };
};

// Pre-seed single-player save and confirm multiplayer run never overwrites it
storage.setItem(ctx.SAVE_KEY, '{"sentinel":"keep-solo"}');

const runA = makeRun(20261224, 'DES');
const runB = makeRun(20261224, 'AES');
assert.deepStrictEqual(runA, runB, 'Same seed must produce identical route, bosses, and map graph across classes');
assert.strictEqual(storage.getItem(ctx.SAVE_KEY), '{"sentinel":"keep-solo"}', 'Multiplayer must never overwrite single-player SAVE_KEY');

assert.equal(ctx.getG().neowOptions.length, 4);
sandbox.finishNeow('測試');
sandbox.openMainMap(true);

// Non-host map click sends MAP_VOTE (not advancing solo)
sentPackets.length = 0;
ctx.MP.isHost = false;
ctx.MP.selectedNodeId = null;
const firstFloorNodeId = Object.keys(ctx.getG().map.nodes).find(k => ctx.getG().map.nodes[k].floor === 1);
sandbox.enterMapNode(firstFloorNodeId);
assert.strictEqual(sentPackets.length, 1);
assert.strictEqual(sentPackets[0].type, 'MAP_VOTE');
assert.strictEqual(sentPackets[0].nodeId, firstFloorNodeId);
assert.strictEqual(ctx.getG().floor, 0, 'Non-host must stay on floor 0 until host confirms');

// Solo online host map click auto-sends ENTER_NODE
sentPackets.length = 0;
ctx.MP.isHost = true;
ctx.MP.selectedNodeId = null;
ctx.MP.votes = {};
ctx.getG().floor = 0;
sandbox.showScreen('scr-map');
sandbox.enterMapNode(firstFloorNodeId);
assert.strictEqual(sentPackets[0].type, 'MAP_VOTE');
assert.strictEqual(sentPackets[1].type, 'ENTER_NODE');
assert.strictEqual(sentPackets[1].nodeId, firstFloorNodeId);

// 2P voting: non-host waits until all online players vote; majority wins; tie picks randomly via seeded RNG
const floor1Nodes = Object.keys(ctx.getG().map.nodes).filter(k => ctx.getG().map.nodes[k].floor === 1);
const altFloor1NodeId = floor1Nodes[1] || firstFloorNodeId;
ctx.MP.players = [
  { playerId: 'p1', name: 'Host', heroId: 'DES', isHost: true, online: true, ready: true, state: { hp: 80, maxHp: 80 } },
  { playerId: 'p2', name: 'Ally', heroId: 'AES', isHost: false, online: true, ready: true, state: { hp: 76, maxHp: 76 } }
];
ctx.MP.votes = {};
sentPackets.length = 0;
sandbox.enterMapNode(firstFloorNodeId);
assert.strictEqual(sentPackets.length, 1, 'Host first click with 2 online players must only send MAP_VOTE');
assert.strictEqual(sentPackets[0].type, 'MAP_VOTE');

// 3P majority (2 votes vs 1 vote) auto-selects majority winner
if (altFloor1NodeId !== firstFloorNodeId) {
  ctx.MP.players.push({ playerId: 'p3', name: 'Ally2', heroId: '3DES', isHost: false, online: true, ready: true, state: { hp: 78, maxHp: 78 } });
  sentPackets.length = 0;
  sandbox.mpHandleServerMessage({
    type: 'MAP_VOTES_UPDATE',
    votes: { p1: firstFloorNodeId, p2: altFloor1NodeId, p3: altFloor1NodeId }
  });
  const enterMaj = sentPackets.find(m => m.type === 'ENTER_NODE');
  assert.ok(enterMaj, 'When all 3 online players vote, host must auto-emit ENTER_NODE');
  assert.strictEqual(enterMaj.nodeId, altFloor1NodeId, 'Majority vote (2 vs 1) must win');

  // 2P tie-break emits MAP_VOTE_RESULT (tied: true) and ENTER_NODE for one of the tied candidates
  ctx.MP.players.pop();
  sentPackets.length = 0;
  sandbox.mpHandleServerMessage({
    type: 'MAP_VOTES_UPDATE',
    votes: { p1: firstFloorNodeId, p2: altFloor1NodeId }
  });
  const tieEvt = sentPackets.find(m => m.type === 'ROOM_EVENT_RELAY' && m.event === 'MAP_VOTE_RESULT');
  const enterTie = sentPackets.find(m => m.type === 'ENTER_NODE');
  assert.ok(tieEvt && tieEvt.payload.tied === true, 'Tie vote must broadcast MAP_VOTE_RESULT with tied=true');
  assert.ok(enterTie && [firstFloorNodeId, altFloor1NodeId].includes(enterTie.nodeId), 'Tie-break must pick one of the tied nodes');
}

// Lobby rendering uses ✅ only (no READY text)
ctx.MP.room = { roomCode: 'K7QM', status: 'lobby', maxPlayers: 4, hostId: 'p1', settings: { act1Variant: 'random', ascension: 0 } };
ctx.MP.players = [
  { playerId: 'p1', name: '房主', heroId: 'DES', isHost: true, online: true, ready: true, state: { hp: 80, maxHp: 80 } },
  { playerId: 'p2', name: '好友', heroId: 'AES', isHost: false, online: true, ready: false, state: { hp: 76, maxHp: 76 } }
];
sandbox.mpRenderLobby();
const gridHtml = getEl('mp-player-grid').innerHTML;
const gridText = gridHtml.replace(/<[^>]+>/g, ' ');
assert.ok(gridHtml.includes('✅'), 'Ready player card must show ✅');
assert.ok(!/READY|已準備/i.test(gridText), 'Lobby player cards must not render READY text badge');
assert.strictEqual(getEl('mp-btn-ready').textContent, '✅', 'Ready toggle button must show pure ✅');

assert.strictEqual(getEl('mp-room-code-text').textContent, 'K7QM');
assert.strictEqual(getEl('mp-room-view').style.display, 'block');
assert.strictEqual((gridHtml.match(/mp-squad-row/g) || []).length, 2);
assert.ok(!gridHtml.includes('mp-emote-bubble'));
assert.ok(gridHtml.includes('mp-host-crown') && gridHtml.includes('mp-inline-edit-btn'));
assert.ok(getEl('mp-sel-relic-name').textContent && getEl('mp-lobby-portrait').innerHTML.includes('<svg'));
const start = getEl('mp-btn-start');
const [host, ally] = ctx.MP.players;
const waitingHost = { ...host, ready:false };
const readyAlly = { ...ally, ready:true };
for (const [players, count] of [
  [[host, ally], '1/2'], [[waitingHost], '0/1'],
  [[waitingHost, readyAlly], '1/2'], [[{ ...host, online:false }], '0/0']
]) {
  ctx.MP.players = players;
  sandbox.mpRenderLobby();
  assert.strictEqual(start.disabled, true);
  assert.ok(start.classList.contains('is-locked'));
  assert.strictEqual(start.textContent, '等待準備 ' + count);
  sentPackets.length = 0;
  sandbox.mpStartRun();
  assert.strictEqual(sentPackets.length, 0);
}
for (const players of [[host], [host, readyAlly], [host, { ...ally, online:false }]]) {
  ctx.MP.players = players;
  sandbox.mpRenderLobby();
  assert.strictEqual(start.disabled, false);
  assert.ok(!start.classList.contains('is-locked'));
  assert.strictEqual(start.textContent, '開始遊戲');
  sentPackets.length = 0;
  sandbox.mpStartRun();
  assert.strictEqual(sentPackets[0].type, 'START_RUN');
}
ctx.MP.pendingSaveToLoad = { seed: 123, roster: [host] };
ctx.MP.players = [waitingHost];
sentPackets.length = 0;
sandbox.mpRenderLobby();
sandbox.mpStartRun();
assert.strictEqual(sentPackets.length, 0);
assert.ok(!ctx.MP.pendingResumeEmit);
ctx.MP.players = [host, readyAlly];
sandbox.mpRenderLobby();
assert.equal(start.disabled, true);
assert.match(start.textContent, /超過存檔槽位/);
sandbox.mpStartRun();
assert.ok(!ctx.MP.pendingResumeEmit);
assert.equal(sentPackets.length, 0);
ctx.MP.players = [host];
sandbox.mpRenderLobby();
assert.strictEqual(start.textContent, '載入並繼續冒險');
sandbox.mpStartRun();
assert.deepStrictEqual(sentPackets, [{ type: 'START_RUN', seed: 123, resumeHeroes: { [host.playerId]: host.heroId } }]);
ctx.MP.pendingSaveToLoad = ctx.MP.pendingResumeEmit = null;
sandbox.mpRenderLobby();
assert.strictEqual(getEl('mp-squad-title').textContent, '你目前是唯一的玩家！');
let previous = 0;
for (const level of [1,2,3,4,5,6,7,6,5]) {
  sandbox.mpStepDifficulty(level - previous);
  previous = level;
  assert.strictEqual(getEl('mp-setting-asc').value, String(Math.min(level, 5)));
  assert.strictEqual(getEl('mp-setting-dread').checked, level >= 6);
  assert.strictEqual(getEl('mp-setting-ending').checked, level === 7);
  assert.strictEqual(sentPackets.at(-1).type, 'UPDATE_SETTINGS');
}
sandbox.mpCycleRouteVariant();
assert.strictEqual(getEl('mp-setting-variant').value, 'corridor');
ctx.MP.isHost = false;
sandbox.mpRenderLobby();
assert.strictEqual(start.style.display, 'none');
assert.ok(['mp-asc-prev','mp-asc-next','mp-route-chip'].every(id => getEl(id).disabled));
sentPackets.length = 0;
sandbox.mpStepDifficulty(-1);
sandbox.mpCycleRouteVariant();
assert.strictEqual(sentPackets.length, 0);
ctx.MP.isHost = true;

// Exit multiplayer run leaves single-player save intact
sandbox.exitToTitle(true);
assert.strictEqual(storage.getItem(ctx.SAVE_KEY), '{"sentinel":"keep-solo"}', 'exitToTitle(true) after MP must not wipe single-player save');

// Encyclopedia tutorial tab renders all 4 hero practice cards
sandbox.switchCompMode('tutorial');
assert.strictEqual(getEl('comp-tutorial-pane').style.display, 'block', 'Tutorial pane should display in tutorial mode');
const tutHtml = getEl('comp-tutorial-list').innerHTML;
assert.ok(tutHtml.includes("launchTutorialFromCompendium('DES')"), 'Should include DES tutorial launcher');
assert.ok(tutHtml.includes("launchTutorialFromCompendium('3DES')"), 'Should include 3DES tutorial launcher');
assert.ok(tutHtml.includes("launchTutorialFromCompendium('AES')"), 'Should include AES tutorial launcher');

assert.ok(tutHtml.includes("launchTutorialFromCompendium('RSA')"), 'Should include RSA tutorial launcher');

// First-time tutorial detection respects existing progress and marks seen once triggered
const tutCtx = vm.runInContext('({ TUTORIAL_DONE_KEY, STATS_KEY, SEEN_KEY, SAVE_KEY })', sandbox);
assert.strictEqual(sandbox.shouldAutoPlayTutorial(), false, 'Should skip auto-tutorial when SAVE_KEY exists');
storage.removeItem(tutCtx.SAVE_KEY);
assert.strictEqual(sandbox.shouldAutoPlayTutorial(), false, 'Should skip auto-tutorial when cards were already seen');
storage.removeItem(tutCtx.SEEN_KEY);
assert.strictEqual(sandbox.shouldAutoPlayTutorial(), true, 'Brand-new player with no save/stats/cards should auto-play tutorial');
storage.setItem(tutCtx.STATS_KEY, JSON.stringify({ plays: 1, wins: 0, runs: [] }));
assert.strictEqual(sandbox.shouldAutoPlayTutorial(), false, 'Returning player with plays > 0 should skip auto-tutorial');
storage.removeItem(tutCtx.STATS_KEY);
assert.strictEqual(sandbox.shouldAutoPlayTutorial(), true, 'Clean state re-enables auto-tutorial check');
let launchedHero = null;
const origOpenTutorial = sandbox.openTutorial;
sandbox.openTutorial = (h) => { launchedHero = h; };
let lastToast = '';
sandbox.showFsToast = (msg) => { lastToast = msg; };
sandbox.goToCharacterSelect();
assert.strictEqual(launchedHero, 'DES', 'First-ever Start Game click should launch DES tutorial');
assert.ok(lastToast.includes('百科大全'), 'Toast should tell player tutorial moved to 百科大全');
assert.strictEqual(storage.getItem(tutCtx.TUTORIAL_DONE_KEY), '1', 'Tutorial seen flag should be persisted');
assert.strictEqual(sandbox.shouldAutoPlayTutorial(), false, 'Second Start Game click should skip tutorial');
launchedHero = null;
sandbox.goToCharacterSelect();
assert.strictEqual(launchedHero, null, 'Subsequent Start Game clicks should go straight to character select');
sandbox.openTutorial = origOpenTutorial;

console.log('[OK] Multiplayer lobby, 聯機模式 slot, encyclopedia tutorial, auto-tutorial, and ✅ checks passed.');
