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
      innerHTML: '',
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
      append(...children) { el.children.push(...children); },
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
  const sandbox = {
    console, Math, Date, JSON, Array, Object, String, Number, Boolean, RegExp, Map, Set, Promise, Error, URL, URLSearchParams,
    parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
    performance: { now: () => Date.now() },
    setTimeout: () => 1, clearTimeout: () => {}, setInterval: () => 1, clearInterval: () => {},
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
  const script = scriptMatch[1].replace(/const sleep = .*?;/, 'const sleep = async () => {};');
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
  return { sandbox, ref, ls, ss, getEl, sent, toasts, setup };
}

(async () => {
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

  // 5. Potion-only throw (energy support removed) + 9 multiplayer-only co-op cards & batch ALLY_SUPPORT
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
    assert.strictEqual(mpPool.length, 9, 'Multiplayer pool must include exactly 9 mpOnly co-op cards');
    for (const heroId of ['DES', '3DES', 'AES']) {
      const heroMp = mpPool.filter(c => c.hero === heroId);
      assert.strictEqual(heroMp.length, 3, `${heroId} must have 3 mpOnly co-op cards`);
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
    assert.strictEqual(G.potions[0], null, 'Sent potion should be consumed from sender belt');
    assert.strictEqual(sent[0].payload.potionId, 'pot_regen');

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

  // 7. STS2-style multiplayer SL (Save & Quit -> Host from Save -> Claim Slot -> Resume) + sessionStorage reconnect
  {
    const host = makeSandbox();
    host.ls.setItem(host.ref.SAVE_KEY, '{"solo":"untouched"}');
    host.setup(true);
    host.sandbox.startMultiplayerRun({ seed: 707, settings: { ascension: 1, act1Variant: 'corridor' }, players: host.ref.MP.players });
    const HG = host.ref.getG();
    HG.floor = 3;
    HG.hp = 52;
    HG.gold = 222;
    host.sandbox.mpHandleRoomEvent({
      event: 'PLAYER_SAVE_SYNC',
      fromPlayerId: 'p2',
      payload: {
        playerId: 'p2', slot: 1, name: '隊友乙', heroId: 'AES', isHost: false,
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

  console.log('[OK] All multiplayer features (host downed/wipe, A5 double boss, split/stagger, ALLY_SUPPORT, campfire/chest, STS2 SL, lobby settings/HELLO) passed.');
})().catch(err => {
  console.error(err);
  process.exit(1);
});
