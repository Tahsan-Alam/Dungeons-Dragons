# Online rooms

Multiplayer uses a shared server and a durable Cloudflare D1 room record. A browser does not submit dice results, replacement game states, damage, or another player's identity. It submits a permitted action; the server authenticates its seat and applies the same rules engine used by solo play.

Rooms hold up to **10 total adventurers**, including optional companions. Remove companions in the lobby to make space for friends. The host starts after every human is ready. New seats cannot join a game already underway, but a browser with its saved seat token can reconnect. Do not share or log that token; share only the six-letter room code.

## HTTP contract

All requests use same-origin URLs. POST requests require JSON. Creation and room commands accept up to 16 KiB for a full quest. Joining and transfer requests accept up to 8 KiB. Successful responses and errors are never cached.

| Endpoint | Request | Response |
|---|---|---|
| `POST /api/rooms` | `{name, heroClass, options, requestId, draft?}` | `{session, room}` |
| `POST /api/rooms/join` | `{code, name, heroClass, requestId, heroId? or customHero?}` | `{session, room}` |
| `GET /api/rooms/:code?version=N` | `Authorization: Bearer <session.token>` | `{room}` or `{unchanged:true, version, players, hostId}` |
| `POST /api/rooms/:code` | Same authorization, `{requestId,version,command}` | `{room}` or `{left:true}` |
| `POST /api/rooms/:code/transfer` | New device sends `{action,requestId}` with `begin`, `collect` or `cancel` | Pairing digits and expiry, waiting status, cancellation, or `{session,room}` after collection |
| `POST /api/rooms/:code/transfer` | Current seat sends its bearer token and `{action:"approve",pairingCode}` | `{approved:true}` |

## Invitations and device changes

The invitation QR and shared link contain only the site root and `?room=ABCDEF`. A saved seat on the same browser can resume from the invitation or by typing the code. On a new device, a player can join an open lobby or request a move, including during play or when all seats are taken.

1. The receiving tab generates a private random UUID and keeps it in session storage. The server supplies eight digits scoped to the room for three minutes. The **Continue on this device** screen shows a countdown and a second QR containing only the room and those digits.
2. On the original device, **Switch devices** accepts the eight digits or scans the QR locally. Camera access starts on request and stops when scanning ends. Only approve a code from your own device. Scanning fills in the form and always requires **Approve switch**. A newer approval for that hero supersedes an earlier pending one. The original device retains control until collection. Cancelling before collection, leaving the room, removal or expiry invalidates the request.
3. The receiving tab polls with the private UUID. Collection atomically replaces the seat's token hash and preserves the player ID, host role, turn, game version and replay. The previous device receives `SEAT_MOVED`. If a response is lost, a retry with the same UUID returns the same seat while its new token is valid. Keep that UUID private like an admission request ID.

This moves one online seat at a time. It requires access to the original seat. It does not synchronize solo saves, settings or the rest of the library. An explicit transfer back can restore a locally deleted seat. Ordinary background saves cannot restore it.

## Retries and persistence

Create/join use a fresh client-generated random UUID (`crypto.randomUUID()`) per new intention. Keep the pending UUID if a response is lost and retry with the **same ID and parameters**: the server recovers the same seat and credentials, even after another server instance handles the request. These admission request IDs act as recovery secrets; do not share or log them. The server stores only hashes. Replaying an admission cannot restore a removed or departed seat. If no request ID is supplied, creation is intentionally a new non-recoverable request.

Commands likewise use a fresh UUID request ID for a new user intention. Retry an uncertain command using its **same** request ID. The server retains the last 128 applied command IDs per room to make ordinary short-lived retries safe. For stale commands it returns HTTP 409, `code: STALE_VERSION`, and the current room; display the update and let the player decide again.

## Camp, turns and shared chat

