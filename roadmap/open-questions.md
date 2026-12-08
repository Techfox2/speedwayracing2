# Open questions

Undecided questions that block or shape work. Each has options and who/what decides. When answered, move it to **Answered** with the date and the decision (and ADR link if technical).

## Before coding starts (M0 → M1)

| # | Question | Options | Decides | Needed by |
|---|---|---|---|---|
| 1 | **Pick a final name** | Brainstorm list; check trademarks and domain/store availability | Owner | Before M2 public release (working title until then) |
| 22 | Floating-point approach for replayable physics (M1 uses plain maths behind `shared/src/math/`) | Avoid/replace engine-dependent maths / tolerance check / fixed-point | Owner, via [ADR 0003](../docs/decisions/0003-custom-physics-in-shared.md) | Before replays and ranked rely on it |
| 6 | Default race length | Laps per track type; target minutes. *Prototype (prompt 02):* the player picks 3, 5 or 10 laps; the default (3) is one placeholder constant, `DEFAULT_LAP_COUNT` in `shared/src/race/config.ts`, marked `TODO(open-question #6)`. A lap is ~25 s, so 3/5/10 laps ≈ 1.3/2.1/4.2 min. | Playtests | M1 |
| 26 | Starting position in quick races | Always the back (prototype default, `DEFAULT_PLAYER_GRID_SLOT`) / random / by difficulty / qualifying | Playtests | M2 |
| 27 | End of a race when the player finishes early | Wait for every car (current: the others keep racing behind the results, max 60 s after the winner, `FINISH_GRACE_SECONDS`) / end at once and project the order | Playtests | M2 |
| 28 | Contact strength | Current bump and push (no damage) / softer / stronger push. Also: penalties for deliberate wrecking online? | Playtests, then ranked rules | M2 (feel), M5 (penalties) |
| 29 | Night racing on the oval | The style guide imagines night races under lights. The light towers are already there (no light yet). Night as a separate track variant / a time-of-day option / not at launch | Owner, then perf tests | M2+ |
| 30 | Apron in physics | The new visuals draw a grey paved apron (4 m) inside the track, but the physics still treats everything off the racing surface as grass (slow). Since prompt 05 the apron's *shape* is shared (it curves from the flat infield up to the banking, and the banking grip bonus fades across it), but it still drives like grass. Make the apron its own surface (paved, flat, a bit less grip) / keep it as grass in physics / narrow it. Marked `TODO(open-question #30)` in `client/src/render/track-mesh.ts` | Owner + playtests (physics change, golden hashes) | M2 |
| 31 | Collision with infield objects | The pit wall, pit stalls, gantry legs and infield buildings are visual only: a car that leaves the track inwards drives through them. Add collision / keep them far enough from the racing line / soft barrier. Marked `TODO(open-question #31)` in `client/src/render/track-mesh.ts` and `venue.ts` | Owner (physics change) | M2 |
| 32 | High preset on real hardware | High draws up to ~700k triangles and ~190 draw calls; not yet measured on a mid-range laptop (the test machine has no GPU). Keep / lower the crowd and tree counts / add a Medium preset. Marked `TODO(open-question #32)` in `client/src/render/quality.ts` | Perf tests on target laptops | M2 |
| 33 | Model compression and Git LFS | Models are 0.5 MB (82 kB gzipped) today. Add Draco/meshopt compression and/or Git LFS when they grow / not needed yet | Owner, when models exceed a few MB | M2+ |
| 34 | Keyboard hold at top speed (prompt 05, K3) | With direct steering a full 0.5 s keyboard hold at top speed moves the car one lane by the time the steering is centred, but it is still sliding sideways and brushes the wall from the middle of the track even with an immediate counter-steer (grip ≈ 2.6 g). Keep (a 0.5 s full-lock input at 270 km/h is big) / soften keyboard steering above ~72 m/s only / a light "straighten up" assist for keys. See [cars.md](../docs/game-design/cars.md) (K3 caveat) | Owner, playtest 02 | M2 |
| 35 | Turn entry curvature | Turns start at full curvature (straight → 150 m radius at once); only the banking is eased (prompt 05). Transition curves (curvature rising over ~50–100 m) would make turn-in smoother but need a new segment kind and track-projection maths, and change the racing line. Add / not needed | Owner, playtests | M2 |

