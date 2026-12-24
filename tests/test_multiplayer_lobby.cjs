'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'crypto_spire.html'), 'utf8');

// 1. Check UI naming & live server URL
assert.ok(html.includes('🌐 聯機模式'), 'Home screen should show 聯機模式 button');
assert.ok(html.includes('<div class="mp-title">🌐 聯機模式</div>'), 'Lobby title should be 聯機模式');
assert.ok(html.includes('https://crypto-spire-mp.franky33434010.workers.dev'), 'Should default to deployed Cloudflare Worker URL');
assert.ok(!html.includes('聯機共闘'), 'Should not retain old mode label 聯機共闘');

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

// Host double-click on same node sends ENTER_NODE
sentPackets.length = 0;
ctx.MP.isHost = true;
ctx.MP.selectedNodeId = null;
sandbox.enterMapNode(firstFloorNodeId);
assert.strictEqual(sentPackets[0].type, 'MAP_VOTE');
sandbox.enterMapNode(firstFloorNodeId);
assert.strictEqual(sentPackets[1].type, 'MAP_VOTE');
assert.strictEqual(sentPackets[2].type, 'ENTER_NODE');
assert.strictEqual(sentPackets[2].nodeId, firstFloorNodeId);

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

// Exit multiplayer run leaves single-player save intact
sandbox.exitToTitle(true);
assert.strictEqual(storage.getItem(ctx.SAVE_KEY), '{"sentinel":"keep-solo"}', 'exitToTitle(true) after MP must not wipe single-player save');

console.log('[OK] Multiplayer lobby, deterministic seed parity, save isolation, and ✅ checks passed.');
