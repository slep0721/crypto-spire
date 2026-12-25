# Crypto Spire Co-op v1 WebSocket Protocol

Protocol Version: `1`  
Architecture: **Dumb Relay + Host-Authoritative Co-op PvE (2–4 players)**

## 1. Connection & Reconnect

Connect via WebSocket:

```text
wss://<worker-host>/ws/<ROOM_CODE>?name=<nickname>&hero=<DES|3DES|AES>&pid=<optional>&token=<optional>
```

- `ROOM_CODE`: 4 uppercase characters from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`.
- First join returns `WELCOME` with `{ playerId, reconnectToken, isHost, room, players, hostSnapshot }`.
- Keep `playerId` and `reconnectToken` in client memory / `sessionStorage`. Reconnecting with `?pid=<playerId>&token=<reconnectToken>` rebinds the exact slot, restores `isHost`, and works even after `status === 'in_run'`.
- Keepalive: Send plain text `"ping"` every ~25s. Cloudflare edge auto-replies `"pong"` without waking the Durable Object. JSON `{ "type": "PING" }` is also supported (`{ "type": "PONG", "ts" }`).

### Close Codes

| Code | Meaning |
| :--- | :--- |
| `1000` | Graceful `LEAVE` |
| `4001` | Socket replaced by a reconnect for the same player |
| `4002` | Room full (max 4 players) |
| `4003` | Run already in progress (new joins disallowed) |
| `4004` | Room not found or expired |
| `4005` | Kicked by host |
| `4006` | Room closed by TTL expiry |

## 2. Client → Server Messages

| `type` | Permission | Fields | Purpose |
| :--- | :--- | :--- | :--- |
| `HELLO` | Any | `name?`, `heroId?` | Update nickname (or hero in lobby) |
| `SELECT_HERO` | Any (lobby) | `heroId` (`DES`/`3DES`/`AES`) | Choose character (duplicates allowed) |
| `SET_READY` | Any (lobby) | `ready: boolean` | Toggle lobby ready flag |
| `UPDATE_SETTINGS` | Host (lobby) | `settings: { ascension, dreadMode, endingMode, act1Variant }` | Update run settings |
| `START_RUN` | Host (lobby) | `seed?` | Start run; broadcasts shared RNG seed |
| `MAP_VOTE` | Any | `nodeId` (empty clears) | Vote next node on shared map |
| `ENTER_NODE` | Host | `nodeId, floor, act, roomKind, payload?` | Advance entire party to room & clear votes |
| `PLAYER_STATE` | Any | `state: { hp, maxHp, block, energy, maxEnergy, gold, deckSize, alive, turnReady, statusSummary, heroNote? }` | Sync teammate HUD bar |
| `TURN_READY` | Any | `ready: boolean` | Toggle End Turn readiness |
| `RESET_TURN_READY` | Host | — | Reset all turn-ready flags |
| `COMBAT_RELAY` | Any | `event, payload?, toPlayerId?, echo?` | Host-authoritative combat messages |
| `ROOM_EVENT_RELAY` | Any | `event, payload?, toPlayerId?, echo?` | Campfire mend, chest relic pick, events |
| `EMOTE` | Any | `emoteId, text?` | Quick ping/emote (max 40 chars) |
| `HOST_SNAPSHOT` | Host | `snapshot` (≤128 KB JSON or `null`) | Save reconnect checkpoint in DO storage |
| `RESTART_LOBBY` | Host | — | Reset room to lobby for rematch |
| `KICK` | Host | `targetPlayerId` | Remove a player |
| `LEAVE` | Any | — | Host departure closes the room for everyone. Guests leave individually. |

## 3. Recommended `COMBAT_RELAY` `event` Names

- `COMBAT_INIT` (Host → All): `{ enemies, act, floor, roomKind, partyScale }`
- `ENEMY_ACTION` (Client → Host via `toPlayerId: hostId`): `{ actionId, targetIdx, damage?, hits?, debuffs?, special? }`
- `ENEMY_SYNC` (Host → All): `{ enemies, floatingText? }` (canonical HP / block / debuffs / `invincibleLeft`)
- `ALLY_SUPPORT` (Client → Target or All): `{ kind: 'block'|'energy'|'str'|'heal'|'potion', amount, cardName? }`
- `ENEMY_TURN_RESULT` (Host → All): `{ enemyAttacks, poisonTicks, nextEnemies, round }`
- `END_TURN_DONE` (Guest → Host via `toPlayerId`): Send `{ turnNum }` once after all end-turn deltas, including on end-turn defeat. The host waits up to 3 seconds for online living guests.
- `ENEMY_PHASE_START` (Host → All): Apply `{ turnNum, enemies }` before resolving enemy intents. The host can replay this snapshot to a late guest on `END_TURN_DONE` or `REQ_SYNC` with the same turn number. Neither event resets readiness.
- `ROUND_START` (Host → All): Clears server `turnReady` flags for new turn
- `COMBAT_END` (Host → All): `{ victory, reviveDowned: true }` — clears `turnReady` flags
- `RUN_ENDED` (Host → All): `{ victory }` — sets room `status = 'ended'`

## 4. Recommended `ROOM_EVENT_RELAY` `event` Names

- `CAMPFIRE_MEND` (Client → Target): `{ healAmount, fromName }`
- `CHEST_OFFER` (Host → All): `{ relicIds }`
- `CHEST_PICK` (Client → All): `{ relicId }`
- `CHEST_RESULT` (Host → All): `{ assignments }` (tie-break resolved by host)
- `EVENT_VOTE` (Client → All): `{ nodeId, eventId, voteRound, action }`. The latest vote per server-assigned `fromPlayerId` replaces earlier votes for this round. Only online players count.
- `EVENT_DECISION` (Host → All): `{ nodeId, eventId, voteRound, action, winningTitle, votes, isLottery, candidates, lotterySeed }`. All multiplayer events start at round 0. Each bath soak advances one round. The host resolves after everyone votes or manually after one vote. For each distinct action, `{ action, title, voters, count, probability }` lists player IDs and the fraction of cast votes. A single candidate wins directly (null seed). Every split uses a seeded uniform draw over vote slots, including unequal splits.
- `EVENT_VOTE_REQUEST` (Client → Host): `{ nodeId, eventId, voteRound }` requests current state after reconnect.
- `EVENT_VOTE_STATE` (Host → Client or All): `{ decisions, nodeId?, eventId?, voteRound?, votes? }`. Replay missed decisions for the current node in order, then refresh the active round's player ID to action map. Ignore stale rounds and locked ballots.

## 5. Server → Client Messages

- `WELCOME`
- `ROOM_UPDATE`
- `PLAYER_JOINED` / `PLAYER_LEFT` / `PLAYER_CONNECTION` / `ROOM_CLOSED`
- `RUN_STARTED`
- `MAP_VOTES_UPDATE` / `NODE_ENTERED`
- `PLAYER_STATE_UPDATE`
- `TURN_READY_UPDATE` (`{ readyMap, aliveOnlineCount, readyAliveCount, offlineCount, allAliveReady }`)
- `COMBAT_EVENT` / `ROOM_EVENT` (include monotonic `seq` and `ts`)
- `EMOTE_EVENT`
- `HOST_SNAPSHOT_ACK`
- `KICKED` / `ROOM_CLOSED` / `ERROR`

## 6. Lifecycle & Hibernation Guarantees

- Every WebSocket stores `{ playerId, token, slot, name, heroId, isHost }` via `serializeAttachment()`.
- Room state and `host_snapshot` persist in Durable Object SQLite storage so waking from hibernation restores full state seamlessly.
- The host can reconnect for **45s** after an unexpected disconnect. On timeout all participants receive `ROOM_CLOSED`.
- TTL cleanup via Durable Object Alarm:
  - Empty room: **10 minutes**
  - All offline (with saved run): **6 hours**
  - Hard max room age: **24 hours**
