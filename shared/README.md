# shared/ – `@game/shared`

**Types and pure game rules** used by both client and server, so both compute the same answer and the server can check results.

## What exists (M1)

- `GAME_NAME` – the game's name (final since prompt 18). The **only** place the name is written in code; the client, the page title and the logo tool read it.
- `STEPS_PER_SECOND` (60) and `FIXED_DT` – the fixed physics timestep.
- **Car:** `CarInput`, `CarState`, `CarParams` types; the placeholder `STOCK_CAR` class with every stat as a named constant; `createCarState`; `stepCar(state, input, params, track)`, the pure arcade physics step ([ADR 0003](../docs/decisions/0003-custom-physics-in-shared.md)).
- **Track:** `TrackDef` (start pose, straight/arc segments, width, banking), `buildTrack`, `poseAt`, `projectToTrack` (distance along the track and lateral offset), `distanceAlongTrack`, `isOnTrack`, `bankingAt`, `surfaceHeight`, `startLineCrossing`, and the placeholder `PROVING_OVAL`.
- **Track** also: `curvatureAt`, and checkpoint gates per track (`TrackDef.checkpoints`).
- **Race:** `RaceConfig` (track, laps 3/5/10, car class, opponents 5/7/11, AI difficulty, seed, player grid slot) with `DEFAULT_RACE_CONFIG`, `SOLO_RACE_CONFIG` and `resolveRaceConfig`; lap validation (`updateLapProgress`, `gateCrossing`, wrong way); the race state machine (`createRace`, `stepRace`: countdown → racing → finished, with the chequered-flag rule and DNFs); `racePositions` for N cars; `raceResults`; `simulateRace(config, humanInputs)`. Rules: [tracks.md](../docs/game-design/tracks.md), [game-modes.md](../docs/game-design/game-modes.md).
- **Several cars:** drafting (`computeDrafts`, `draftAmount`; `stepCar` takes a drag factor) and car contact (`resolveContacts`), both per car class ([cars.md](../docs/game-design/cars.md)).
- **AI opponents** (`src/ai/`): Easy and Medium drivers (`aiStep`, `AI_SKILLS`) and the one random-number generator (`Random`, `deriveSeed`). Pure and seeded ([ADR 0007](../docs/decisions/0007-ai-in-shared.md), [ai-opponents.md](../docs/game-design/ai-opponents.md)).
- **Simulation:** `simulate(initial, inputs, params, track)` for replays and tests; `hashCarState` / `hashCarStates` for exact comparisons.
- **Benchmarks** (`src/testing/`, not exported): a test driver and the benchmarks behind the handling tests B1–B5 and H2–H8, the draft tests D1–D3 ([cars.md](../docs/game-design/cars.md)) and the AI tests A1–A5 ([ai-opponents.md](../docs/game-design/ai-opponents.md)). Print them with `pnpm bench:handling` (handling and draft tables) and `pnpm bench:ai` from the repo root; `pnpm trace:turn [speed] [dragFactor]` prints a turn-1 trace on each lane (speed, needed vs available grip, slip angle, distance from the lane).

## Rules

- **Pure code only:** no DOM, no Three.js, no Node APIs, no I/O, no clock reads, no global randomness (pass seeds in). It must run in the browser and in Node.
- **No direct `Math.*` in `src/`** (except `src/math/` and tests). Use `src/math/`, the single place to change the floating-point strategy. Biome fails the lint otherwise.
- **No magic numbers** in game rules: named constants (e.g. `src/car/stock.ts`).
- Rule changes must update the matching doc in the same change. Physics changes must update the golden hash on purpose (see `src/sim/simulate.test.ts`); AI, contact or drafting changes update the multi-car golden hash (`src/race/multi-car.test.ts`).
- Relative imports use `.js` extensions (Node ESM).

## Commands

Run from the repo root:

```bash
pnpm --filter @game/shared test
```

```bash
pnpm --filter @game/shared typecheck
```

```bash
pnpm --filter @game/shared build
```

`build` compiles to `dist/` (git-ignored) for Node consumers. The client uses the TypeScript source directly via the `source` export condition.

## Layout

```
shared/
├── package.json          # @game/shared; exports: source → src, default → dist
├── tsconfig.json         # typecheck (NodeNext modules)
├── tsconfig.build.json   # emits dist/ (no tests, no fixtures)
├── scripts/              # bench-handling.mjs, bench-ai.mjs (print the benchmarks)
└── src/
    ├── index.ts          # public API
    ├── game-info.ts      # GAME_NAME
    ├── math/             # the only Math.* access (+ tests)
    ├── ai/               # AI driver, difficulty table, random generator (+ tests)
    ├── car/              # types, stock class, createCarState, stepCar, draft, contact (+ tests)
    ├── track/            # TrackDef types, geometry helpers, Proving Oval (+ tests)
    ├── race/             # race config, lap validation, race state machine, simulateRace (+ tests)
    ├── sim/              # timestep, simulate, hashCarState, fixtures/ (+ tests)
    └── testing/          # handling, draft and AI benchmarks and the test driver (not public) + their tests
```

## Planned next

Hard and Pro AI, XP curve and rank tiers ([leveling.md](../docs/systems/leveling.md), [ranked.md](../docs/systems/ranked.md)).
