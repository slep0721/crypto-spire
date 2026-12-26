import { DurableObject } from 'cloudflare:workers';
import {
  CORS_HEADERS,
  PROTOCOL_VERSION,
  SERVICE_NAME,
  generateRoomCode,
  isValidRoomCode,
  normalizeRoomCode
} from './protocol.js';
import { GameRoomController } from './room-logic.js';

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS
    }
  });
}

export class GameRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    // Answer plain-text "ping" heartbeats at the edge without waking the DO.
    if (typeof this.ctx.setWebSocketAutoResponse === 'function') {
      this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    }
    this.controller = new GameRoomController({
      storage: this.ctx.storage,
      getWebSockets: () => this.ctx.getWebSockets(),
      setAlarm: (when) => this.ctx.storage.setAlarm(when),
      deleteAlarm: () => this.ctx.storage.deleteAlarm()
    });
  }

  async fetch(request) {
    const url = new URL(request.url);
    const roomCode = normalizeRoomCode(url.searchParams.get('code') || '');

    if (url.pathname === '/__internal/create' && request.method === 'POST') {
      let body = {};
      try {
        body = await request.json();
      } catch {
        // Optional body.
      }
      const result = await this.controller.initRoom(roomCode, body);
      return jsonResponse(result, result.created ? 201 : 409);
    }

    if (url.pathname === '/__internal/status' && request.method === 'GET') {
      await this.controller.ensureLoaded();
      return jsonResponse(this.controller.buildSummary());
    }

    if (url.pathname === '/__internal/ws') {
      const upgradeHeader = request.headers.get('Upgrade');
      if (!upgradeHeader || upgradeHeader.toLowerCase() !== 'websocket') {
        return jsonResponse({ error: 'Expected WebSocket upgrade' }, 426);
      }

      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
      this.ctx.acceptWebSocket(server);

      await this.controller.handleConnect(server, {
        roomCode,
        name: url.searchParams.get('name') || '',
        heroId: url.searchParams.get('hero') || '',
        playerId: url.searchParams.get('pid') || '',
        token: url.searchParams.get('token') || '',
        autoCreate: url.searchParams.get('autoCreate') === '1'
      });

      return new Response(null, { status: 101, webSocket: client });
    }

    return jsonResponse({ error: 'Not found' }, 404);
  }

  async webSocketMessage(ws, message) {
    await this.controller.handleMessage(ws, message);
  }

  async webSocketClose(ws) {
    await this.controller.handleDisconnect(ws);
  }

  async webSocketError(ws) {
    await this.controller.handleDisconnect(ws);
  }

  async alarm() {
    // Serialize the host election with reconnects and other membership changes.
    await this.ctx.blockConcurrencyWhile(() => this.controller.handleAlarm());
  }
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    const path = url.pathname;

    if (path === '/' || path === '/health') {
      return jsonResponse({
        ok: true,
        service: SERVICE_NAME,
        protocolVersion: PROTOCOL_VERSION
      });
    }

    if (path === '/api/rooms' && request.method === 'POST') {
      let bodyText = '{}';
      try {
        bodyText = await request.text();
        if (!bodyText) bodyText = '{}';
        JSON.parse(bodyText);
      } catch {
        return jsonResponse({ error: 'Invalid JSON body' }, 400);
      }

      for (let attempt = 0; attempt < 8; attempt++) {
        const roomCode = generateRoomCode();
        const stub = env.GAME_ROOMS.get(env.GAME_ROOMS.idFromName(roomCode));
        const res = await stub.fetch(`https://room.internal/__internal/create?code=${roomCode}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: bodyText
        });
        if (res.status === 201) {
          const data = await res.json();
          return jsonResponse({
            roomCode,
            wsPath: `/ws/${roomCode}`,
            room: data.summary
          }, 201);
        }
      }
      return jsonResponse({ error: 'Failed to allocate room code, please retry' }, 503);
    }

    const statusMatch = path.match(/^\/api\/rooms\/([^/]+)$/);
    if (statusMatch && request.method === 'GET') {
      const code = normalizeRoomCode(decodeURIComponent(statusMatch[1]));
      if (!isValidRoomCode(code)) {
        return jsonResponse({ exists: false, error: 'INVALID_ROOM_CODE' }, 400);
      }
      const stub = env.GAME_ROOMS.get(env.GAME_ROOMS.idFromName(code));
      const res = await stub.fetch(`https://room.internal/__internal/status?code=${code}`);
      const data = await res.json();
      return jsonResponse(data, data.exists ? 200 : 404);
    }

    const wsMatch = path.match(/^\/ws\/([^/]+)$/);
    if (wsMatch) {
      const code = normalizeRoomCode(decodeURIComponent(wsMatch[1]));
      if (!isValidRoomCode(code)) {
        return jsonResponse({ error: 'INVALID_ROOM_CODE' }, 400);
      }
      const upgradeHeader = request.headers.get('Upgrade');
      if (!upgradeHeader || upgradeHeader.toLowerCase() !== 'websocket') {
        return jsonResponse({ error: 'Expected WebSocket upgrade' }, 426);
      }

      const forwardUrl = new URL(`https://room.internal/__internal/ws`);
      forwardUrl.searchParams.set('code', code);
      for (const key of ['name', 'hero', 'pid', 'token', 'autoCreate']) {
        const val = url.searchParams.get(key);
        if (val !== null) forwardUrl.searchParams.set(key, val);
      }
      const stub = env.GAME_ROOMS.get(env.GAME_ROOMS.idFromName(code));
      return stub.fetch(forwardUrl.toString(), {
        headers: request.headers
      });
    }

    return jsonResponse({ error: 'Not found' }, 404);
  }
};
