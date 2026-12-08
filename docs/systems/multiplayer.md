# Multiplayer

> **Status: Draft.** The netcode approach gets its own ADR before M4.

## Goals

- Smooth online races in a **browser** (no UDP sockets in browsers; WebSocket or WebRTC/WebTransport only).
- **Server authority** over anything that affects ranked, XP or currency.
- Playable with ~50–150 ms latency.

## Lobbies – Draft

| Lobby type | How players join | Size |
|---|---|---|
| Casual matchmaking | Queue, region-based | Up to 12 (AI may fill) |
| Ranked matchmaking | Queue by MMR, region, class | 6–12, no AI |
| Private lobby | Invite code / link | 2–12 |

Flow: queue → match found → load track → countdown → race → results → return to lobby / requeue.

## Netcode options

| Option | How it works | Pros | Cons |
|---|---|---|---|
| **A. Authoritative server simulation** | Server runs the physics; clients send inputs, predict locally, reconcile | Strongest anti-cheat; one truth | Server CPU per race; needs deterministic-enough physics and client prediction |
| **B. Client-authoritative + server validation** | Each client simulates its own car and sends state; server checks plausibility | Cheap servers; simpler | Easier to cheat; contact between cars is hard to resolve fairly |
| **C. Peer-to-peer (WebRTC)** | Clients share state directly | No game servers | Unfair for ranked, NAT issues, no authority |

**Draft recommendation:** **A for ranked**, possibly **B for casual/private** early on if server cost matters. Arcade physics on ovals is simple, which keeps server simulation cheap. C is not suitable for ranked.

### Key techniques (to plan for, not implement now)

- Fixed simulation tick (e.g. 60 Hz) shared via `shared/` physics constants.
- Client-side prediction of the local car; interpolation of remote cars.
- Server reconciliation on mismatch; lag compensation for contact.
- Transport: WebSocket first (simple, works everywhere); WebTransport/WebRTC data channels later if needed for latency.

### What M1 already gives online play (prompt 03)

- **Contact and AI are deterministic and seeded.** A race is fully defined by its `RaceConfig` (track, car class, laps, opponents, AI difficulty, **seed**, player grid slot) plus the human inputs per step. Drafting, car-to-car contact and the AI all run inside the shared race step (`stepRace` in `shared/src/race/race.ts`), in a fixed order, as pure code. A server can re-run a race with `simulateRace(config, humanInputs)`. Tests pin this with a 12-car determinism test and a multi-car golden hash (`shared/src/race/multi-car.test.ts`).
- The AI uses one integer random generator (`shared/src/ai/random.ts`, a stream per car derived from the race seed), never `Math.random` (see [ADR 0007](../decisions/0007-ai-in-shared.md)). This is how AI could fill empty casual slots on a server.
- Floating-point maths is still plain JavaScript through `shared/src/math/` (open question #22), so cross-engine replays are not yet guaranteed bit-identical.
- Cost: one 12-car race step takes about 40 µs in Node and about 0.1 ms in the browser. That leaves room for many races per server core.

## Regions – Draft

- Start with **one or two regions** (e.g. EU + NA) depending on player numbers.
- Players pick a region or it's chosen by ping test.
- Ranked queues per region; cross-region play allowed in private lobbies.

## Disconnects

- Short reconnection window; car is ghosted (no collisions) while disconnected.
- Ranked: not back in time → counts as last (see [ranked.md](ranked.md)).

## Open questions

- Netcode model per mode (A/B) → ADR before M4.
- Max grid size online (performance and bandwidth).
- Host provider for game servers (same as backend, or dedicated game-server hosting?).
- Collisions online: full, reduced, or ghosted on first lap?
