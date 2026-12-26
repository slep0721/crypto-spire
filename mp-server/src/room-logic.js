import {
  EMPTY_ROOM_TTL_MS,
  HOST_GRACE_MS,
  IDLE_ROOM_TTL_MS,
  MAX_EMOTE_TEXT_LEN,
  MAX_MESSAGE_BYTES,
  MAX_PLAYERS,
  MAX_ROOM_AGE_MS,
  MAX_SNAPSHOT_BYTES,
  PROTOCOL_VERSION,
  defaultPlayerState,
  randomHex,
  sanitizeHeroId,
  sanitizeName,
  sanitizePlayerState,
  sanitizeSettings,
  utf8ByteLength
} from './protocol.js';

const STORAGE_KEY_ROOM = 'room';
const STORAGE_KEY_SNAPSHOT = 'host_snapshot';

function safeSend(ws, data) {
  try {
    ws.send(typeof data === 'string' ? data : JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

function safeClose(ws, code, reason) {
  try {
    ws.close(code, reason);
  } catch {
    // Socket may already be closing/closed.
  }
}

function getAttachment(ws) {
  if (!ws || typeof ws.deserializeAttachment !== 'function') return null;
  try {
    return ws.deserializeAttachment() || null;
  } catch {
    return null;
  }
}

function setAttachment(ws, value) {
  if (!ws || typeof ws.serializeAttachment !== 'function') return;
  try {
    ws.serializeAttachment(value);
  } catch {
    // Ignore attachment errors on closed sockets.
  }
}

/**
 * Runtime-agnostic room coordinator used by both Cloudflare Durable Objects
 * and local Node unit tests (including hibernation/wake simulation).
 *
 * Host-authoritative relay: clients resolve their own deck/class logic and
 * send compact events through this room without running game rules on server.
 */
export class GameRoomController {
  constructor(adapter) {
    this.storage = adapter.storage;
    this.getWebSockets = adapter.getWebSockets;
    this.setAlarm = adapter.setAlarm || (async () => {});
    this.deleteAlarm = adapter.deleteAlarm || (async () => {});
    this.now = adapter.now || (() => Date.now());
    this.makeId = adapter.makeId || (() => randomHex(8));
    this.makeToken = adapter.makeToken || (() => randomHex(12));
    this.makeSeed = adapter.makeSeed || (() => {
      if (globalThis.crypto && typeof globalThis.crypto.getRandomValues === 'function') {
        const buf = new Uint32Array(1);
        globalThis.crypto.getRandomValues(buf);
        return (buf[0] >>> 0) || 1;
      }
      return (Math.floor(Math.random() * 0xffffffff) >>> 0) || 1;
    });

    this.room = null;
    this.loadPromise = null;
  }

  async ensureLoaded() {
    if (this.room) return this.room;
    if (!this.loadPromise) {
      this.loadPromise = (async () => {
        const saved = await this.storage.get(STORAGE_KEY_ROOM);
        this.room = saved && typeof saved === 'object' ? saved : null;
        return this.room;
      })();
    }
    const result = await this.loadPromise;
    this.loadPromise = null;
    return result;
  }

  async saveRoom() {
    if (!this.room) return;
    this.room.lastActiveAt = this.now();
    await this.storage.put(STORAGE_KEY_ROOM, this.room);
  }

  async initRoom(roomCode, options = {}) {
    await this.ensureLoaded();
    if (this.room && this.room.initialized && !this.isExpired(this.room)) {
      return { created: false, summary: this.buildSummary(this.room) };
    }
    const ts = this.now();
    this.room = {
      initialized: true,
      protocolVersion: PROTOCOL_VERSION,
      roomCode,
      status: 'lobby', // 'lobby' | 'in_run' | 'ended'
      hostId: null,
      maxPlayers: MAX_PLAYERS,
      seed: null,
      settings: sanitizeSettings(options.settings, {
        ascension: 0,
        dreadMode: false,
        endingMode: false,
        act1Variant: 'random'
      }),
      players: {}, // playerId -> player record
      playerOrder: [], // join order for slot assignment and host migration
      votes: {}, // playerId -> nodeId
      act: 1,
      floor: 0,
      currentNodeId: null,
      currentRoomKind: null,
      seq: 0,
      pendingHostMigrationAt: null,
      createdAt: ts,
      lastActiveAt: ts
    };
    await this.storage.delete(STORAGE_KEY_SNAPSHOT);
    await this.saveRoom();
    await this.scheduleNextAlarm();
    return { created: true, summary: this.buildSummary(this.room) };
  }

  isExpired(room = this.room) {
    if (!room) return true;
    const ts = this.now();
    if (ts - (room.createdAt || ts) >= MAX_ROOM_AGE_MS) return true;
    const onlineCount = this.countOnlinePlayers(room);
    if (onlineCount === 0) {
      const idleMs = ts - (room.lastActiveAt || ts);
      const ttl = Object.keys(room.players || {}).length === 0
        ? EMPTY_ROOM_TTL_MS
        : IDLE_ROOM_TTL_MS;
      if (idleMs >= ttl) return true;
    }
    return false;
  }

  countOnlinePlayers(room = this.room) {
    if (!room) return 0;
    let count = 0;
    for (const id of room.playerOrder || []) {
      if (room.players[id]?.online) count++;
    }
    return count;
  }

  buildSummary(room = this.room) {
    if (!room || !room.initialized || this.isExpired(room)) {
      return { exists: false };
    }
    return {
      exists: true,
      roomCode: room.roomCode,
      status: room.status,
      playerCount: Object.keys(room.players || {}).length,
      onlineCount: this.countOnlinePlayers(room),
      maxPlayers: room.maxPlayers,
      act: room.act,
      floor: room.floor,
      createdAt: room.createdAt
    };
  }

  serializePlayers(room = this.room) {
    return (room.playerOrder || [])
      .map(id => room.players[id])
      .filter(Boolean)
      .map(p => ({
        playerId: p.playerId,
        slot: p.slot,
        name: p.name,
        heroId: p.heroId,
        isHost: p.playerId === room.hostId,
        ready: !!p.ready,
        online: !!p.online,
        ...(p.hostTimedOut ? { hostTimedOut: true } : {}),
        state: p.state
      }));
  }

  serializeRoomPublic(room = this.room) {
    return {
      protocolVersion: room.protocolVersion,
      roomCode: room.roomCode,
      status: room.status,
      hostId: room.hostId,
      maxPlayers: room.maxPlayers,
      seed: room.seed,
      settings: room.settings,
      votes: room.votes,
      act: room.act,
      floor: room.floor,
      currentNodeId: room.currentNodeId,
      currentRoomKind: room.currentRoomKind,
      seq: room.seq,
      pendingHostMigrationAt: room.pendingHostMigrationAt,
      createdAt: room.createdAt
    };
  }

  computeTurnReadySnapshot(room = this.room) {
    const readyMap = {};
    let aliveOnlineCount = 0;
    let readyAliveCount = 0;
    let offlineCount = 0;
    for (const id of room.playerOrder || []) {
      const p = room.players[id];
      if (!p) continue;
      const isReady = !!p.online && p.state?.alive !== false && !!p.state?.turnReady;
      readyMap[id] = isReady;
      if (!p.online) {
        offlineCount++;
        continue;
      }
      if (p.state?.alive !== false) {
        aliveOnlineCount++;
        if (isReady) readyAliveCount++;
      }
    }
    const hostOnline = room.players[room.hostId]?.online === true;
    const allAliveReady = hostOnline && aliveOnlineCount > 0 && readyAliveCount === aliveOnlineCount;
    return { readyMap, aliveOnlineCount, readyAliveCount, offlineCount, allAliveReady };
  }

  findSocketByPlayerId(playerId) {
    const sockets = this.getWebSockets();
    for (const ws of sockets) {
      const att = getAttachment(ws);
      if (att && !att.replaced && att.playerId === playerId) return ws;
    }
    return null;
  }

  syncSocketAttachment(playerId) {
    const p = this.room?.players?.[playerId];
    const ws = this.findSocketByPlayerId(playerId);
    if (!p || !ws) return;
    setAttachment(ws, {
      playerId: p.playerId,
      token: p.token,
      slot: p.slot,
      name: p.name,
      heroId: p.heroId,
      isHost: p.playerId === this.room.hostId
    });
  }

  broadcast(message, excludePlayerId = null) {
    const payload = typeof message === 'string' ? message : JSON.stringify(message);
    for (const ws of this.getWebSockets()) {
      const att = getAttachment(ws);
      if (att?.replaced || (excludePlayerId && att?.playerId === excludePlayerId)) continue;
      safeSend(ws, payload);
    }
  }

  sendToPlayer(playerId, message) {
    const ws = this.findSocketByPlayerId(playerId);
    if (!ws) return false;
    return safeSend(ws, message);
  }

  sendError(ws, code, message) {
    safeSend(ws, { type: 'ERROR', code, message });
  }

  allocateSlot(room = this.room) {
    const used = new Set((room.playerOrder || []).map(id => room.players[id]?.slot));
    for (let s = 0; s < room.maxPlayers; s++) {
      if (!used.has(s)) return s;
    }
    return room.playerOrder.length;
  }

  async scheduleNextAlarm() {
    if (!this.room) {
      await this.deleteAlarm();
      return;
    }
    const ts = this.now();
    const candidates = [this.room.createdAt + MAX_ROOM_AGE_MS];

    if (this.room.pendingHostMigrationAt) {
      candidates.push(this.room.pendingHostMigrationAt);
    }
    const onlineCount = this.countOnlinePlayers(this.room);
    if (onlineCount === 0) {
      const ttl = Object.keys(this.room.players || {}).length === 0
        ? EMPTY_ROOM_TTL_MS
        : IDLE_ROOM_TTL_MS;
      candidates.push((this.room.lastActiveAt || ts) + ttl);
    }
    const nextAt = Math.min(...candidates);
    await this.setAlarm(nextAt);
  }

  /**
   * Called after the WebSocket is accepted on the server side.
   * Returns { ok, playerId, reconnectToken, isRejoin, error? }.
   */
  async handleConnect(ws, params = {}) {
    await this.ensureLoaded();
    const roomCode = params.roomCode;
    if (!this.room || !this.room.initialized || this.isExpired(this.room)) {
      if (!params.autoCreate) {
        this.sendError(ws, 'ROOM_NOT_FOUND', '找不到此房間或房間已過期。');
        safeClose(ws, 4004, 'Room not found');
        return { ok: false, error: 'ROOM_NOT_FOUND' };
      }
      await this.initRoom(roomCode);
    }

    const reqPid = typeof params.playerId === 'string' ? params.playerId.trim() : '';
    const reqToken = typeof params.token === 'string' ? params.token.trim() : '';
    const existing = reqPid ? this.room.players[reqPid] : null;
    const isRejoin = !!(existing && reqToken && existing.token === reqToken);

    let player;
    if (isRejoin) {
      // Close any stale socket bound to this player slot before rebinding.
      for (const otherWs of this.getWebSockets()) {
        if (otherWs === ws) continue;
        const att = getAttachment(otherWs);
        if (att?.playerId === existing.playerId) {
          setAttachment(otherWs, { ...att, replaced: true });
          safeClose(otherWs, 4001, 'Replaced by reconnect');
        }
      }
      if (existing.state) existing.state.turnReady = false;
      existing.online = true;
      delete existing.hostTimedOut;
      if (params.name) existing.name = sanitizeName(params.name, existing.name);
      if (this.room.status === 'lobby' && params.heroId) {
        existing.heroId = sanitizeHeroId(params.heroId);
      }
      if (this.room.hostId === existing.playerId) {
        this.room.pendingHostMigrationAt = null;
      }
      player = existing;
    } else {
      if (this.room.status !== 'lobby') {
        this.sendError(ws, 'RUN_IN_PROGRESS', '此房間已經開始冒險，無法加入新玩家。');
        safeClose(ws, 4003, 'Run already in progress');
        return { ok: false, error: 'RUN_IN_PROGRESS' };
      }
      if (this.room.playerOrder.length >= this.room.maxPlayers) {
        this.sendError(ws, 'ROOM_FULL', '房間已滿（上限 4 人）。');
        safeClose(ws, 4002, 'Room full');
        return { ok: false, error: 'ROOM_FULL' };
      }
      const playerId = this.makeId();
      const token = this.makeToken();
      const heroId = sanitizeHeroId(params.heroId);
      const slot = this.allocateSlot(this.room);
      const name = sanitizeName(params.name, `挑戰者${slot + 1}`);
      player = {
        playerId,
        token,
        slot,
        isHost: !this.room.hostId,
        name,
        heroId,
        ready: false,
        online: true,
        state: defaultPlayerState(heroId),
        joinedAt: this.now()
      };
      this.room.players[playerId] = player;
      this.room.playerOrder.push(playerId);
      if (!this.room.hostId) {
        this.room.hostId = playerId;
      }
    }

    setAttachment(ws, {
      playerId: player.playerId,
      token: player.token,
      slot: player.slot,
      name: player.name,
      heroId: player.heroId,
      isHost: player.playerId === this.room.hostId
    });

    await this.saveRoom();
    await this.scheduleNextAlarm();

    const hostSnapshot = await this.storage.get(STORAGE_KEY_SNAPSHOT);
    safeSend(ws, {
      type: 'WELCOME',
      protocolVersion: PROTOCOL_VERSION,
      playerId: player.playerId,
      reconnectToken: player.token,
      isHost: player.playerId === this.room.hostId,
      isRejoin,
      room: this.serializeRoomPublic(this.room),
      players: this.serializePlayers(this.room),
      hostSnapshot: hostSnapshot || null
    });

    if (isRejoin) {
      this.broadcast({
        type: 'PLAYER_CONNECTION',
        playerId: player.playerId,
        online: true
      }, player.playerId);
    } else {
      this.broadcast({
        type: 'PLAYER_JOINED',
        player: this.serializePlayers(this.room).find(p => p.playerId === player.playerId)
      }, player.playerId);
    }
    this.broadcastRoomUpdate();

    if (isRejoin && this.room.status === 'in_run') {
      this.broadcast({ type: 'TURN_READY_UPDATE', ...this.computeTurnReadySnapshot(this.room) });
    }
    return {
      ok: true,
      playerId: player.playerId,
      reconnectToken: player.token,
      isRejoin
    };
  }

  broadcastRoomUpdate() {
    this.broadcast({
      type: 'ROOM_UPDATE',
      room: this.serializeRoomPublic(this.room),
      players: this.serializePlayers(this.room)
    });
  }

  async closeRoom(reason) {
    for (const socket of this.getWebSockets()) {
      const attachment = getAttachment(socket);
      if (attachment?.replaced) continue;
      setAttachment(socket, { ...attachment, replaced: true });
      safeSend(socket, { type: 'ROOM_CLOSED', reason });
      safeClose(socket, 4006, 'Room closed');
    }
    this.room = null;
    await this.storage.deleteAll();
  }

  async removePlayer(playerId, reason = 'left') {
    const player = this.room.players[playerId];
    if (!player) return;

    const successor = this.room.hostId === playerId && Object.values(this.room.players)
      .filter(p => p.playerId !== playerId && p.online)
      .sort((a, b) => a.slot - b.slot)[0];
    if (this.room.hostId === playerId && !successor) {
      return this.closeRoom(reason === 'timeout' ? '房主連線中斷，房間已解散。' : '房主已離開，房間已解散。');
    }
    if (successor) {
      this.room.hostId = successor.playerId;
      this.room.pendingHostMigrationAt = null;
      player.isHost = false;
      if (reason === 'timeout') player.hostTimedOut = true;
      successor.isHost = true;
      this.syncSocketAttachment(playerId);
      this.syncSocketAttachment(successor.playerId);
    }
    // A timed-out host may still reconnect as a guest using the original token.
    if (reason !== 'timeout') {
      delete this.room.players[playerId];
      delete this.room.votes[playerId];
      this.room.playerOrder = this.room.playerOrder.filter(id => id !== playerId);
    }

    await this.saveRoom();
    await this.scheduleNextAlarm();

    if (successor) {
      const hostSnapshot = await this.storage.get(STORAGE_KEY_SNAPSHOT);
      this.broadcast({
        type: 'HOST_CHANGED', oldHostId: playerId, newHostId: successor.playerId,
        newHostName: successor.name, reason, room: this.serializeRoomPublic(),
        players: this.serializePlayers(), hostSnapshot: hostSnapshot || null
      });
    } else {
      this.broadcast({ type: 'PLAYER_LEFT', playerId, reason });
    }
    this.broadcastRoomUpdate();

    if (this.room.status === 'in_run' && this.room.playerOrder.length > 0) {
      const snap = this.computeTurnReadySnapshot(this.room);
      this.broadcast({
        type: 'TURN_READY_UPDATE',
        playerId,
        ready: false,
        ...snap
      });
    }
  }

  async handleDisconnect(ws) {
    const att = getAttachment(ws);
    if (!att || att.replaced || !att.playerId) return;

    await this.ensureLoaded();
    if (!this.room) return;
    const player = this.room.players[att.playerId];
    if (!player?.online) return;

    // Ignore stale close event if this player already rebound a newer socket.
    const currentWs = this.findSocketByPlayerId(att.playerId);
    if (currentWs && currentWs !== ws) return;

    player.online = false;
    if (player.state) player.state.turnReady = false;
    const hadVote = Object.prototype.hasOwnProperty.call(this.room.votes, player.playerId);
    if (hadVote) delete this.room.votes[player.playerId];
    if (this.room.status === 'lobby') {
      player.ready = false;
    }

    const otherOnline = this.countOnlinePlayers(this.room) > 0;
    if (this.room.hostId === player.playerId) {
      this.room.pendingHostMigrationAt = this.now() + HOST_GRACE_MS;
    }

    await this.saveRoom();
    await this.scheduleNextAlarm();

    this.broadcast({
      type: 'PLAYER_CONNECTION',
      playerId: player.playerId,
      online: false,
      hostMigrationAt: this.room.hostId === player.playerId
        ? this.room.pendingHostMigrationAt
        : null
    }, player.playerId);
    this.broadcastRoomUpdate();
    if (hadVote) {
      this.broadcast({
        type: 'MAP_VOTES_UPDATE',
        playerId: player.playerId,
        nodeId: null,
        votes: { ...this.room.votes }
      });
    }

    if (this.room.status === 'in_run' && otherOnline) {
      const snap = this.computeTurnReadySnapshot(this.room);
      this.broadcast({
        type: 'TURN_READY_UPDATE',
        playerId: player.playerId,
        ready: false,
        ...snap
      });
    }
  }

  async handleMessage(ws, raw) {
    await this.ensureLoaded();
    if (!this.room) {
      this.sendError(ws, 'ROOM_NOT_FOUND', '房間不存在或已關閉。');
      return;
    }

    const text = typeof raw === 'string'
      ? raw
      : (raw instanceof ArrayBuffer ? new TextDecoder().decode(raw) : String(raw || ''));

    // Lightweight plain-text keepalive fallback (CF auto-response usually handles this before wake).
    if (text === 'ping') {
      safeSend(ws, 'pong');
      return;
    }

    const bytes = utf8ByteLength(text);
    if (bytes > MAX_SNAPSHOT_BYTES) {
      this.sendError(ws, 'PAYLOAD_TOO_LARGE', '訊息體積超過上限。');
      return;
    }

    let msg;
    try {
      msg = JSON.parse(text);
    } catch {
      this.sendError(ws, 'INVALID_JSON', '訊息格式錯誤（非合法 JSON）。');
      return;
    }
    if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') {
      this.sendError(ws, 'INVALID_MESSAGE', '缺少訊息類型 type。');
      return;
    }

    const type = msg.type.toUpperCase();
    if (type === 'PING') {
      safeSend(ws, { type: 'PONG', ts: this.now() });
      return;
    }

    if (type !== 'HOST_SNAPSHOT' && bytes > MAX_MESSAGE_BYTES) {
      this.sendError(ws, 'PAYLOAD_TOO_LARGE', '一般訊息不可超過 64 KB。');
      return;
    }

    const att = getAttachment(ws);
    const playerId = att?.playerId;
    if (att?.replaced || !this.room) return;
    const player = playerId ? this.room.players[playerId] : null;
    if (!player) {
      this.sendError(ws, 'UNAUTHORIZED', '尚未完成連線註冊。');
      return;
    }

    const isHost = playerId === this.room.hostId;
    const requireHost = (code = 'HOST_ONLY') => {
      if (!isHost) {
        this.sendError(ws, code, '只有房主可以執行此操作。');
        return false;
      }
      return true;
    };

    switch (type) {
      case 'HELLO': {
        if (typeof msg.name === 'string') {
          player.name = sanitizeName(msg.name, player.name);
        }
        if (this.room.status === 'lobby' && typeof msg.heroId === 'string') {
          player.heroId = sanitizeHeroId(msg.heroId);
          player.state = defaultPlayerState(player.heroId);
        }
        this.syncSocketAttachment(playerId);
        await this.saveRoom();
        this.broadcastRoomUpdate();
        break;
      }

      case 'SELECT_HERO': {
        if (this.room.status !== 'lobby') {
          this.sendError(ws, 'INVALID_PHASE', '冒險開始後無法更換職業。');
          return;
        }
        player.heroId = sanitizeHeroId(msg.heroId);
        player.state = defaultPlayerState(player.heroId);
        this.syncSocketAttachment(playerId);
        await this.saveRoom();
        this.broadcastRoomUpdate();
        break;
      }

      case 'SET_READY': {
        if (this.room.status !== 'lobby') return;
        player.ready = !!msg.ready;
        await this.saveRoom();
        this.broadcastRoomUpdate();
        break;
      }

      case 'UPDATE_SETTINGS': {
        if (!requireHost()) return;
        if (this.room.status !== 'lobby') {
          this.sendError(ws, 'INVALID_PHASE', '冒險開始後無法修改房間設定。');
          return;
        }
        this.room.settings = sanitizeSettings(msg.settings, this.room.settings);
        await this.saveRoom();
        this.broadcastRoomUpdate();
        break;
      }

      case 'START_RUN': {
        if (!requireHost()) return;
        if (this.room.status !== 'lobby') {
          this.sendError(ws, 'INVALID_PHASE', '房間已不在大廳狀態。');
          return;
        }
        const onlinePlayers = this.room.playerOrder.map(id => this.room.players[id]).filter(p => p && p.online);
        if (!onlinePlayers.length || !onlinePlayers.every(p => p.ready)) {
          this.sendError(ws, 'NOT_ALL_READY', '需等待所有玩家點選右側勾勾準備後才能開始遊戲。');
          return;
        }
        // A lobby member could join or leave while the host is starting a saved run.
        const heroes = msg.resumeHeroes;
        if (heroes && (Object.keys(heroes).length !== this.room.playerOrder.length ||
            this.room.playerOrder.some(id => typeof heroes[id] !== 'string'))) {
          this.sendError(ws, 'ROSTER_CHANGED', '房間成員已變動，請重新確認存檔槽位。');
          return;
        }
        const providedSeed = Number(msg.seed);
        this.room.seed = Number.isFinite(providedSeed) && providedSeed > 0
          ? (providedSeed >>> 0)
          : this.makeSeed();
        this.room.status = 'in_run';
        this.room.act = 1;
        this.room.floor = 0;
        this.room.currentNodeId = null;
        this.room.currentRoomKind = null;
        this.room.votes = {};
        for (const id of this.room.playerOrder) {
          const p = this.room.players[id];
          if (!p) continue;
          if (heroes) {
            p.heroId = sanitizeHeroId(heroes[id]);
            this.syncSocketAttachment(id);
          }
          p.ready = false;
          p.state = defaultPlayerState(p.heroId);
        }
        await this.storage.delete(STORAGE_KEY_SNAPSHOT);
        await this.saveRoom();
        this.broadcast({
          type: 'RUN_STARTED',
          seed: this.room.seed,
          settings: this.room.settings,
          players: this.serializePlayers(this.room),
          startedAt: this.now()
        });
        this.broadcastRoomUpdate();
        break;
      }

      case 'MAP_VOTE': {
        const nodeId = typeof msg.nodeId === 'string' ? msg.nodeId.slice(0, 64) : '';
        if (!nodeId) {
          delete this.room.votes[playerId];
        } else {
          this.room.votes[playerId] = nodeId;
        }
        await this.saveRoom();
        this.broadcast({
          type: 'MAP_VOTES_UPDATE',
          playerId,
          nodeId: nodeId || null,
          votes: { ...this.room.votes }
        });
        break;
      }

      case 'ENTER_NODE': {
        if (!requireHost()) return;
        const nodeId = typeof msg.nodeId === 'string' ? msg.nodeId.slice(0, 64) : null;
        const floor = Number.isFinite(Number(msg.floor)) ? Math.max(0, Math.floor(Number(msg.floor))) : this.room.floor;
        const act = Number.isFinite(Number(msg.act)) ? Math.max(1, Math.min(3, Math.floor(Number(msg.act)))) : this.room.act;
        const roomKind = typeof msg.roomKind === 'string' ? msg.roomKind.slice(0, 32) : null;
        if (!nodeId || (act === this.room.act && nodeId === this.room.currentNodeId)) return;
        this.room.currentNodeId = nodeId;
        this.room.floor = floor;
        this.room.act = act;
        this.room.currentRoomKind = roomKind;
        this.room.votes = {};
        for (const id of this.room.playerOrder) {
          if (this.room.players[id]?.state) {
            this.room.players[id].state.turnReady = false;
          }
        }
        await this.saveRoom();
        this.broadcast({
          type: 'NODE_ENTERED',
          nodeId,
          floor,
          act,
          roomKind,
          payload: msg.payload ?? null,
          votesCleared: true
        });
        this.broadcastRoomUpdate();
        break;
      }

      case 'PLAYER_STATE': {
        const prevAlive = player.state?.alive !== false;
        // A stale HUD update must not restore readiness after card support.
        const turnReady = player.state?.turnReady === true && msg.state?.alive !== false;
        player.state = sanitizePlayerState({ ...msg.state, turnReady }, player.state);
        const nextAlive = player.state?.alive !== false;
        await this.saveRoom();
        this.broadcast({
          type: 'PLAYER_STATE_UPDATE',
          playerId,
          state: player.state
        }, playerId);
        if (this.room.status === 'in_run' && prevAlive !== nextAlive) {
          this.broadcast({
            type: 'TURN_READY_UPDATE',
            playerId,
            ready: !!player.state?.turnReady,
            ...this.computeTurnReadySnapshot(this.room)
          });
        }
        break;
      }

      case 'TURN_READY': {
        if (this.room.status !== 'in_run' || !player.online || player.state?.alive === false) return;
        const ready = !!msg.ready;
        player.state = sanitizePlayerState({ ...player.state, turnReady: ready }, player.state);
        await this.saveRoom();
        const snap = this.computeTurnReadySnapshot(this.room);
        this.broadcast({
          type: 'TURN_READY_UPDATE',
          playerId,
          ready,
          ...snap
        });
        break;
      }

      case 'RESET_TURN_READY': {
        if (!requireHost()) return;
        for (const id of this.room.playerOrder) {
          if (this.room.players[id]?.state) {
            this.room.players[id].state.turnReady = false;
          }
        }
        await this.saveRoom();
        this.broadcast({
          type: 'TURN_READY_UPDATE',
          playerId: null,
          ready: false,
          ...this.computeTurnReadySnapshot(this.room)
        });
        break;
      }

      case 'COMBAT_RELAY': {
        const event = typeof msg.event === 'string' ? msg.event.slice(0, 48) : '';
        if (!event) {
          this.sendError(ws, 'INVALID_EVENT', 'COMBAT_RELAY 缺少 event 名稱。');
          return;
        }
        if (['COMBAT_INIT', 'COMBAT_INTRO_START', 'ENEMY_SYNC', 'ENEMY_PHASE_START', 'ENEMY_TURN_RESULT', 'INQUISITOR_VERDICT',
             'KILL_CLAIM_GRANTED', 'ENEMY_BLOCK_BROKEN', 'ROUND_START', 'COMBAT_END', 'RUN_ENDED'].includes(event) &&
            !requireHost(event === 'INQUISITOR_VERDICT' ? 'FORBIDDEN' : 'HOST_ONLY')) return;
        this.room.seq = (this.room.seq || 0) + 1;
        const target = typeof msg.toPlayerId === 'string' && msg.toPlayerId;
        const resetTurnOnEvent = isHost && ['COMBAT_INIT', 'ROUND_START', 'COMBAT_END'].includes(event);
        if (resetTurnOnEvent) {
          for (const id of this.room.playerOrder) {
            if (this.room.players[id]?.state) {
              this.room.players[id].state.turnReady = false;
            }
          }
        }
        if (event === 'RUN_ENDED' && isHost) {
          this.room.status = 'ended';
        }
        await this.saveRoom();

        const packet = {
          type: 'COMBAT_EVENT',
          fromPlayerId: playerId,
          event,
          payload: msg.payload ?? null,
          seq: this.room.seq,
          ts: this.now()
        };
        if (target) {
          this.sendToPlayer(target, packet);
          if (msg.echo) safeSend(ws, packet);
        } else {
          this.broadcast(packet, msg.echo ? null : playerId);
        }
        break;
      }

      case 'ROOM_EVENT_RELAY': {
        const event = typeof msg.event === 'string' ? msg.event.slice(0, 48) : '';
        if (!event) {
          this.sendError(ws, 'INVALID_EVENT', 'ROOM_EVENT_RELAY 缺少 event 名稱。');
          return;
        }
        if (['CHEST_OFFER', 'CHEST_RESULT', 'EVENT_DECISION', 'EVENT_VOTE_STATE', 'MAP_VOTE_RESULT'].includes(event) && !requireHost()) return;
        this.room.seq = (this.room.seq || 0) + 1;
        await this.saveRoom();
        const packet = {
          type: 'ROOM_EVENT',
          fromPlayerId: playerId,
          event,
          payload: msg.payload ?? null,
          seq: this.room.seq,
          ts: this.now()
        };
        if (typeof msg.toPlayerId === 'string' && msg.toPlayerId) {
          this.sendToPlayer(msg.toPlayerId, packet);
          if (msg.echo) safeSend(ws, packet);
        } else {
          this.broadcast(packet, msg.echo ? null : playerId);
        }
        break;
      }

      case 'EMOTE': {
        const emoteId = typeof msg.emoteId === 'string' ? msg.emoteId.slice(0, 32) : 'ping';
        const emoteText = typeof msg.text === 'string'
          ? Array.from(msg.text.replace(/[\u0000-\u001f\u007f]/g, '').trim()).slice(0, MAX_EMOTE_TEXT_LEN).join('')
          : '';
        this.broadcast({
          type: 'EMOTE_EVENT',
          fromPlayerId: playerId,
          emoteId,
          text: emoteText,
          ts: this.now()
        });
        break;
      }

      case 'HOST_SNAPSHOT': {
        if (!requireHost()) return;
        const snapshot = msg.snapshot ?? null;
        if (snapshot === null) {
          await this.storage.delete(STORAGE_KEY_SNAPSHOT);
        } else {
          await this.storage.put(STORAGE_KEY_SNAPSHOT, {
            savedAt: this.now(),
            seq: this.room.seq,
            data: snapshot
          });
        }
        this.room.lastActiveAt = this.now();
        await this.storage.put(STORAGE_KEY_ROOM, this.room);
        safeSend(ws, { type: 'HOST_SNAPSHOT_ACK', seq: this.room.seq, savedAt: this.now() });
        break;
      }

      case 'RESTART_LOBBY': {
        if (!requireHost()) return;
        this.room.status = 'lobby';
        this.room.seed = null;
        this.room.act = 1;
        this.room.floor = 0;
        this.room.currentNodeId = null;
        this.room.currentRoomKind = null;
        this.room.votes = {};
        for (const id of this.room.playerOrder) {
          const p = this.room.players[id];
          if (!p) continue;
          p.ready = false;
          p.state = defaultPlayerState(p.heroId);
        }
        await this.storage.delete(STORAGE_KEY_SNAPSHOT);
        await this.saveRoom();
        this.broadcastRoomUpdate();
        break;
      }

      case 'KICK': {
        if (!requireHost()) return;
        const targetId = typeof msg.targetPlayerId === 'string' ? msg.targetPlayerId : '';
        if (!targetId || targetId === playerId || !this.room.players[targetId]) return;
        const targetWs = this.findSocketByPlayerId(targetId);
        if (targetWs) {
          const targetAtt = getAttachment(targetWs);
          setAttachment(targetWs, { ...targetAtt, replaced: true });
          safeSend(targetWs, { type: 'KICKED', reason: '你已被房主移出房間。' });
          safeClose(targetWs, 4005, 'Kicked by host');
        }
        await this.removePlayer(targetId, 'kicked');
        break;
      }

      case 'LEAVE': {
        setAttachment(ws, { ...att, isHost: false, replaced: true });
        safeClose(ws, 1000, 'Left room');
        await this.removePlayer(playerId, 'left');
        break;
      }

      default:
        this.sendError(ws, 'UNKNOWN_TYPE', `未知的訊息類型：${type}`);
    }
  }

  async handleAlarm() {
    await this.ensureLoaded();
    if (!this.room) return;

    const ts = this.now();
    if (this.isExpired(this.room)) {
      return this.closeRoom('房間已逾時關閉。');
    }

    if (this.room.pendingHostMigrationAt && ts >= this.room.pendingHostMigrationAt) {
      const host = this.room.players[this.room.hostId];
      if (!host || !host.online) {
        return this.removePlayer(this.room.hostId, 'timeout');
      } else {
        this.room.pendingHostMigrationAt = null;
        await this.saveRoom();
      }
    }

    await this.scheduleNextAlarm();
  }
}
