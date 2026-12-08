# shared/ – `@game/shared`

**Types and pure game rules** used by both client and server, so both compute the same answer and the server can check results.

## What exists (M1)

- `GAME_NAME` – the working title. The **only** place the name appears in code.
- `STEPS_PER_SECOND` (60) and `FIXED_DT` – the fixed physics timestep.
- **Car:** `CarInput`, `CarState`, `CarParams` types; the placeholder `STOCK_CAR` class with every stat as a named constant; `createCarState`; `stepCar(state, input, params, track)`, the pure arcade physics step ([ADR 0003](../docs/decisions/0003-custom-physics-in-shared.md)).
- **Track:** `TrackDef` (start pose, straight/arc segments, width, banking), `buildTrack`, `poseAt`, `projectToTrack` (distance along the track and lateral offset), `distanceAlongTrack`, `isOnTrack`, `bankingAt`, `surfaceHeight`, `startLineCrossing`, and the placeholder `PROVING_OVAL`.
- **Simulation:** `simulate(initial, inputs, params, track)` for replays and tests; `hashCarState` for exact comparisons.

## Rules

- **Pure code only:** no DOM, no Three.js, no Node APIs, no I/O, no clock reads, no global randomness (pass seeds in). It must run in the browser and in Node.
- **No direct `Math.*` in `src/`** (except `src/math/` and tests). Use `src/math/`, the single place to change the floating-point strategy. Biome fails the lint otherwise.
- **No magic numbers** in game rules: named constants (e.g. `src/car/stock.ts`).
- Rule changes must update the matching doc in the same change. Physics changes must update the golden hash on purpose (see `src/sim/simulate.test.ts`).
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
└── src/
    ├── index.ts          # public API
    ├── game-info.ts      # GAME_NAME
    ├── math/             # the only Math.* access (+ tests)
    ├── car/              # types, stock class, createCarState, stepCar (+ tests)
    ├── track/            # TrackDef types, geometry helpers, Proving Oval (+ tests)
    └── sim/              # timestep, simulate, hashCarState, fixtures/ (+ tests)
```

## Planned next

Lap and checkpoint validation, multiple cars with contact and drafting, XP curve and rank tiers ([leveling.md](../docs/systems/leveling.md), [ranked.md](../docs/systems/ranked.md)).
