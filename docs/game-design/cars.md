# Cars

> **Status: Draft.** All car designs are original. No real manufacturer names, logos or recognisable body shapes from other games.

## Car classes – Draft

| Class | Feel | Top speed | Grip | Unlock |
|---|---|---|---|---|
| Rookie | Forgiving, slower | Low | High | Start |
| Stock | All-rounder, the "main" class | Medium | Medium | Early levels |
| Super | Fast, heavier draft effect | High | Medium | Mid levels |
| Open-wheel (later) | Very fast, twitchy, light | Very high | High aero, low mechanical | Later content update |

Ranked queues are **per class** (or one fixed class per season) so cars in a race are comparable.

## Series (SRL)

The races belong to a made-up league, the **Simulated Racing League (SRL)**, with two series. Each series is a car class with its own look ([design-language.md](../art-and-audio/design-language.md#the-two-series)). Names are placeholders; SRL is not the game's name.

| Series | Car class | Status |
|---|---|---|
| **SRL Stock** (SRL Stock Series) | The stock car (`stock` in `shared/`): heavy, wide, drafting and contact matter | In the game |
| **SRL Open** (SRL Open-Wheel Series) | Open-wheel car: about 5 m long, open cockpit, grip-focused ([proportions](../../assets/source/models/reference/open-wheel-proportions.md)) | Planned, not built |

The rookie and super classes above are still ideas; the series and track roster are in the [SRL backlog idea](../../ideas/backlog/2026-12-08-srl-series-and-track-roster.md).

## Stats

| Stat | What it affects |
|---|---|
| Top speed | Maximum straight-line speed |
| Acceleration | Time to top speed, recovery after contact |
| Grip | Cornering speed before sliding |
| Draft | How much the car gains from slipstream and how much it gives |
| Durability | How much contact slows it (if damage exists; M1 has no damage) |

**Implemented (M1):** the placeholder `stock` class lives in `shared/src/car/stock.ts` as named constants with comments (top speed 75 m/s ≈ 270 km/h, acceleration, braking, engine braking, grip, banking load factor, steering, slide, grass and wall behaviour). Physics model: [ADR 0003](../decisions/0003-custom-physics-in-shared.md).

## Handling targets (prompts 02 and 06)

The stock car is tuned against measurable targets. Each one is an automated test that uses the handling benchmark (`shared/src/testing/handling.test.ts`), except the keyboard steering targets K1–K4 below, which are client tests because keyboard smoothing lives in the client. `pnpm bench:handling` prints the benchmark table and `pnpm trace:turn` prints a turn-1 trace (speed, needed vs available grip, slip angle and distance from the lane every 10 m). The benchmark driver is a test tool, not game AI: it steers by geometric pure pursuit, which holds a lane exactly in a steady turn.

### Banked turns (prompt 06, replaces H1)

Playtest 01: "I'm sliding out even though there is banking." At top speed the turns needed 37.7–37.9 m/s² of sideways grip and the 18° banking gave 35.3, so flat out could never hold a lane: the car slid 4.7 m wide on the inside lane, its nose pointing up to 6.8° inside its path, and dropped from 266 to 201 km/h. H1 ("lifting beats flat out") had made that deficit a target. Prompt 06 turned it round: **the banking carries the car through the turn at top speed, and skill shows at draft speed.**

| # | Target | Test / current value |
|---|---|---|
| B1 | At top speed (75 m/s, no draft), flat out holds **every lane** with steering alone: at most **1 m** wide, slip angle under **0.5°**, no wall | All three lanes: 0.31 m at most (towards the inside, where the spiral entry starts), slip 0.00°, never below 270 km/h. Laps 22.73 / 23.23 / 23.72 s (inside / centre / outside). |
| B2 | No slide spike where the straight meets the turn: the worst slip and drift on the turn entry are no larger than mid-turn | Spiral entries (see [tracks.md](tracks.md)). At 75 m/s: entry and mid-turn both 0.00° and no drift wide on every lane. At 80 m/s: inside entry 0.20° vs 3.00° mid-turn; centre and outside 0.00° at entry. |
| B3 | Banking matters: with banking set to 0° (same track otherwise), holding the middle lane takes a lift to **75–85%** of top speed | Holds at **62.3 m/s (83%)**: a 27.57 s lap. Flat out on the unbanked copy runs 8 m wide into the wall (26.70 s with 6 wall steps a lap, and it drops to 173 km/h). |
| B4 | At draft speed (~80 m/s) flat out on the **inside** lane runs more than **2 m** wide or touches the wall; lifting a little, or the middle / outside lane, holds | From 80 m/s into turn 1: inside **2.47 m** wide (slip at the 3° cap); centre −0.02 m and outside −0.14 m (they hold). Lifting to 77 m/s in the turns holds the inside lane (0.34 m). Lap with a constant draft: 21.77 s inside flat (1.9 m wide, losing speed), 22.06 s inside lifting, 21.78 s centre flat. |
| B5 | Past the grip the car **understeers**: nose and path stay together and the car runs wide gradually | The nose may point at most **3°** (`maxSlipAngle`) inside the direction of travel; at the limit the car runs wide with the nose on the path. Flat out on the unbanked copy (far past the grip) the path never turns faster than the grip allows (within 1%) and the car drifts out over seconds, not in a snap. |

**Smoothness still costs speed.** Through turn 1 on the middle lane at top speed: sawing at the steering (±0.3 every 0.2 s) is slower than steering smoothly; turning in late (straight on until the end of the spiral) scrubs more than 2 m/s and hits the wall. Both are tests.

### Other handling targets (prompt 02)

| # | Target | Test / current value |
|---|---|---|
| H2 | Riding the outer wall is ≥10% slower than a clean lap on the same lane | Wall ride 30.83 s vs clean outside lap 23.72 s (+30%). |
| ~~H3~~ | ~~A 0.5 s keyboard tap at top speed moves the car 3–5 m sideways~~ | **Replaced by K1–K4** (prompt 05): the slow keyboard ramp that met it made steering feel indirect in playtest 01. |
| H4 | Slides are small, readable and recover | The car keeps a sideways speed (`lateralSpeed`); slip angle is capped at **3°** (8° before prompt 06); pushing past the grip (inside lane at draft speed) slides up to the cap; letting go of the steering ends a slide within 0.5 s. |
| H5 | After a wall hit the car turns parallel over several steps; hard hits cost more than brushes | Half the angle is removed per contact step (30° → under 1° after ~6 steps); a 30° hit costs more than 3× a 3° brush (speed lost in the first half second after the hit). |
| H6 | Banking helps only when turning into the corner | Extra grip only when the requested turn is towards the low side; turning away gives bit-identical results with and without banking. |
| H7 | Grass clearly costs time | Grass top speed **40 m/s (144 km/h)**: about half the track top speed, so cutting or running wide always loses a lot, but a car that drops two wheels can rejoin without a long crawl. Half the car on the grass along the straights costs ~8% per lap (24.57 s). |
| H8 | A clean lap takes 22–30 s | 22.73–23.72 s flat out (inside to outside lane), ≈ 265–275 km/h average. |

### Grip model (prompt 06)

All in `shared/src/car/physics.ts`; the AI and the tools use the same functions.

- **Banked grip** (`bankedGrip`): the banked-turn formula. With tyre grip G = μ·g (`lateralGrip`, 26 m/s², μ ≈ 2.65), the slope carries part of the turn and adds load on the tyres: a = (G·cos θ + g·sin θ) / (cos θ − μ·L·sin θ). With full load transfer (L = 1) arcade grip would make about 21° of banking bottomless, so only `bankingLoadFactor` L = **0.375** of the extra load counts. Stock car: **26 m/s²** flat, **28.7** at 4° (straights), **43.1** at 18° (turns). The 18° turns need 39.1 / 37.5 / 36.1 m/s² at top speed (inside / centre / outside lane), so every lane holds 75 m/s with a margin, and the inside lane is the first to run out at draft speed (~78.8 m/s holds it; 80 does not).
- **Available grip** (`availableGrip`): `lateralGrip` blended towards `bankedGrip` by how much the car turns into the corner (H6), times the grass factor. The banking used is the ground under the car (`surfaceBankAt`), so it eases in over the spiral entries.
- **Grip turns the path, not the speed:** each step the velocity turns towards the nose by at most `grip × dt / speed` and keeps its length. What grip cannot follow is a slide; the slide scrubs speed (`slideDrag` 0.5) without changing the slip angle.
- **Understeer, not oversteer:** the car may rotate up to `slideYawFactor` (1.1) × what the grip can follow, and its nose may point at most `maxSlipAngle` (3°) inside the path. Rotation beyond that is taken back in the same step, so a car asking for more than the grip gives runs wide with its nose on the path, and the extra steering scrubs speed (`understeerScrub`).

## Keyboard steering targets (prompt 05)

Playtest 01: "I have to hold a key for quite long for the car to actually turn." The old design ramped the keys slowly at speed (full lock took 1 s at top speed) so a tap would not swerve (H3). Prompt 05 changed the approach: **steering responds quickly, and how much the car can turn is limited by speed** instead of by a slow ramp. Tests: `client/src/input/handling-tap.test.ts`.

| # | Target | Test / current value |
|---|---|---|
| K1 | Holding a steering key from straight reaches the turn rate the racing line needs within **0.25 s**, at any speed | Measured in turn 1 at 20–75 m/s against speed ÷ 150 m: reached in 0.03 s (20 m/s) to 0.22 s (75 m/s). |
| K2 | Holding full keyboard lock through the turns at racing speed tightens toward the inside, and a driver can hold the line with light taps, not by sawing | Full lock asks for **1.15–1.25×** the racing line's turn rate at racing speed, which since prompt 06 is top speed on every lane (75 m/s; before, 67–72 m/s gave 1.35–1.37×). The test's lower bound went from 1.2 to **1.1** for that reason; the steering itself is unchanged. A key-only driver arriving at 75 m/s, flat out, stays within 0.1–0.3 m of the inside, centre and outside lanes through the constant-radius part of turn 1, with the key down ~67–68% of the time and never pressing right. Held full lock drifts gently inside (1.7–4.0 m in 1 s), never wide, slip at most 1.4°. |
| K3 | A **0.15 s tap** at top speed moves the car sideways ~1–2 m; a **0.5 s** hold moves it about one lane (3–5 m) and doesn't reach the wall from the middle | Tap: **1.8 m**, measured 0.5 s after the key goes up. Hold: **4.6 m** when the steering is back at centre (0.65 s after the key went down), no wall contact. See the caveat below. (1.7 m and 4.5 m before prompt 06's smaller slip cap.) |
| K4 | Releasing the key returns the steering to centre within about **0.2 s** | 0.14 s from full lock; the car stops turning as soon as the steering is centred. |

**Steering model.** Every device and the AI share the speed-sensitive maximum lock in the physics, `fullLockYawRate(params, speed)` in `shared/src/car/physics.ts`: the turn rate full lock asks for is `steeringRate / (1 + speed / steeringFalloffSpeed)` (1.6 rad/s halved by 45 m/s), faded out below 5 m/s. At low speed full lock stays tight for recovering and turning around (≈1.1 rad/s at 20 m/s); at racing speed it asks for about 1.15–1.25× what the proving oval's turns need at top speed, so holding the key through a turn follows the corner with small corrections. Grip may allow less (asking for more scrubs speed). The keyboard ramp in the client (`client/src/input/steering.ts`) is the same at every speed: **4/s** towards full lock (0.25 s; the racing line's ~0.8 of lock in 0.2 s) and **7/s** back to centre (0.14 s). The gamepad stick gets no smoothing (response exponent 1.5, unchanged); the D-pad uses the keyboard ramp.

