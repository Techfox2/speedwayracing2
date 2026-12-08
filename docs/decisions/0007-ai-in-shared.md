# 0007 – AI opponents as pure seeded code in `shared/`

- **Status:** Accepted
- **Date:** 2026-12-08
- **Deciders:** Project owner (decided in prompt 03)
- **Related:** [ADR 0003](0003-custom-physics-in-shared.md), [ai-opponents.md](../game-design/ai-opponents.md), [multiplayer.md](../systems/multiplayer.md), [anti-cheat.md](../systems/anti-cheat.md)

## Context

M1 needs AI opponents for quick races. The READMEs placed "offline AI" in the client. Two things argue against that. First, a server must be able to re-run a race to check a result, and AI cars take part in the race: they draft, bump the player and decide positions. Second, AI could later fill empty slots in casual online races, which the server runs. AI that lives in the client and reads the clock or `Math.random` can't be re-run.

## Options considered

### Option A – AI in the client
- Pros: close to rendering and input; free to use browser APIs.
- Cons: a race with AI can't be re-run on the server; AI would need its own copy of the race rules; non-determinism (frame times, `Math.random`) creeps in.

### Option B – AI as pure, seeded code in `shared/`
- Pros: runs inside the deterministic race step, so `simulateRace(config, humanInputs)` reproduces a whole race; the same code can drive AI on a server; testable in Node with benchmarks over many seeds.
- Cons: the AI must follow the shared code rules (no clock, no I/O, all maths through `shared/src/math/`); its memory is part of the race state.

## Decision

Option B. The AI is pure code in `shared/src/ai/`. Its next input depends only on the race as it sees it (the cars of the previous step), its own memory, its skill and the track. It drives with the same `CarParams` and physics as the player and outputs analogue input directly. All randomness comes from **one deterministic integer random generator** (`shared/src/ai/random.ts`, mulberry32, integer maths through the math module) with a stream per car derived from the race seed. The race config carries the seed. The client may read the clock or `Math.random` for one value only: the seed of a new race.

## Consequences

- `RaceConfig` gains `seed`, `opponents`, `aiDifficulty` and `playerGridSlot`. AI memory lives in `RaceState`, so `simulateRace` takes human inputs only.
- Changing the AI changes races: a multi-car golden hash test (`shared/src/race/multi-car.test.ts`) catches it, and its comment explains how to update it on purpose. The solo golden hash is unaffected.
- No rubber-banding: difficulty comes only from skill (line accuracy, reaction, how close to the grip limit, draft use, mistakes). Whether Easy gets a mild catch-up stays an open question.
- AI tuning is measured with `pnpm bench:ai` (many seeds) and pinned by tests A1–A5 ([ai-opponents.md](../game-design/ai-opponents.md)).
- The client README no longer lists offline AI; the shared README does.

## Open questions

- Whether online casual races fill empty slots with this AI (it can) is a product decision for M4.
