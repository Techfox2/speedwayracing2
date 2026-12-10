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
| 28 | Contact strength | Current bump and push (no damage) / softer / stronger push. *Since prompt 09* an off-centre hit also gives a yaw kick (`STOCK_CONTACT_SPIN` 1): a rear-quarter hit spins the hit car from about 20 m/s closing speed (S6 in [cars.md](../docs/game-design/cars.md)); 2 gave lap-1 pile-ups in the AI bench. Keep / softer / stronger, after a playtest. Also: penalties for deliberate wrecking online? | Playtests, then ranked rules | M2 (feel), M5 (penalties) |
| 29 | Night racing on the oval | The style guide imagines night races under lights; the design language has no night variant yet (sky bands, floodlight pools, night shadow level). The light towers are already there (no light yet). Night as a separate track variant / a time-of-day option / not at launch | Owner, then perf tests | M2+ |
| 30 | Apron in physics | The new visuals draw a grey paved apron (4 m) inside the track, but the physics still treats everything off the racing surface as grass (slow). Since prompt 05 the apron's *shape* is shared (it curves from the flat infield up to the banking, and the banking grip bonus fades across it), but it still drives like grass. Make the apron its own surface (paved, flat, a bit less grip) / keep it as grass in physics / narrow it. Marked `TODO(open-question #30)` in `client/src/render/track-mesh.ts` | Owner + playtests (physics change, golden hashes) | M2 |
| 31 | Collision with infield objects | The pit wall, pit stalls, gantry legs and infield buildings are visual only: a car that leaves the track inwards drives through them. Add collision / keep them far enough from the racing line / soft barrier. Marked `TODO(open-question #31)` in `client/src/render/track-mesh.ts` and `venue.ts` | Owner (physics change) | M2 |
| 32 | High preset on real hardware | High draws up to ~1.5M triangles (the cel-shading outline hull doubles outlined meshes since prompt 07, mostly the crowd) and ~150 draw calls; not yet measured on a mid-range laptop (the test machine has no GPU; in software rendering High is ~27 % slower than before prompt 07, Low ~5 %). Keep / lower the crowd and tree counts / add a Medium preset. Marked `TODO(open-question #32)` in `client/src/render/quality.ts` | Perf tests on target laptops | M2 |
| 33 | Model compression and Git LFS | Models are 1.2 MB today (the venue props grew to 1.06 MB in prompt 08: new props, and a gantry and footbridge per track width). Add Draco/meshopt compression and/or Git LFS when they grow / not needed yet | Owner, when models exceed a few MB | M2+ |
| 34 | Keyboard hold at top speed (prompt 05, K3) | With direct steering a full 0.5 s keyboard hold at top speed moves the car one lane by the time the steering is centred, but it is still sliding sideways and brushes the wall from the middle of the track even with an immediate counter-steer (grip ≈ 2.6 g). Keep (a 0.5 s full-lock input at 270 km/h is big) / soften keyboard steering above ~72 m/s only / a light "straighten up" assist for keys (see #46). See [cars.md](../docs/game-design/cars.md) (K3 caveat). *Prompt 09:* with the two-axle tyres a keyboard driver can now also spin the car; S4/S7 show the ramp is enough to catch slides | Owner, playtest 02 | M2 |
| 36 | Cars bumping after the flag (prompt 06) | *Since prompt 09* the cool-down brakes within the friction circle so finished cars don't spin; after-flag touches are 2–21 per race on the four tracks (20-seed bench). A car that has taken the flag coasts to a stop with light brakes; on the shorter front straight (140 m before the spiral) the finishers now stop together at the start of turn 1 and nudge each other at walking pace (Medium field: ~14 touches a race; the AI bench no longer counts them as racing contact). Keep / steer finished cars to the apron or one lane / let them roll on slowly for a cool-down lap / no contact after the flag | Owner, playtest 02 | M2 |
| 37 | Keyboard lock in hand at top speed (prompt 06, K2) | Since the banking holds 75 m/s, full keyboard lock asks for only 1.15× the inside lane's turn rate at top speed (1.20× centre, 1.25× outside; it was ~1.35× at the old, slower turn speeds), so a key-only driver has less room to tighten the line. Keep / raise `steeringFalloffSpeed` a little (more lock at speed; changes K3, see #34) | Owner, playtest 02 | M2 |
| 38 | SRL name check | The made-up league "Simulated Racing League (SRL)" and its series "SRL Stock" / "SRL Open" (prompt 07) are on cars, signs and menus. Check that no real league, series or brand uses the names in a way that clashes; keep / rename (the names come from `LEAGUE` and `SERIES` in `shared/src/league.ts`, so a rename is one change). Not the game's name (#1) | Owner (search and, before release, a trademark check) | Before M2 public release |
| 45 | Brinecliff inside lane in a draft (prompt 09, T2) | Prompt 08's T2 asked that the inside lane at draft speed (80 m/s) runs wide unless the driver lifts. Since the two-axle tyre model (prompt 09) it holds (0.1 m wide): without the 3° slip cap the tyres use a slightly larger slip angle. Keep (Brinecliff flat out everywhere; the test now checks all lanes hold) / tighten Brinecliff's turns a little (a track change, new golden hashes) / less banking there. Marked `TODO(open-question #45)` in `shared/src/testing/tracks-handling.test.ts` | Owner, playtest | M2 |
| 46 | Keyboard stability assist and assists in ranked (prompt 09) | With the two-axle tyres the car can spin. Tests show the key ramp and stick curve catch slides up to ~25° (S4) and a keyboard driver laps cleanly (S7), so no assist was built. Options: none (current) / an optional assist that damps the yaw rate of a sliding car for keyboard players / the same for all devices. If built: allowed in ranked or not, and shown on the leaderboard? (see [controls.md](../docs/game-design/controls.md)) | Owner, playtest 02 | M2 (feel), M5 (ranked) |
| 47 | Fewer overtakes after prompt 09 | To keep contact spins rare the AI now slows for a slower car in the lane it is moving into and keeps its pedals within the rear's grip. Overtakes per race fell (20 seeds: Proving Oval Medium 37 → 27, Dustvale Medium 40 → 17, Easy 74 → 22). A2's tests pass, but Dustvale's 20-seed Medium average is under A2's 20. Keep (cleaner, more orderly racing) / make passing bolder again (more side-by-side, more contact spins) / lower A2 for short ovals. See [ai-opponents.md](../docs/game-design/ai-opponents.md) | Owner, playtest | M2 |
| 48 | Overtake target for SRL Open (prompt 10, O8) | The open-wheel car's smaller draft (O5) and hard braking make passing rarer in close races: on Brinecliff two test seeds had 7 and 9 overtakes, under A2's 10 per race. A2 is restated per class: at least 5 per race for SRL Open (10 for SRL Stock), 20 on average for both (10-seed bench averages: 25–49 per race). Keep (open-wheel racing is more processional) / raise the open draft a little (weakens O5) / bolder AI passing for SRL Open. Marked `TODO(open-question #48)` in `shared/src/testing/fixtures/track-ai-targets.ts` | Owner, playtest | M2 |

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
| 42 | Wall brushing on short ovals | **The wall is never faster (prompt 09):** the wall's brush loss went from 0.1 to 0.2 of the along-wall speed (`STOCK_WALL_HIT_LOSS`), together with the two-axle tyre model. Flat into the wall on Dustvale is now 15.32 s against a 14.52 s clean lap, riding it 16.6 s; target H9 checks every track | 2026-12-09 | [cars.md](../docs/game-design/cars.md) (H9) |
| 43 | Short-oval lap time | **Accept ~14.5 s (prompt 09):** real half-mile ovals have laps of about that length, so the 18–24 s target was wrong, not the car. Dustvale's best clean lap is 14.52 s; the test holds 13–17 s | 2026-12-09 | [tracks.md](../docs/game-design/tracks.md) (T1) |
| 44 | Pack draft | **A small pack bonus (prompt 09):** `draftPackStrength` 0.06 removes extra drag for a car in a close line of n cars, × (1 − 2/n). Each extra car helps a little less: Proving Oval 22.617 / 22.392 / 22.308 s for lines of 2 / 3 / 4; Larkmoor 52.25 → 51.73 s from 2 to 3 | 2026-12-09 | [cars.md](../docs/game-design/cars.md) (D3) |