## Before web release (M2)

| # | Question | Options | Decides | Needed by |
|---|---|---|---|---|
| 7 | Business model | Free web + paid PC / free everywhere + cosmetics / ads on web | Owner | M2 (shapes economy) |
| 8 | Mobile browser | Launch target / later / never | Owner + perf tests | M2 |
| 9 | Web hosting | Static host + CDN options | Owner | M2 |

## Before leveling, online and ranked (M3–M5)

| # | Question | Options | Decides | Needed by |
|---|---|---|---|---|
| 10 | Purchasable XP boosts | Yes / no | Owner (pillar 3 check) | M3 |
| 11 | Level cap and prestige | 50 + prestige / higher cap / endless | Owner | M3 |
| 12 | Backend | Node + Postgres / Supabase / both | Owner, via ADR | M4 |
| 13 | Netcode model | Server simulation / client + validation, per mode | Owner, via ADR | M4 |
| 14 | Grid size online | 8 / 12 / 16 | Tests (performance, bandwidth) | M4 |
| 15 | Guest online play | Allowed / offline only | Owner | M4 |
| 16 | Rating algorithm | Weng-Lin (OpenSkill-style) / Glicko-2 | Owner, via ADR | M5 |
| 17 | Ranked structure | Queue per car class / one class per season | Owner | M5 |
| 18 | Regions at launch | One global / EU + NA / more | Player numbers | M5 |

## Before PC release (M6)

| # | Question | Options | Decides | Needed by |
|---|---|---|---|---|
| 19 | PC wrapper | Tauri / Electron | Owner, via ADR (after OS tests) | M6 |
| 20 | Stores | Steam / itch.io / both | Owner | M6 |

## Answered

| # | Question | Decision | Date | Record |
|---|---|---|---|---|
| 2 | Renderer | **Three.js** – lighter, most tutorials and examples, enough for an arcade oval racer; Babylon.js only pays off for its built-in physics and editor tools | 2026-12-08 | [ADR 0002](../docs/decisions/0002-renderer-threejs.md) |
| 3 | Physics approach | **Own simple car physics in `shared/`** – arcade handling needs no physics engine; predictable rules let the server re-run ranked races | 2026-12-08 | [ADR 0003](../docs/decisions/0003-custom-physics-in-shared.md) |
| 4 | Art direction | **Stylised low-poly** – cheaper to make, runs well in browsers, clean on PC, easier to keep original | 2026-12-08 | [style-guide.md](../docs/art-and-audio/style-guide.md) |
| 5 | Monorepo tooling | **pnpm workspaces, no Turborepo for now** – add Turborepo later if builds get slow | 2026-12-08 | [ADR 0004](../docs/decisions/0004-monorepo-pnpm-workspaces.md) |
| 21 | Language for all packages | **TypeScript** (strict) | 2026-12-08 | [ADR 0001](../docs/decisions/0001-tech-stack.md), prompt 01 |
| 23 | Package name scope | **`@game/`** (neutral, never the working title) | 2026-12-08 | [ADR 0004](../docs/decisions/0004-monorepo-pnpm-workspaces.md) |
| 24 | Node version to pin | **Node 26.14.0** (Active LTS) in `.nvmrc` and `engines`; pnpm 12.26.0 via `packageManager` | 2026-12-08 | [ADR 0004](../docs/decisions/0004-monorepo-pnpm-workspaces.md) |
| 25 | Formatter and linter (plus build tool and test runner) | **Biome**; Vite for builds, Vitest for tests | 2026-12-08 | [ADR 0005](../docs/decisions/0005-build-test-lint-tooling.md) |