- `draft: true` creates an invitation before quest creation. The host saves the complete validated quest with `configure`. The `editing` command clears readiness and `hero` replaces only the authenticated player’s hero. Saving the quest clears guest readiness. `start` requires a complete quest and all seats ready, with no active editors.
- The host manages `options`, `addBot`, `remove`, and `start`. Players can `ready` or `leave`. Leaving during play converts the departing hero to a companion. In a lobby, a change to someone else’s seat can race an edit. The client rechecks its own seat before retrying a compatible edit once.
- `action` is checked against the active hero. A passage action requires a valid marker, adjacency and a cleared encounter. `skip` remains available to the host for an offline player.
- The host sets `pace` in camp or during play. The default countdown is 60 seconds. Values 30 and 90 are also supported and 0 disables countdowns. After 60 seconds without a game action, another player may send `countdown`. The active hero can cancel it with `resumeTurn` or an accepted move or action. The first active poll or command at expiry commits guard if available and end turn through the ordinary replay path. Room ownership and player control stay intact.
- `ask` publishes a server-authored answer to an authenticated room without changing game state. The last 40 exchanges carry the speaker, the source and the board position at the time of the question. Concurrent replies append to the latest conversation. Public previews exclude the log. A device can mute or interrupt its own speech synthesis independently of other players.

Poll about once per second during an active game and more slowly in the lobby. Active polls refresh each seat every 15 seconds. Hidden tabs stop polling. Camp, the turn order and the party panel use server time to mark a seat Away at 20 seconds and Offline at 45 seconds. These labels describe check-ins for this quest, not activity elsewhere. Unchanged responses omit the full board and history. A host may skip a current player's turn after that player has not polled for 45 seconds. After 90 seconds without host presence, an active human becomes host. Closing a tab does not remove a seat; explicitly Leave to release it.

Visible sessions retry network failures with increasing delays up to 15 seconds. Returning to the tab or regaining connectivity triggers a fresh check, subject to the server's rate limit. Transfer requests use the join limit for new requests, command limits for approvals and the read limit for collection or cancellation. Each room holds at most 20 active requests.

The title menu and Saved adventures check one unarchived waiting room every 2.5 seconds, rotating through saved seats. These reads use `background=1`, which does not heartbeat, transfer hosts, or extend expiration. Archiving stops these checks. Background checks stop when the page is hidden or a game is open. Human turns are never automatically submitted while away.

The local library uses IndexedDB, with one record per adventure. Each record contains its own board, saved seat, metadata, and replay. Serialized saves and revision checks prevent another tab's newer progress from being silently overwritten. Opening a saved game reloads its persisted record. Legacy solo data imports once; each legacy online seat imports independently. Deleting an entry removes this browser's copy and seat and atomically stores a deletion marker, so another tab's pending save or a legacy import cannot resurrect it. Explicitly leaving a live room converts its character to a companion. Neither action deletes another player's shared room.

Replays store an initial state and a deterministic log of accepted actions and departures inside the authoritative room record. Missed polls therefore cannot drop another player's turns from a replay. A retry does not append twice. Reconstructing yields each bot movement, action, and turn handoff; map data is shared per chapter board or structure room. Legacy rooms begin a clearly labeled partial replay at their preserved position. The viewer reconstructs in batches to keep long timelines responsive and never modifies live state. Browser copies already downloaded remain replayable after server expiry; clearing browser data removes those copies.

The database has a separate internal revision counter. All mutations, including presence, use compare-and-swap. Concurrent joins retry safely; stale game commands cannot overwrite each other. Only token hashes are stored. Authentication material and admission receipts are omitted from every room response.

Distributed D1 rate limits use hashed connection identifiers and atomic counters. Each connection has fixed one-minute limits of 12 creates, 40 joins, 900 reads, and 600 commands. Each seat also has a 120-command limit. The poll allowance supports ten players on a shared connection at a one-second interval. HTTP 429 includes `Retry-After: 60`. Production trusts Cloudflare's supplied client-address header; previews without it share one local bucket. Expired rate-limit buckets receive bounded cleanup on new buckets. No raw IP address or token is stored in this rate-limit table. These limits slow code guessing and accidental loops; they are not comprehensive protection against a distributed attack.

Room records expire after 30 days without activity; an abandoned room with no humans expires after a minute. Expiration is enforced when loading. Expired records remain in D1 until maintenance removes them; no scheduled job or paid service is installed by this implementation.

## Deployment and limits

The `.openai/hosting.json` D1 binding must be `DB`. Generate the schema migration and apply it locally before testing the preview. Sites applies the checked-in migration during deployment. An online game requires the deployed URL and Site access for every friend; a localhost URL is only the preview on one computer.

Room creation, joining, taking turns and transferring a seat need no paid AI. A configured AI adventure can use the server’s shared allowance for optional creation, narration, voice or guidance. The room polls the server for updates. A room code lets anyone who knows it claim an open seat, so share invitations privately. Before scaling beyond a small demo, plan abuse monitoring, invitation controls and expired-room cleanup.
