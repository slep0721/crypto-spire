# Crypto Spire Co-op v1 WebSocket Protocol

Protocol Version: `1`  
Architecture: **Dumb Relay + Host-Authoritative Co-op PvE (2–4 players)**

## 1. Connection & Reconnect

Connect via WebSocket:

```text
wss://<worker-host>/ws/<ROOM_CODE>?name=<nickname>&hero=<DES|3DES|AES|RSA>&pid=<optional>&token=<optional>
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
| `SELECT_HERO` | Any (lobby) | `heroId` (`DES`/`3DES`/`AES`/`RSA`) | Choose character (duplicates allowed) |
| `SET_READY` | Any (lobby) | `ready: boolean` | Toggle lobby ready flag |
| `UPDATE_SETTINGS` | Host (lobby) | `settings: { ascension, dreadMode, endingMode, act1Variant }` | Update run settings |
| `START_RUN` | Host (lobby) | `seed?`, `resumeHeroes?: Record<playerId, heroId>` | Start a run with a shared seed. On resume, assign each player's saved hero before broadcasting the roster. A mismatched roster returns `ROSTER_CHANGED` and leaves the room in the lobby. |
| `MAP_VOTE` | Any | `nodeId` (empty clears) | Vote next node on shared map |
| `ENTER_NODE` | Host | `nodeId, floor, act, roomKind, payload?` | Advance entire party to room & clear votes |
| `PLAYER_STATE` | Any | `state: { hp, maxHp, block, energy, maxEnergy, gold, deckSize, alive, turnReady, statusSummary, heroNote?, screen?, nodeId?, relicIds?, handIds?, handCosts?, deckIds?, drawCount?, discardCount?, exhaustCount?, runStats? }` | Sync teammate HUD bar |
| `TURN_READY` | Online, living player in a run | `ready: boolean` | Toggle End Turn readiness. Disconnecting or reconnecting clears the player's flag and broadcasts the updated counts. |
| `RESET_TURN_READY` | Host | — | Reset all turn-ready flags |
| `COMBAT_RELAY` | Any | `event, payload?, toPlayerId?, echo?` | Host-authoritative combat messages |
| `ROOM_EVENT_RELAY` | Any | `event, payload?, toPlayerId?, echo?` | Campfire mend, chest relic pick, events |
| `EMOTE` | Any | `emoteId, text?` | Quick ping/emote (max 40 chars) |
| `HOST_SNAPSHOT` | Host | `snapshot` (≤128 KB JSON or `null`) | Save reconnect checkpoint in DO storage |
| `RESTART_LOBBY` | Host | — | Reset room to lobby for rematch |
| `KICK` | Host | `targetPlayerId` | Remove a player |
| `LEAVE` | Any | — | Remove the member immediately. If the host leaves, elect the online member with the lowest slot or close the room if none remains. |

The host can set `act1Variant` to `random`, `corridor`, `human_city` or `archive`. The chosen route and mirror boss roles are included in the host checkpoint.

### Compact HUD fields

All additions are optional. The server retains the previous value for an omitted or invalid field. Send empty arrays to clear piles. The ordinary client message limit remains 64 KiB measured in UTF-8.

- `relicIds` holds up to 64 IDs. `handIds` holds 20 and `deckIds` holds 160. Each ID consists of 1–40 ASCII letters, digits, underscores or hyphens. Cards may append one `+` to indicate an upgrade. Repeated cards use repeated IDs. `deckSize` remains the total.
- `handCosts` holds one integer from −1 to 99 per hand entry. Replacing the hand clears stale costs. A negative cost means X.
- `drawCount`, `discardCount` and `exhaustCount` are integers from 0 to 999.
- `runStats` contains six integer totals from 0 to 1,000,000,000 each. These are `damageDealt`, `blockGained`, `supportCount`, `cardsPlayed`, `downedCount` and `kills`. Count one support per successful card activation, potion or campfire mend. Personal checkpoints store these totals at room entry.

## 3. Recommended `COMBAT_RELAY` `event` Names

- `COMBAT_INIT` (Host → All): `{ enemies, act, floor, kind, partyScale, combatSeed, mpAttempt }`
- `COMBAT_INTRO_READY` (Guest → Host) reports completion of the primordial boss intro using `{ combatSeed, mpAttempt }`. The host can broadcast the same event with `readyCount` for display. Count online players once per attempt.
- `COMBAT_INTRO_START` (Host → All only) releases the intro barrier before opening relics and turn one. Scope by `{ combatSeed, mpAttempt }`. Each client waits at most 15 seconds after its own intro. Restored checkpoints skip the barrier.
- `ENEMY_ACTION` (Client → Host via `toPlayerId: hostId`): `{ actionId, targetIdx, damage?, hits?, debuffs?, special? }`
- `INQUISITOR_VERDICT` (Host → All, `echo: false`): `{ combatSeed, turnNum, uid, limit, partyCount, triggerPlayerId, triggerName, enemies }`. Guests report each non-echo card via `ENEMY_DELTA` with `{ combatSeed, turnNum, uid, inquisitorCardPlayed: 1 }`. At 12 cards per party member the host resets the shared count and grants one Strength. Apply the snapshot and lock readiness once per turn, finish pending effects, then use the normal end-turn handshake. Non-host verdicts return `FORBIDDEN`.
- `ENEMY_DELTA` (Guest → Host) reports personal theft as `{ combatSeed, uid, stolenGoldDelta }`. The host tracks `stolenGoldByPlayer` and `stealAttempts`. Each client retains its own stolen gold and imprint on sync.
- Damage `ENEMY_DELTA` packets target the host and identify `combatSeed`, `mpAttempt` and enemy `uid`. For a hit reduced by a safety code, `hitSafety: true` carries `rawHp` after local block but before the code. If the last code was already consumed, the host restores that damage plus any block overflow, then applies intangible and invincibility limits. `poodleHit: true` reports an attack instead of `dStr`. The host caps the team's triggers at four per round.
- Reflections use one `ENEMY_DELTA` per attacker with `reflectHits: [{ dmg, ignoreBlock: true }]` (up to 64 positive integer hits in order). Send before downed status or `WANG_BARRAGE_RESULT`. The host accepts late batches after `ROUND_START` in the same combat attempt. Final attacks still wait for survival results.
- `KILL_CLAIM_GRANTED` (Host → killer via `toPlayerId`) carries `{ combatSeed, uid, kind, cardUid, gain }`. Only a lethal `ENEMY_DELTA` with `killClaim: { kind, cardUid, gain }` qualifies. Grant once before the lethal snapshot, with `ritual_dagger` gaining 3 or 5 damage or `bookworm` upgrading one card.
- `ENEMY_BLOCK_BROKEN` (Host → All, `echo: false`) carries `{ combatSeed, uid, enemyName, breakerId, breakerName }`. Each living Cipher Wedge owner gains one energy and draws one card once per turn. After turn end both rewards move to the next turn. Guests sending either host-only reward event receive `HOST_ONLY`.
- `ENEMY_DELTA` can apply `debuffKind: 'coopMark'` with positive integer `debuffAmt`. Artifact absorbs the application. Each attack hit sends `attackHit: true`. The host consumes at most one available mark per hit and awards 3 block to the attacker locally or through targeted `ALLY_SUPPORT`. Enemy snapshots carry the remaining `coopMark`.
- Optional `teamHits` on `ENEMY_SYNC`, `COMBAT_END` and `RUN_ENDED` maps guest IDs to absolute `{ damageDealt, kills }` credited by the host after mitigation and overkill. Repeated snapshots do not add damage twice.
- `ENEMY_SYNC` (Host → All): `{ enemies, floatingText? }` (canonical HP / block / debuffs / `invincibleLeft` / `_poodlePugnaciousTurnCount`)
- `ALLY_SUPPORT` (Client → Target or All): `{ combatSeed, mpAttempt, turnNum, kind: 'batch'|'block'|'energy'|'draw'|'str'|'heal'|'potion', amount?, potionId?, cardName?, fromName?, block?, energy?, draw?, str?, dex?, artifact?, heal? }`. Queue support for the sender’s turn until the recipient finishes that turn’s opening draw.
  - Co-op cards use `kind: 'batch'` once per activation with `echo: false`. The server relays `COMBAT_EVENT` to `toPlayerId` or to everyone except the caster. Relaying support never changes `turnReady` or triggers a `TURN_READY_UPDATE`.
  - While a recipient is voluntarily waiting for teammates, card effects apply this turn, including energy and draws under normal draw rules. This also applies to legacy `energy` and `draw` messages. The recipient stays ready unless they select 「取消 ✅」 to send `TURN_READY { ready: false }` and resume play before everyone is ready.
  - Only an Inquisitor lock or enemy-phase resolution defers card energy and draws to the next turn. Other card effects apply immediately. Downed allies retain the existing revival rules.
  - Support potions preserve readiness. Even after a voluntary turn end, defer energy, draw and hand-dependent potions to the next turn. The artifact potion grants its artifact immediately and defers only the draw. Card-choice potions are self-use only.
- `ENEMY_TURN_RESULT` (Host → All): `{ enemyAttacks, poisonTicks, nextEnemies, round }`
- `END_TURN_DONE` (Guest → Host via `toPlayerId`): Send `{ turnNum }` once after all end-turn deltas, including on end-turn defeat. The host waits up to 3 seconds for online living guests.
- `ENEMY_PHASE_START` (Host → All): Apply `{ turnNum, enemies }` before resolving enemy intents. The host can replay this snapshot to a late guest on `END_TURN_DONE` or `REQ_SYNC` with the same turn number. Neither event resets readiness.
- `WANG_BARRAGE_RESULT` and `CORE_BURST_RESULT` (Guest → Host via `toPlayerId`) carry `{ combatSeed, turnNum, survived }` after local damage. The host waits for each living guest at phase start to report, disconnect or fall. After 15 seconds the host uses current online and alive status for missing reports, then decides victory or wipe.
- `ROUND_START` (Host → All): Clears server `turnReady` flags for new turn
- `COMBAT_END` (Host → All): `{ victory, reviveDowned: true, escaped? }` — clears `turnReady` flags. If all enemies escaped, return to the map without loot.
- `RUN_ENDED` (Host → All): `{ victory }` — sets room `status = 'ended'`

## 4. Recommended `ROOM_EVENT_RELAY` `event` Names

- `CAMPFIRE_MEND` (Client → Target): `{ healAmount, fromName }`
- `CHEST_OFFER` (Host → All): `{ nodeId, relicIds, baseGold, goldAmt }`
- `CHEST_PICK` (Client → All): `{ relicId }`
- `CHEST_RESULT` (Host → All): `{ nodeId, assignments, baseGold, goldAmt }`. The host resolves ties. Each player adds their own Mirror bonus to `baseGold` before applying ascension scaling. `goldAmt` is the scaled base for older clients.
- `EVENT_CHOICE` (Client → All) announces `{ nodeId, eventTitle, choiceText }` for personal events. Shared votes apply to `ev_black_poodle`, `ev_beast_arena`, `ev_face_fear`, `ev_hc_sewer_gate`, `ev_royal_bath` and five co-op-only events (`ev_mp_exchange`, `ev_mp_relay`, `ev_mp_mirror`, `ev_mp_oath`, `ev_mp_cache`). For co-op-only events, the host saves the decision alongside the event-entry checkpoint. Clients replay it against the saved deck and event seed. The node, event ID and round prevent duplicate grants.
- `EVENT_VOTE` (Client → All): `{ nodeId, eventId, voteRound, action }`. The latest vote per server-assigned `fromPlayerId` replaces earlier votes for this round. Only online players count.
- `EVENT_DECISION` (Host → All): `{ nodeId, eventId, voteRound, action, winningTitle, votes, isLottery, candidates, lotterySeed }`. Shared events start at round 0. Each bath soak advances one round. The host resolves after everyone votes or manually after one vote. For each distinct action, `{ action, title, voters, count, probability }` lists player IDs and the fraction of cast votes. A single candidate wins directly (null seed). Every split uses a seeded uniform draw over vote slots, including unequal splits.
- `EVENT_VOTE_REQUEST` (Client → Host): `{ nodeId, eventId, voteRound }` requests current state after reconnect.
- `EVENT_VOTE_STATE` (Host → Client or All): `{ decisions, nodeId?, eventId?, voteRound?, votes? }`. Replay missed decisions for the current node in order, then refresh the active round's player ID to action map. Ignore stale rounds and locked ballots.

## 5. Server → Client Messages

- `WELCOME`
- `HOST_CHANGED` carries `{ oldHostId, newHostId, newHostName, reason: 'left' | 'timeout', room, players, hostSnapshot }`. The snapshot has the same shape as in `WELCOME`. The server follows with `ROOM_UPDATE` and, during a run, `TURN_READY_UPDATE`.
- `ROOM_UPDATE`
- `PLAYER_JOINED` / `PLAYER_LEFT` / `PLAYER_CONNECTION` / `ROOM_CLOSED`
- `RUN_STARTED`
- `MAP_VOTES_UPDATE` / `NODE_ENTERED`
- `PLAYER_STATE_UPDATE` includes the player's current screen and map node for party activity and campfire eligibility. Optional `screen` (up to 32 characters) and `nodeId` (up to 40) accept ASCII letters, digits, underscores and hyphens. Both default to an empty string. Omitted or invalid values retain the last valid value. Send an empty string to clear a field.
- `TURN_READY_UPDATE` (`{ readyMap, aliveOnlineCount, readyAliveCount, offlineCount, allAliveReady }`)
- `COMBAT_EVENT` / `ROOM_EVENT` (include monotonic `seq` and `ts`)
- `EMOTE_EVENT`
- `HOST_SNAPSHOT_ACK`
- `KICKED` / `ROOM_CLOSED` / `ERROR`

## 6. Lifecycle & Hibernation Guarantees

- Every WebSocket stores `{ playerId, token, slot, name, heroId, isHost }` via `serializeAttachment()`.
- Room state and `host_snapshot` persist in Durable Object SQLite storage so waking from hibernation restores full state seamlessly.
- The host can reconnect for **45s** after an unexpected disconnect. During this grace period `pendingHostMigrationAt` is the deadline and the room cannot advance a ready turn. On timeout, elect the online member with the lowest slot. Close the room if nobody is online.
- Election updates the host ID, socket roles and public roster and clears the deadline. Explicit departure removes the old slot. Timeout preserves it as an offline guest with `hostTimedOut: true` until reconnect. This slot does not block map votes. Reconnecting does not reclaim host privileges.
- The successor continues local play, takes over votes, broadcasts live enemies and turn number, and uploads the shared checkpoint with the new roster. Existing combat reconnects restart from the room opening. Guests resend personal checkpoints to the new host.
- TTL cleanup via Durable Object Alarm:
  - Empty room: **10 minutes**
  - All offline (with saved run): **6 hours**
  - Hard max room age: **24 hours**
