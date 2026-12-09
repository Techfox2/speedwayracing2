# Open questions

Undecided questions that block or shape work. Each has options and who/what decides. When answered, move it to **Answered** with the date and the decision (and ADR link if technical).

## Before coding starts (M0 → M1)

| # | Question | Options | Decides | Needed by |
|---|---|---|---|---|
| 1 | **Pick a final name** | Brainstorm list; check trademarks and domain/store availability | Owner | Before M2 public release (working title until then) |
| 22 | Floating-point approach for replayable physics (M1 uses plain maths behind `shared/src/math/`) | Avoid/replace engine-dependent maths / tolerance check / fixed-point | Owner, via [ADR 0003](../docs/decisions/0003-custom-physics-in-shared.md) | Before replays and ranked rely on it |
| 6 | Default race length | Laps per track type; target minutes. *Prototype (prompt 02):* the player picks 3, 5 or 10 laps; the default (3) is a placeholder, marked `TODO(open-question #6)`. *Since prompt 08* every track has its own lap choices in its data (`TrackData.laps`), aimed at about 1.5 / 3 / 5 minutes, the shortest being the default: Proving Oval 3 / 5 / 10 (≈ 1.2 / 1.9 / 3.9 min), Dustvale Bowl 6 / 12 / 20 (≈ 1.5 / 2.9 / 4.8 min), Brinecliff Speedway 3 / 6 / 10 (≈ 1.6 / 3.2 / 5.3 min), Larkmoor Superspeedway 2 / 3 / 6 (≈ 1.8 / 2.7 / 5.4 min). Still open: is 1.5 minutes the right default, and should ranked fix one length per track? | Playtests | M1 |
| 26 | Starting position in quick races | Always the back (prototype default, `DEFAULT_PLAYER_GRID_SLOT`) / random / by difficulty / qualifying | Playtests | M2 |
| 27 | End of a race when the player finishes early | Wait for every car (current: the others keep racing behind the results, max 60 s after the winner, `FINISH_GRACE_SECONDS`) / end at once and project the order | Playtests | M2 |
| 28 | Contact strength | Current bump and push (no damage) / softer / stronger push. Also: penalties for deliberate wrecking online? | Playtests, then ranked rules | M2 (feel), M5 (penalties) |
| 29 | Night racing on the oval | The style guide imagines night races under lights; the design language has no night variant yet (sky bands, floodlight pools, night shadow level). The light towers are already there (no light yet). Night as a separate track variant / a time-of-day option / not at launch | Owner, then perf tests | M2+ |
| 30 | Apron in physics | The new visuals draw a grey paved apron (4 m) inside the track, but the physics still treats everything off the racing surface as grass (slow). Since prompt 05 the apron's *shape* is shared (it curves from the flat infield up to the banking, and the banking grip bonus fades across it), but it still drives like grass. Make the apron its own surface (paved, flat, a bit less grip) / keep it as grass in physics / narrow it. Marked `TODO(open-question #30)` in `client/src/render/track-mesh.ts` | Owner + playtests (physics change, golden hashes) | M2 |
| 31 | Collision with infield objects | The pit wall, pit stalls, gantry legs and infield buildings are visual only: a car that leaves the track inwards drives through them. Add collision / keep them far enough from the racing line / soft barrier. Marked `TODO(open-question #31)` in `client/src/render/track-mesh.ts` and `venue.ts` | Owner (physics change) | M2 |
| 32 | High preset on real hardware | High draws up to ~1.5M triangles (the cel-shading outline hull doubles outlined meshes since prompt 07, mostly the crowd) and ~150 draw calls; not yet measured on a mid-range laptop (the test machine has no GPU; in software rendering High is ~27 % slower than before prompt 07, Low ~5 %). Keep / lower the crowd and tree counts / add a Medium preset. Marked `TODO(open-question #32)` in `client/src/render/quality.ts` | Perf tests on target laptops | M2 |
| 33 | Model compression and Git LFS | Models are 1.2 MB today (the venue props grew to 1.06 MB in prompt 08: new props, and a gantry and footbridge per track width). Add Draco/meshopt compression and/or Git LFS when they grow / not needed yet | Owner, when models exceed a few MB | M2+ |
| 34 | Keyboard hold at top speed (prompt 05, K3) | With direct steering a full 0.5 s keyboard hold at top speed moves the car one lane by the time the steering is centred, but it is still sliding sideways and brushes the wall from the middle of the track even with an immediate counter-steer (grip ≈ 2.6 g). Keep (a 0.5 s full-lock input at 270 km/h is big) / soften keyboard steering above ~72 m/s only / a light "straighten up" assist for keys. See [cars.md](../docs/game-design/cars.md) (K3 caveat) | Owner, playtest 02 | M2 |
| 36 | Cars bumping after the flag (prompt 06) | A car that has taken the flag coasts to a stop with light brakes; on the shorter front straight (140 m before the spiral) the finishers now stop together at the start of turn 1 and nudge each other at walking pace (Medium field: ~14 touches a race; the AI bench no longer counts them as racing contact). Keep / steer finished cars to the apron or one lane / let them roll on slowly for a cool-down lap / no contact after the flag | Owner, playtest 02 | M2 |
| 37 | Keyboard lock in hand at top speed (prompt 06, K2) | Since the banking holds 75 m/s, full keyboard lock asks for only 1.15× the inside lane's turn rate at top speed (1.20× centre, 1.25× outside; it was ~1.35× at the old, slower turn speeds), so a key-only driver has less room to tighten the line. Keep / raise `steeringFalloffSpeed` a little (more lock at speed; changes K3, see #34) | Owner, playtest 02 | M2 |
| 38 | SRL name check | The made-up league "Simulated Racing League (SRL)" and its series "SRL Stock" / "SRL Open" (prompt 07) are on cars, signs and menus. Check that no real league, series or brand uses the names in a way that clashes; keep / rename (the names come from `LEAGUE` and `SERIES` in `shared/src/league.ts`, so a rename is one change). Not the game's name (#1) | Owner (search and, before release, a trademark check) | Before M2 public release |
| 42 | Wall brushing on short ovals (prompt 08, T1) | On Dustvale Bowl, flat out in the outside lane leans on the wall through the turns and laps about 2.6% faster than the best clean lap (14.14 s against 14.52 s). Leaning on the wall costs only about 0.15 × the cornering load (`STOCK_WALL_FRICTION` in `shared/src/car/stock.ts`), which at 62 m radius costs less than lifting and braking. Keep (a test caps the gain at 4%) / raise wall friction (0.3 makes the wall line slower than the clean lap, but changes every golden hash, the Proving Oval's included) / a speed penalty for scraping the wall / a damage rule. Marked `TODO(open-question #42)` in `shared/src/testing/tracks-handling.test.ts` | Owner (physics change), playtest | M2 |
| 43 | Short-oval lap time (prompt 08, T1) | The prompt asked for 18–24 s laps on the 0.5-mile oval with a 55–70% apex. With the stock car, half a mile at that apex is about 14.5 s; 18–24 s would need an average of ~35–45 m/s, i.e. an apex under half of top speed or a much longer track. Accept ~14.5 s (current; the test holds 13–17 s) / a longer short oval (~0.75 mi) / a slower car class for short tracks / tighter turns (below about 45 m the car can no longer make the turn in the lane). Marked `TODO(open-question #43)` | Owner, playtest | M2 |
| 44 | Pack draft (prompt 08, T3) | A line of 3 cars laps as fast as a line of 2 (≈ 2.6% faster than a car alone on every track): the draft reduces drag by the tow of the car ahead plus a share for the car behind, so a third car adds nothing to the leader. T3 holds (the line gain on Larkmoor is 1.4 s, more than D3's 0.6 s), but packs don't get faster as they grow. Keep / add a small bonus per extra car in the line (a physics change; new golden hashes) | Owner (physics change), playtest | M2 |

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
| 4 | Art direction | **Stylised low-poly** – cheaper to make, runs well in browsers, clean on PC, easier to keep original. Refined on 2026-12-09 into a cel-shaded toon look (#41) | 2026-12-08 | [style-guide.md](../docs/art-and-audio/style-guide.md), [design-language.md](../docs/art-and-audio/design-language.md) |
| 5 | Monorepo tooling | **pnpm workspaces, no Turborepo for now** – add Turborepo later if builds get slow | 2026-12-08 | [ADR 0004](../docs/decisions/0004-monorepo-pnpm-workspaces.md) |
| 21 | Language for all packages | **TypeScript** (strict) | 2026-12-08 | [ADR 0001](../docs/decisions/0001-tech-stack.md), prompt 01 |
| 23 | Package name scope | **`@game/`** (neutral, never the working title) | 2026-12-08 | [ADR 0004](../docs/decisions/0004-monorepo-pnpm-workspaces.md) |
| 24 | Node version to pin | **Node 26.14.0** (Active LTS) in `.nvmrc` and `engines`; pnpm 12.26.0 via `packageManager` | 2026-12-08 | [ADR 0004](../docs/decisions/0004-monorepo-pnpm-workspaces.md) |
| 25 | Formatter and linter (plus build tool and test runner) | **Biome**; Vite for builds, Vitest for tests | 2026-12-08 | [ADR 0005](../docs/decisions/0005-build-test-lint-tooling.md) |
| 35 | Turn entry curvature | **Spiral (clothoid) entries and exits** – a new `spiral` segment kind with curvature rising linearly and the banking eased over it; the proving oval's turns use 120 m spirals with the same lap length (prompt 06) | 2026-12-09 | [tracks.md](../docs/game-design/tracks.md), [ADR 0003](../docs/decisions/0003-custom-physics-in-shared.md) |
| 39 | Accent colour and palette | **The owner's nine colours**: ink, deep red, yellow (main accent and the player), teal, cyan, periwinkle, pink, purple, warm grey; everything else is a tint, shade or blend of them | 2026-12-09 | [design-language.md](../docs/art-and-audio/design-language.md#tokens) |
| 40 | Fonts | **Saira Condensed Black** (display) and **Atkinson Hyperlegible** (text), both SIL OFL 1.1, committed and loaded locally (pairing 2 on the style board) | 2026-12-09 | [design-language.md](../docs/art-and-audio/design-language.md#typography-and-ui), [CREDITS](../assets/CREDITS.md) |
| 41 | Toon treatment | **Cel-shaded, variant B**: three hard tone bands and a 2 px ink outline baked into the mesh, the same per category (refines #4) | 2026-12-09 | [ADR 0009](../docs/decisions/0009-cel-shaded-rendering-and-outlines.md) |