**Caveat on K3 (open question #34).** Nothing straightens the car after a key is released: it keeps its new heading until the driver counter-steers. A 0.15 s tap is a small, controlled move. A full 0.5 s hold at top speed is a big input with direct steering: by the time the steering is centred the car is one lane over (4.5 m) and still moving sideways at ~12 m/s, and the grip (≈2.6 g) cannot take that away in the 3–4 m left to the wall, so from the middle it brushes the wall about 0.25 s later even with an immediate counter-steer. Meeting "never reaches the wall" for a 0.5 s hold would need a slow ramp again, which is exactly what K1 rules out. The playtest decides whether this is acceptable.

**Feel to check in playtests.** Whether a 0.5 s hold at top speed feels like a controlled lane change or a swerve (K3 caveat). A wall brush costing ~7 m/s may feel harsh. Since prompt 06 full lock has less in hand at top speed (1.15× on the inside lane): whether a keyboard driver still feels able to tighten the line in the turns.

## Drafting and contact (prompt 03)

Both are per car class, as named constants in `shared/src/car/stock.ts`. Code: `shared/src/car/draft.ts` and `shared/src/car/contact.ts`. Both are pure and deterministic and run inside every race step: drafts are computed from the current positions, then every car takes its physics step, then contact is resolved in a fixed order (car index), then the outer wall is applied again.

### Draft stats (stock class)

| Stat | Value | Meaning |
|---|---|---|
| `draftStrength` | 0.35 | Share of air drag removed right behind another car |
| `draftLength` | 28 m | How far behind the other car's rear the draft reaches (about 6 car lengths) |
| `draftHalfWidth` | 2.5 m | Half-width of the draft zone; a car a full lane over gets nothing |
| `draftLeadShare` | 0.15 | Share of that benefit the **lead** car of a close pair gets |
| `halfLength` | 2.3 m | Half the car's length (the draft zone starts at the rear; also used for contact) |

The draft fades smoothly (smoothstep) with distance and with sideways offset, and only works when both cars do at least 10 m/s and point the same way. Each car exposes its **draft amount** (0..1), shown in the HUD. Top speed is where drag balances the engine, so a drafting car's top speed rises to `topSpeed / √dragFactor` (about 81 m/s in a full draft). A car that leaves the draft faster than its normal top speed is not cut back at once: drag slows it down over the next seconds. A car on its own always uses drag factor 1, so **solo driving is bit-identical to prompt 02** (same golden hash, same handling bench).

### Contact stats (stock class)

| Stat | Value | Meaning |
|---|---|---|
| `contactRestitution` | 0.2 | Bounce of a bump (0 = speeds just even out, 1 = they swap) |
| `contactBumpLoss` | 0.15 | Each car loses this × the closing speed in a bump |
| `contactRubDrag` | 4 m/s² | Slowing of both cars while they touch side by side |

Cars are capsules (half-width 1 m, half-length 2.3 m). Overlapping pairs are pushed apart along the contact normal (up to four passes per step), closing speed is shared out with a little bounce and loss, and rubbing slows both cars. No damage, spins or flips (damage stays an open question below). A rear hit gives the front car a small push and costs the hitting car speed; together they always lose a little. A car pushed towards the wall stays inside it. Every contact is recorded in the race state (`RaceState.contacts` for this step, `RaceCar.contacts` as a count).

### Drafting targets

`pnpm bench:handling` prints the draft table under the handling table. The runs use the bench test driver on the centre lane, flat out, plus simple gap-keeping and pull-out rules. In and before the turns it does not exceed 78 m/s (72 m/s before prompt 06; see the note below). Since prompt 06 the back straight is 280 m between the spiral entries; the draft runs are measured over the same 400 m as before, from the middle of one spiral to the middle of the next.

| # | Target | Test / current value |
|---|---|---|
| D1 | A close draft on the back straight closes a 1–2 car-length gap, and the car can pull alongside before the turn | From 1, 1.5 and 2 car lengths the drafting car closes up, pulls out, and its nose is **5.7–8.5 m past the lead car's tail** (alongside or slightly ahead; a car is 4.6 m long) when the lead car reaches the turn. Without drafting the gap stays at 4.6 / 6.9 / 9.2 m. |
| D2 | Pulling out late with a run completes a pass by the turn; without a run, staying behind is faster | Run from 2 car lengths, pulled out 206 m before the turn: leads by 1.1 m (centre to centre) at the turn and is still alongside mid-turn (its nose 3.4 m past the other car's tail). Before prompt 06 it still led mid-turn; now both cars are flat out at the same speed through the turn, so the passing car on the outside line loses a little ground there. The test asks for alongside mid-turn. A car 1 length back with no run that pulls out at once is 1.2 m behind at the turn; staying in the draft, 0.9 m. |
| D3 | A line of 2–3 drafting cars laps faster than a car alone | 23.225 s alone, 22.625 s for a line of 2 or 3 (−0.6 s a lap), with no contact. |
| D4 | The solo handling targets still pass | Drafting does not change solo driving: a car on its own always uses drag factor 1. |

**Traffic and the turns.** In the draft a car reaches ~80 m/s, more than the inside lane holds (B4). The draft driver caps its turn speed at 78 m/s, which every lane holds. Before prompt 06 the turns were grip-limited even alone, a fixed lift overcooked a drafting car, and only a 72 m/s cap gained from the draft. A pull-out about 150 m before the turn gets alongside but not past: commit earlier or wait for the next straight.

## 3D model (prompt 04)

The stock car model (`assets/export/models/car_stock_01.glb`, built by `assets/source/models/car_stock_01.py`, see [ADR 0008](../decisions/0008-script-generated-gltf-models.md)) is an original, generic stock-car shape: no real car's body lines, badges or brand. It is exactly **4.6 × 2.0 m** like `STOCK_CAR` in `shared/` (the mirrors reach the full width, the splitter and spoiler the full length); a unit test checks this.

Prompt 07 reworked it to the design language's shape rules (chamfered body edges, real proportions, printed headlights and grille as decals) and the cel-shaded look.

| | Detailed level (near) | Far level |
|---|---|---|
| Triangles | 6,346 | 1,152 |
| Parts | Shaped body with wheel arches and side skirts, greenhouse with an open driver window, cockpit with a driver (helmet, visor, suit, window net), splitter, air dam, spoiler, mirrors, roof fins, side exhaust, tow straps, headlight and tail-light stickers | Body, glass and wheels |
| Wheels | Tyre (lathed, sidewall marking) and rim (5 spokes, hub, nut) as separate parts | Simple cylinder and disc |

- **Liveries** are painted at runtime from 12 palette schemes (main colour, second colour for the swoosh, rocker band and spoiler, number colour), with decals from one atlas drawn in code: race numbers on the doors and roof, hood and side sponsors, contingency stickers, series badges, windscreen banner, nose and tail stickers, tyre lettering. The player's car is the only yellow one and wears **00**, so it is the easiest to spot. All sponsors are made up. Details: [design-language.md](../art-and-audio/design-language.md#liveries).
- **Motion is visual only** and derived from the drawn poses (`client/src/render/car-motion.ts`): all wheels spin with speed, the front wheels steer by the angle that matches the yaw rate, the body rolls to the outside of a turn and pitches under acceleration and braking, and the brake lights glow when the car slows by more than 12 m/s². Nothing feeds back into the physics.
- **Level of detail:** cars further than 45 m (High) or 16 m (Low) use the far level; the player's car always uses the detailed one.

## Upgrades – Draft

- **Outside ranked:** cars can be upgraded with currency in a few steps per stat (e.g. 5 levels each).
- **In ranked:** all cars in a class use **fixed, equal stats** ("spec" mode). Upgrades never give a ranked advantage (design pillar 3).
- Performance tuning (gearing, downforce) — open question; keep simple for M1.

## Cosmetics

Paint, liveries, numbers, decals, rims, underglow, exhaust/trail effects, horn. Cosmetics never change stats. See [economy.md](economy.md).

## Questions this doc must answer

- How many cars at launch? (**Draft:** 1 for M1, 3–6 for web release.)
- Do cars within a class differ at all, or only visually?
- Is there damage? Visual only, or does it affect performance?

## Open questions

- Upgrades: per car or per class?
- Spec stats in ranked: fixed per class, or one fixed car per season?
- Damage model: none / visual / light performance effect.
