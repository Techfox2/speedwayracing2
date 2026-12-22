# Cars

> **Status: Draft.** All car designs are original. No real manufacturer names, logos or recognisable body shapes from other games.

## Car classes – Draft

| Class | Feel | Top speed | Grip | Unlock |
|---|---|---|---|---|
| Rookie | Forgiving, slower | Low | High | Start |
| Stock | All-rounder, the "main" class | Medium | Medium | Early levels |
| Super | Fast, heavier draft effect | High | Medium | Mid levels |
| Open-wheel (SRL Open, built in prompt 10) | Very fast, light, sharp | Very high | High aero, grip grows with speed | In the game |
| GT (SRL GT, prompt 17) | Closed-roof GT race cars from four makes, between the stock and open cars | High | Some aero, strong stable brakes | In the game |

Ranked queues are **per class** (or one fixed class per season) so cars in a race are comparable.

## Series (SRL)

The races belong to a made-up league, the **Simulated Racing League (SRL)**, with three series. Each series is a car class with its own look ([design-language.md](../art-and-audio/design-language.md#the-series)). Names are placeholders; SRL is not the game's name.

| Series | Car class | Status |
|---|---|---|
| **SRL Stock** (SRL Stock Series) | The stock car (`stock` in `shared/`): heavy, wide, drafting and contact matter | In the game |
| **SRL Open** (SRL Open-Wheel Series) | The open-wheel car (`open` in `shared/`): 5 m long, open cockpit, grip-focused, downforce ([proportions](../../assets/source/models/reference/open-wheel-proportions.md)) | In the game since prompt 10 (Proving Oval, Brinecliff, Larkmoor) |
| **SRL GT** (SRL GT Series) | The GT class (`gt` in `shared/`): four makes with their own size, layout and stats, balanced ([below](#the-gt-class-srl-gt-prompt-17)) | In the game since prompt 17 part C (physics part A, models part B) |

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

## Handling targets (prompts 02, 06, 09, 12 and 13)

The stock car is tuned against measurable targets. Each one is an automated test that uses the handling benchmark (`shared/src/testing/handling.test.ts`) or the spin scenarios (`shared/src/testing/spin-bench.ts`), except the keyboard steering targets K1–K4 and the keyboard and gamepad parts of S4 and S7, which are client tests because the key mapping and the stick curve live in the client (`client/src/input/handling-tap.test.ts`, `client/src/input/spin-catch.test.ts`; the keyboard test drivers are in `client/src/input/keyboard-test-driver.ts`). `pnpm bench:handling` prints the benchmark table and `pnpm trace:turn` prints a turn-1 trace (speed, needed vs available grip, slip angle and distance from the lane every 10 m). The benchmark driver is a test tool, not game AI: it steers by geometric pure pursuit, which holds a lane exactly in a steady turn.

### Banked turns (prompt 06, replaces H1)

Playtest 01: "I'm sliding out even though there is banking." At top speed the turns needed 37.7–37.9 m/s² of sideways grip and the 18° banking gave 35.3, so flat out could never hold a lane: the car slid 4.7 m wide on the inside lane, its nose pointing up to 6.8° inside its path, and dropped from 266 to 201 km/h. H1 ("lifting beats flat out") had made that deficit a target. Prompt 06 turned it round: **the banking carries the car through the turn at top speed, and skill shows at draft speed.**

| # | Target | Test / current value |
|---|---|---|
| B1 | At top speed (75 m/s, no draft), flat out holds **every lane** with steering alone: at most **1 m** wide, slip angle under **0.5°**, no wall. **Restated in prompt 12:** no lift is needed, but the cornering drag may cost up to **8%** of top speed through the turn (C2), gained back on the straight | All three lanes: 0.3 m at most, slip 0.28–0.34° (the geometric slip of a car following a 150 m turn on tyres that need a slip angle to grip; 0.00° before prompt 09). Lowest speed 252 / 254 / 256 km/h (inside / centre / outside; it was 270 before the drag). Laps 23.65 / 24.07 / 24.48 s (22.72 / 23.22 / 23.72 s before prompt 12). |
| B2 | No slide spike where the straight meets the turn: the worst slip and drift on the turn entry are no larger than mid-turn | Spiral entries (see [tracks.md](tracks.md)). At 75 m/s: entry 0.27–0.32° vs mid-turn 0.22–0.25°, no drift wide on any lane. At 80 m/s: entry 0.42–0.49° vs mid-turn 0.34–0.38°. Since prompt 12 the car slows 3–6% through the turn (cornering drag), so its mid-turn slip is lower than at the faster entry: the margin went from 0.05° to **0.15°** on the Proving Oval (0.1° on the SRL tracks since prompt 09). A spike would be several times larger. |
| B3 | Banking matters: with banking set to 0° (same track otherwise), holding the middle lane takes a lift to **75–85%** of top speed | Holds at **62.3 m/s (83%)**: a 27.57 s lap. Flat out on the unbanked copy runs 8 m wide into the wall (26.70 s with 6 wall steps a lap, and it drops to 173 km/h). |
| B4 | At a strong draft's speed flat out on the **inside** lane runs more than **2 m** wide or touches the wall; lifting a little, or the middle / outside lane, holds. **Restated in prompt 12:** at 83 m/s (was ~80) | Since prompt 12 the cornering drag scrubs a car arriving at 80 m/s down to ~76 m/s through the turn, so at 80 the inside lane holds (0.23 m mid-turn) and is only the lane closest to the limit (it runs wider than the others, a test). From **83 m/s** the inside lane runs more than 2 m wide; centre and outside hold at 80 and 83 m/s. Lap with a constant 80 m/s draft: 22.71 s inside flat (1.5 m wide), 22.78 s inside lifting to 77, 23.02 s centre flat. |
| ~~B5~~ | ~~Past the grip the car understeers: nose and path stay together~~ | **Replaced by S1–S8** (prompt 09): the 3° slip cap made the car feel on rails and could never oversteer or spin ("impossible to spin out", owner after playtest 01). |

**Smoothness still costs speed.** Through turn 1 on the middle lane at top speed: sawing at the steering (±0.3 every 0.2 s) is slower than steering smoothly; turning in late (straight on until the end of the spiral) scrubs more than 2 m/s and hits the wall. Both are tests.

### Oversteer and spins (prompt 09, replaces B5)

The owner, after playtest 01: "Right now it is impossible to spin out. The physics for the car's handling still need work." Prompt 09 replaced the yaw-rate limit and slip cap with a two-axle tyre model (below, [ADR 0010](../decisions/0010-two-axle-tyre-model.md)). Within the limit the car is as planted as before; at the limit lifting, braking or hard throttle can make the rear step out, a moderate slide can be caught, and past about 30° the car spins. "Spinning" in the tests means the slip angle (nose against the direction of travel) passes **45°** while the car still moves faster than 5 m/s (`isSpinning`).

| # | Target | Test / current value |
|---|---|---|
| S1 | **Stable within the limit**: clean laps never slide wider than **1.5°** and never spin | Proving Oval flat laps 0.32–0.41°; Brinecliff and Larkmoor flat laps, drafts and packs under 0.6°; Dustvale's best lap (T1) 0.95°, which is the geometric slip of a 62 m turn (wheelbase over radius), not a slide. |
| S2 | **Lift-off oversteer**: at the limit mid-turn, full throttle to zero in one step makes the rear step out; with no correction the car spins on the short oval; a timely counter-steer catches it | Dustvale Bowl, the T1 best-lap driver mid turn 1 (54 m/s): the slip passes **2°** within 1 s (3.1°) and with the steering held the car spins (89°). Counter-steering after **0.25 s** holds it under 1°. On the Proving Oval at top speed the same lift spins too (16.5° within 1 s). |
| S3 | **Braking in a turn**: full brake with full lock at racing speed rotates the car into a spin; straightening the steering in time (0.3 s; 0.25 s for the open car since prompt 12) doesn't spin | Dustvale turn 1 at 54 m/s: spins with the lock held (88°); straightened after 0.3 s it peaks at ~18° and is caught. |
| S4 | **Point of no return 25–35°**: slides below it are caught with counter-steer, beyond it they spin, on keyboard and gamepad too | Raw input, at 50 and 70 m/s on the Proving Oval and Dustvale: a **25°** slide is caught, **35°** spins (at 30 m/s up to 40° is catchable). Through the keys and the stick curve (client test): since prompt 13 (snap steering, K4) counter-steer taps every 0.1 s catch a **25°** slide (under 2° within 2 s; 28–32° measured, the same as raw input) for both classes (stock: Proving, Dustvale; open: Proving, Brinecliff); the stick catches 20°; 35° spins on both. The mechanical lock (`maxSteerAngle` 30°) is what sets the point of no return. |
| S5 | **Spins end sensibly**: speed falls steadily to below walking pace within a few seconds, never rising, never crossing the outside wall | From 40°, 60° and 90° slides with no input: below 1.5 m/s in **4.4–4.8 s** from 54 m/s (Dustvale) and **5.5–6.8 s** from 75 m/s (every big track); speed never rises from one step to the next; no wall contact. The tests allow 6 s and 8 s. |
| S6 | **Contact spins**: a rear-quarter hit above a closing speed spins the hit car; a straight push at the same speed doesn't | Back straight at 50 m/s, the hit car not correcting: a hit on the rear quarter (1.2 m off centre) at **22 m/s** closing speed spins it (20 m/s until prompt 12: the cornering drag of the sliding tyres slows the slide a little, so 20 m/s now gives a ~44° slide; 15 m/s: a ~20° slide); a straight push at 20 m/s leaves it under 1°; a 5 m/s bump-drafting tap on the quarter stays under 5°. Contact gives a yaw kick (`contactSpin` 1 × lever arm × impulse / yaw inertia). |
| S7 | **Keyboard can drive cleanly**: a keyboard-only driver on the real keys laps every track clean without spinning, and catches the S2 slide | Client test: two laps on each track for both classes (Dustvale at 95% of the grip, the other ovals flat out; since prompt 14 the road courses on their racing line, braking at 60% of the car's brakes), tapping at the K2 rhythm (prompt 13), no spin, no wall, slip under 3° on the ovals (6–16° in the road courses' hairpins, which is left to a playtest); the S2 lift-off on Dustvale caught with counter-steer taps after 0.25 s. |
| S8 | **Grass and apron**: two wheels off at racing speed for a second unsettles the car; straightening up recovers without a spin | Back straight, half the car on the grass for 1 s flat out: a yaw disturbance (0.10 rad/s at 60 m/s, 0.43 at 75) and 6.8–8 m/s lost against the track; at 75 m/s the car is already sliding ~10°. Counter-steering from then on (half throttle) catches it every time. Steering hard back onto the track at 70+ m/s instead spins it: rejoin gently. |

The gamepad curve did not need changing. Since prompt 13 keyboard steering snaps instead of ramping (K1–K4 below); counter-steer taps catch S4's slides and S7's lift-off at least as well as the old ramp did, because full counter-lock is there in the step the key goes down.

### Other handling targets (prompt 02)

| # | Target | Test / current value |
|---|---|---|
| H2 | Riding the outer wall is ≥10% slower than a clean lap on the same lane | Wall ride 29.49 s vs clean outside lap 24.48 s (+20%; 29.43 vs 23.72 s before prompt 12). |
| ~~H3~~ | ~~A 0.5 s keyboard tap at top speed moves the car 3–5 m sideways~~ | **Replaced by K1–K4** (prompt 05): the slow keyboard ramp that met it made steering feel indirect in playtest 01. |
| H4 | Slides are small, readable and recover | Restated in prompt 09 (there is no slip cap any more): pushing past the grip at a strong draft's speed (inside lane, 83 m/s since prompt 12, see B4) runs wide and slides a little (over 0.4°), never spinning; full lock for 1 s at 74 m/s before turn 1 builds a sideways speed over 0.3 m/s, and letting go of the steering takes it under 0.05 m/s within 0.5 s. |
| H5 | After a wall hit the car turns parallel over several steps; hard hits cost more than brushes | Half the angle is removed per contact step (30° → under 1° after ~6 steps); a 30° hit costs more than 3× a 3° brush (speed lost in the first half second after the hit). |
| H6 | Banking helps only when turning into the corner | Extra grip only for an axle whose force points towards the low side; turning away gives the same path with and without banking (within 1 mm and 0.0001 rad after 20 steps: for a step after turn-in the rear axle's force still points into the corner, so it is no longer bit-identical). |
| H7 | Grass clearly costs time | Grass top speed **40 m/s (144 km/h)**: about half the track top speed, so cutting or running wide always loses a lot, but a car that drops two wheels can rejoin without a long crawl. Half the car on the grass along the straights costs ~8% per lap (24.57 s). |
| H8 | A clean lap takes 22–30 s | 23.65–24.48 s flat out (inside to outside lane), ≈ 255–265 km/h average (22.72–23.72 s before prompt 12's cornering drag). |
| H9 | Leaning on the outside wall is never faster than a clean lap, on any track (prompt 09, #42) | Prompt 09 values: riding the wall flat out, Proving Oval 29.43 s (H2), Dustvale 16.6 s vs best clean 14.52 s, Brinecliff 43.2 s vs 31.57 s, Larkmoor 70.4 s vs 52.97 s; flat out into the wall instead of braking on Dustvale 15.32–16.51 s. Since prompt 12 (cornering drag) the clean laps are 14.72 / 32.18 / 53.02 s and the Proving Oval wall ride 29.49 s; Dustvale flat into the wall 15.60–16.64 s; the test still passes on every track. The wall's brush loss went from 0.1 to **0.2** of the along-wall speed (`wallHitLoss`). |

### Grip model (prompt 06)

All in `shared/src/car/physics.ts`; the AI and the tools use the same functions.

- **Banked grip** (`bankedGrip`): the banked-turn formula. With tyre grip G = μ·g (`lateralGrip`, 26 m/s², μ ≈ 2.65), the slope carries part of the turn and adds load on the tyres: a = (G·cos θ + g·sin θ) / (cos θ − μ·L·sin θ). With full load transfer (L = 1) arcade grip would make about 21° of banking bottomless, so only `bankingLoadFactor` L = **0.375** of the extra load counts. Stock car: **26 m/s²** flat, **28.7** at 4° (straights), **43.1** at 18° (turns). The 18° turns need 39.1 / 37.5 / 36.1 m/s² at top speed (inside / centre / outside lane), so every lane holds 75 m/s with a margin, and the inside lane is the first to run out at draft speed (~78.8 m/s holds it; 80 does not).
- **Available grip** (`availableGrip`): `lateralGrip` blended towards `bankedGrip` by how much the car turns into the corner (H6), times the grass factor. The banking used is the ground under the car (`surfaceBankAt`), so it eases in over the spiral entries.
- Until prompt 09 grip turned the path directly (a yaw-rate limit and a 3° slip cap); that is replaced by the tyre model below.

### Tyre model (prompt 09, ADR 0010)

A two-axle ("bicycle") model in `stepCar`, integrated in 4 substeps per 60 Hz step, all maths through `shared/src/math`:

- **State**: forward speed, sideways speed and **yaw rate** are the car's own and carry over between steps (the yaw rate was derived from the steering before).
- **Slip angles**: each axle's slip angle is the angle between where its wheels point and where they move. The front wheels point by the steering (speed-sensitive full lock `fullLockAngle`, never less than the peak slip) plus **caster**: once the rear slides past its peak slip, the front wheels follow the slide by the excess, which helps catching a slide, up to the mechanical lock `maxSteerAngle` (30°). Past that lock a slide cannot be caught: the point of no return (S4).
- **Grip curve** (`tyreGrip`): rises as x(2 − x) to the peak at `tyrePeakSlip` (1.5°), then falls linearly to `tyreSlideGrip` (75%) over `tyreSlideFalloff` (4) × the peak slip. Past the peak a sliding tyre has less grip, so slides grow: that is what makes spins possible.
- **Axle grip** = the available grip (banking per axle, only when that axle's force points into the corner; grass) × the axle's share of the weight; the rear has `rearGripBias` (1.06) more, so at a steady limit the front gives up first (understeer).
- **Load transfer**: braking or lifting moves `loadTransfer` (0.008) of the weight to the front per m/s² (each axle keeps at least 20%). Lifting at top speed (~20 m/s²) costs the rear a third of its grip: lift-off oversteer (S2), braking oversteer (S3).
- **Traction**: the rear's drive force uses up part of its grip (friction circle); full drive at up to `tractionSpeed` (15 m/s), falling as 1/speed above. Hard throttle at low speed in a tight turn can kick the rear out.
- **Tyre force** never exceeds what would stop the axle sliding within one substep (no overshoot). Until prompt 12 a gripping tyre added no drag; since then the **cornering drag** below slows the car in proportion to how hard each axle works, and a sliding tyre scrubs on top.
- **Contact** gives a yaw kick (`contactSpin`, S6); the wall damps the yaw rate as it turns the car parallel (H5).

Helpers used by the AI, the test drivers and the tools: `axleSlipAngles` (also on the F3 overlay), `maxTurnDecel` (the most braking or lifting the rear takes at a given share of the grip in a turn), `limitDecel` (eases pedals to that), `tractionThrottle`, and `plannedSpeed` (`shared/src/car/speed-plan.ts`: braking planned back from the turns so the car is slow enough before turning in).

Constants (stock car, `stock.ts`): `wheelbase` 2.8 m, `cgToFront` 0.5, `yawInertia` 2 m², `tyrePeakSlip` 1.5°, `tyreSlideGrip` 0.75, `tyreSlideFalloff` 4, `rearGripBias` 1.06, `loadTransfer` 0.008 per m/s², `maxSteerAngle` 30°, `tractionSpeed` 15 m/s, `contactSpin` 1. Removed: `slideYawFactor`, `maxSlipAngle`, `slideDrag`, `understeerScrub`.

### Cornering drag (prompt 12, C1–C5)

The owner, after playtest 02: "Catching spins feels good on keyboard. Maybe the speed could drop while steering." Until prompt 12 a tyre within its grip cost no speed, so the car went round the turns at top speed. Now **each axle loses forward speed in proportion to how hard it works sideways**: `cornerDrag × |sideways force| × min(1, slip / peak slip)²`, against the axle's direction of travel, in every substep (`withTyreDrag` in `physics.ts`). Past the peak slip the sliding tyre's scrub comes on top, so a slide costs much more. The square of the slip makes a small correction almost free and a turn at the limit clearly costly. Per class: `cornerDrag` **0.15** for the stock car, **0.1** for the open car (downforce presses the slicks into the track, so the same turn takes less scrub). Deterministic, all maths through `shared/src/math`.

Checked by `shared/src/testing/cornering.test.ts` (the bench is `shared/src/testing/corner-bench.ts`; `pnpm bench:handling` prints the table) and, for C1 through the real keys, `client/src/input/handling-tap.test.ts`. "Loss" is the drop from the turn-entry speed to the slowest point, as a share of top speed, flat out from top speed with the test driver.

| # | Target | Test / current value |
|---|---|---|
| C1 | A short keyboard tap at top speed on a straight costs almost no speed: a **0.1 s snap tap** costs less than **0.75 km/h** (prompt 13; until then a 0.15 s ramp tap and under 0.5 km/h) | Through the client's snap steering, measured 1 s after the tap against no keys: **0.59 km/h** stock, **0.47 km/h** open. The old ramp tap cost 0.15 km/h: a snap tap works the front tyres at their peak slip for the whole tap (the ramp reached 0.6 of lock) and turns the car more (3.4° against 2.8°), and the drag is quadratic in the slip, so the limit went up from 0.5 to 0.75 km/h. |
| C2 | The stock car drops about **3–8%** of top speed by the apex on the Proving Oval and Brinecliff, per lane; the straight gives it back (within 2% of top speed); laps stay inside H8 (22–30 s) and T2 (30–36 s); no wall | Proving Oval inside / centre / outside: **6.4 / 5.7 / 5.1%** (267 → 253 / 255 / 256 km/h), laps 23.63 / 24.05 / 24.47 s. Brinecliff: **4.5 / 4.0 / 3.5%** (269 → 258 / 259 / 261 km/h), laps 32.18 / 32.67 / 33.17 s. Larkmoor's long, gentle turns cost only 0.2% (not a target). |
| C3 | Sawing at the wheel loses clearly more than steering smoothly (at least 0.5% of top speed more) | Centre lane, sawing ±0.3 every 0.2 s: Proving **6.75%** vs 5.69%, Brinecliff **5.13%** vs 3.95%. |
| C4 | A tighter line costs more: inside loses more than centre, centre more than outside | See C2: 6.4 > 5.7 > 5.1% (Proving), 4.5 > 4.0 > 3.5% (Brinecliff). |
| C5 | The open car loses a smaller share in the same turn and stays faster through it (O1 and O3 still hold) | Open car inside / centre / outside: Proving 4.65 / 4.06 / 3.57%, Brinecliff 3.22 / 2.78 / 2.42%, about **0.71–0.73×** the stock car's share (the test asks for under 0.85×); apex speeds 295–302 km/h. O1: 12.8–13.8% faster; O3: every lane flat, no wall. |

What changed with it (all restated on purpose, see the tables above): B1 allows the drag's 8% drop; B2's entry margin is 0.15°; B4's "runs wide" speed is 83 m/s (80 now holds); S6's contact spin starts at 22 m/s closing (20); the open car's S3 catch comes after 0.25 s (0.3). Lap times are about 0.9 s (Proving), 0.6 s (Brinecliff) and 0.05 s (Larkmoor) slower than before; Dustvale's best clean lap is 14.72 s (14.52).

### Tyre wear (prompt 12, W1–W6)

The owner: "Can it also include tyre usage, so this can turn into pit stops later on." Each of the four tyres has a wear value from 0 (new) to 1 (worn out) in the car's state (`CarState.tyreWear`), so it is hashed, replayed and re-checked by the server like everything else. Code: `shared/src/car/tyres.ts` and `stepCar`.

- **Wear comes from tyre work**: each axle's cornering drag, slide scrub and its share of the braking and drive forces (`tyreWearLongitudinal` 0.1 of them), times the speed, times `tyreWearRate`. A sliding tyre scrubs far harder than one at its peak, so **slides wear much faster**.
- **Right side faster**: each axle's work is split between its left and right tyre by a simple lateral load-transfer rule, the outside tyre taking 0.5 + `tyreLateralTransfer` × the sideways acceleration (at most 0.9). On left-turning ovals the right-side tyres wear fastest.
- **Grip falls on a gentle curve with a cliff** (`wearGripFactor`): 1 − `tyreWearGripLoss` × wear, minus `tyreWearCliffLoss` × ((wear − cliff) / (1 − cliff))² past the cliff at `tyreWearCliff`. Each axle's grip is scaled by the average of its two tyres, so the balance shifts as one end wears faster (worn rears make oversteer easier).
- **Race setting**: `tyreWear` in the race config multiplies all wear (default **1**, 0 = no wear, up to 10; `resolveRaceConfig` checks it). At 1× a normal driver loses a little time by the end of the longest race and never needs a stop; **3×** brings the cliff into the race. Since prompt 15 players choose it on the start screen: **Normal (1×)** or **High (3×)** ([game-modes.md](game-modes.md#quick-race); #49 closed); which one ranked races use is open question #56.
- **Track surface (prompt 13)**: each track's data has a tyre wear factor (`tyreWear` in its `TrackDef`, default 1) that multiplies the race setting in `stepCar`, like rougher or smoother tarmac: Proving Oval **1** (the reference), Brinecliff **1.8**, Dustvale and Larkmoor **1**. See [tracks.md](tracks.md) and W3.
- **Fresh set**: `fitFreshTyres(state)` puts on four new tyres (exactly `FRESH_TYRES`); it is all a future pit stop has to do to the car.
- **AI**: the drivers plan corner speeds with `carWearGrip` (the lower axle's wear grip), so they lift a little more on worn tyres instead of sliding.
- **HUD**: the four tyres as small shapes, and the worst tyre's life in figures once the wear matters (T / gamepad X hides it, see [controls.md](controls.md)) and the wear of each tyre on the F3 overlay.

| Constant | Stock car | Open car |
|---|---|---|
| `tyreWearRate` (per unit of tyre power × s) | 5e-5 | 3e-5 |
| `tyreWearLongitudinal` | 0.1 | 0.1 |
| `tyreLateralTransfer` (per m/s²) | 0.008 | 0.006 |
| `tyreWearGripLoss` | 0.4 | 0.4 |
| `tyreWearCliff` | 0.7 | 0.7 |
| `tyreWearCliffLoss` | 0.25 | 0.25 |

Checked by `shared/src/testing/tyres.test.ts`; `pnpm bench:tyres` prints lap-by-lap wear for every track and class at 1× and 3× (times the track's factor), smooth and rough (the bench is `shared/src/testing/tyre-bench.ts`). "Lap cost" is, since prompt 13, the last lap against the same lap driven on tyres that never wear (wear rate 0), so changes in the test driver's pace over a race don't count as wear; prompt 12 compared the last lap with the first flying lap (the bench still prints that as "vs lap 2").

| # | Target | Test / current value |
|---|---|---|
| W1 | Driving style matters: sawing wears clearly more than smooth driving (at least 10% more), and a slide wears far faster than a turn at the limit | Mean wear after the longest race at 1×: Proving 43% rough vs 38% smooth, Brinecliff 64% vs 52% (35% vs 25% before its 1.8 wear factor, prompt 13). Larkmoor 13% vs 4% (Dustvale is left out: the rough test driver lifts there and wears less). A 20° slide for 1 s at the Proving Oval apex wears more than **5×** a second at the limit flat out. |
| W2 | The right side wears faster on every oval, for both classes: FR over FL, RR over RL | Proving, 10 laps at 1×: FL / FR / RL / RR 20 / 63 / 17 / 51%. Brinecliff (factor 1.8 since prompt 13) 24 / 79 / 28 / 76% (the rears nearly even on the tri-oval's kinks; the front-right alone is past the cliff by the end, the front axle's average is 52%). |
| W3 | Wear costs time gradually: about **1–3%** lap time by the end of the longest race at 1×, a little more every lap, no stop needed | Against the same lap on unworn tyres, with each track's wear factor (prompt 13): **Proving Oval** stock (10 laps) **2.0%** (24.00 → 24.48 s), open (15 laps) **1.4%**; **Brinecliff** (factor 1.8) stock (10 laps) **1.2%** (32.65 → 33.05 s; was 0.4% at 1), open (11 laps) **0.4%**; **Larkmoor** 0.0% (both); **Dustvale** −1.8%. No flying lap is more than 0.5% slower than the one before, no axle past the cliff, no wall, on every track. **Shortfall (open question #50)**: no single factor per track meets 1–3% on Larkmoor (both classes), Brinecliff (open car) and Dustvale. Where the car is flat out with grip to spare (Larkmoor; the open car's downforce on Brinecliff), wear costs almost nothing until the tyres are far gone: Larkmoor costs 0.03% at 10× with the stock car's rears past the cliff, 0.0% at 20× with the open car; on Brinecliff the open car needs about 2.8× for 1%, where the stock car (same track, same factor) would lose 14% and hit the wall. On Dustvale full lock, not grip, limits the speed, so wear costs no lap time until the worn rears let go: laps stay level (the test driver even gets 1.8% faster, because it brakes less in the turns on tyres it knows are worn), and at 1.1× it slides 15° on the last laps. The test checks 1–3% for the Proving Oval (both classes) and Brinecliff (stock), and at most 3% everywhere. |
| W4 | The cliff: gentle up to 70% wear, steep after; at 3× laps slow far faster once a tyre passes it; worn rears oversteer more easily | The grip curve loses 28% at the cliff and 65% at full wear. Proving at 3×: 24.13 → 30.03 s over 10 laps, each lap past the cliff costing over 3× a lap before it. A part lift (throttle to 0.6) mid-turn spins a car on worn rears (80%, fronts 48%) and only twitches one on fresh tyres. |
| W5 | A fresh set restores full grip exactly, and the car then drives bit for bit like one that never wore | `fitFreshTyres` gives `FRESH_TYRES`; the following steps match a never-worn car's exactly. |
| W6 | Deterministic: wear is in the hashed state, a race replays to the same wear and hashes, and `tyreWear` scales it (0 = none) and is validated | Tests. |

Measured in the game (the e2e autopilot, 12 cars on the Proving Oval, 10 laps at 1×): the autopilot (it drives harder than the test driver) reached FL 23 / FR 77 / RL 17 / RR 51% on the last lap: the front-right just past the cliff, the front axle at 80% grip, laps 23.7 → 24.4 s (2.7%). An AI's tyres cost it about 1.4% (Medium) to 3.3% (Easy, it slides more) per lap by the end of a 15-lap open-wheel race on the Proving Oval.

### Driving fixes (prompt 16, D-A1–D-A8)

Playtest 03 (owner): "When sliding and pressing brakes, the wheels spin backwards. Handling at mid to slow speeds feels weird, and braking is also weird." Measured first with `pnpm trace:brake` (speed, deceleration, front load, each axle's slip, steering, yaw rate and body slip every 0.1 s for straight braking, trail braking, braking mid-turn, a slide with the brake held, taps and throttle out of a slow turn).

**What the traces showed before the fix (prompt 15 build):** the brake became reverse as soon as the speed *along the nose* was under 0.05 m/s, which happens mid-slide while the car still moves fast sideways: a 40° slide at 30 m/s with the brake held went to −10 m/s along the nose (36 km/h backwards), 87° of slip and 230°/s of yaw, and full brake with full lock on Dustvale did the same. Full brake gave its whole deceleration in one step, with the engine braking and the drag stacked on top: **43.5 m/s²** at top speed on the stock car, front load pinned at 0.80, 75 → 0 in 77 m / 2.3 s and then straight into reverse. Taps (0.1 s full lock) gave 33–36°/s of peak yaw at every speed from 10 to 75 m/s and settled in 0.03–0.13 s (0.43 s at 75): the mid-speed "weirdness" was the brakes, not the steering. A keyboard snap angle that dips at mid speed was tried and rejected (it broke S7 in the road courses' hairpins; [controls.md](controls.md)).

**What changed** (`shared/src/car/physics.ts`, [ADR 0010](../decisions/0010-two-axle-tyre-model.md#addendum-prompt-16-brakes-reverse-and-wheel-slip)):

- **Reverse from a real stop**: the car's whole velocity under **0.5 m/s** (`STANDSTILL_SPEED`) and the brake held there for **0.25 s** (`REVERSE_DELAY`); it stays in reverse while the brake is held, until the car rolls forward or the throttle is pressed. Held rather than "release and press again", because holding the brake to back out of a wall is what players expect and a second press is easy to miss in a spin.
- **Brake pressure** ramps up over **0.12 s** (8 steps, `BRAKE_RAMP_TIME`) and down over 0.06 s, and is in the car state (`CarState.brake`): the brake lights follow it, so they are on whenever the brake is pressed.
- **Brakes per axle, limited by the tyres**: the demand (`braking` × pressure) is split by `brakeBias` (stock 0.74, open 0.76) and each axle brakes up to `brakeGripRatio` (stock 1, open 2.2) × its tyres' grip on the weight the braking puts on it (worn tyres, grass, gravel and kerbs brake less; downforce adds). Past that the axle **locks** and brakes less (down to the sliding grip). The brakes only slow the wheels' rolling: they take speed off along the nose, towards zero, and never push the car.
- **The brake takes over the engine braking** (engine braking × (1 − pressure)); full brake no longer stacks them. Stock `braking` went from 25 to **22** m/s² (with no stacking, 25 stopped the car in ~92 m; 22 gives a little over 100 m, which reads as heavy-car braking).
- **Friction circle with the brakes**: each axle's sideways grip shrinks with its brake use; a locked axle keeps 15%. Locked fronts push the car wide; a nearly locked rear lets it rotate. `maxTurnDecel` (the AI's and test drivers' braking limit in turns) now counts the rear's brake share.
- **Wheel slip** in the car state (`CarState.wheelSlip`, −1 locked … +1 wheelspin), and the renderer draws each axle's wheels from the ground speed along the car times that (`wheelRollSpeed` in `client/src/render/car-motion.ts`): locked wheels stop, wheelspin spins them up, and they turn backwards only when the car rolls backwards.

| # | Target | Test / current value |
|---|---|---|
| D-A1 | **No reverse while moving**: brake in a slide or spin never adds backward drive; reverse starts only from a stop (rule above) | Slides of 40°, 70° and 120° and a car sliding backwards, both classes, brake held to a standstill: never in reverse while moving, the speed along the nose never below the start's (−2 m/s tolerance for a spin's own rotation), the world velocity never turned backwards against its start direction. Reverse comes 0.25 s after the stop with the brake held (under −2 m/s after that), the throttle ends it, and letting go of the brake before 0.25 s resets the count. Same in the browser (e2e `tests/e2e/driving.e2e.mjs`: a 40° slide at 30 m/s with the brake held, stopped after ~3.4 s, then reverse). |
| D-A2 | **Wheels roll correctly**: the drawn wheel rotation never runs opposite to the ground speed along the wheel while braking or sliding; heavy braking slows it clearly | Wheel slip stays in −1..0 under the brakes; full brake from top speed: front wheels at −0.64 (stock) / −0.33 (open) slip, a light brake under −0.05; a sliding car never shows wheels turning backwards; wheelspin from a standstill, gone by speed. Client tests: `wheelRollSpeed` never opposite to the ground speed, 0 when locked, and the brake lights follow the pressure (also when stopped). |
| D-A3 | **Progressive braking**: full brake reaches its full deceleration over a short ramp; distances stated; O4's ratio holds | Ramp **8 steps (0.12 s)**, the deceleration rising every step; grass and worn tyres brake less. Full brake, flat straight: **stock 75 → 0 m/s in 100.8 m (2.9 s)**, 75 → 37.5 in 72.7 m, 35 → 0 in 26.5 m, 20 → 0 in 9.4 m; **open 86 → 0 in 65.4 m**, 86 → 43 in 48.9 m, 35 → 0 in 13.1 m, 20 → 0 in 4.7 m. Peak deceleration stock 32.5 m/s² (front load 0.76), open 58 m/s². O4: open top-to-half **0.67×** the stock car's (test < 0.85). |
| D-A4 | **Stable straight braking**: full brake, no steering: no rotation | From top speed, half speed and 15 m/s, both classes: yaw rate never over 0.01 rad/s, heading within 0.5° at the stop. |
| D-A5 | **Trail braking**: light braking while turning in tightens the line without a spin; hard braking with full lock still rotates or locks (S3) | Fernhallow Park's slow corners and Port Vellamy, entering on the racing line: brake 0.2 with the line's steering turns the car more than lifting and does not spin. **Where the line is**, stock at ~104 km/h on Fernhallow: with the line's steering any brake (0–1) is safe, the car just turns a little tighter; with full lock, brake from about **0.35** spins the car; full brake locks the fronts (−0.9 slip and more), which turn the car 22° instead of 46°: it pushes wide. S3 (full brake, full lock at racing speed on Dustvale) still spins. |
| D-A6 | **Proportionate response across speeds**: a fixed key tap and a fixed stick input give a peak yaw rate and a heading change that change smoothly with speed, 10–75 m/s, no jump | Every 5 m/s from 10 to 75, neighbouring speeds within 0.75–1.25× of each other. A 0.1 s full-lock tap: stock 32 / 32 / 33 / 33 / 32 / 30 / 28°/s peak yaw at 10 / 20 / 30 / 40 / 50 / 60 / 75 m/s, turning the car 2.4–3.4°; open 31–35°/s, 2.4–3.4°. A 0.3 stick for 0.5 s: stock 22 → 11°/s and 10.7° → 5.7°, open 24 → 12°/s and 12.1° → 6.0°, falling smoothly with speed. |
| D-A7 | **Settles after release**: after a tap at 20, 35 and 50 m/s the yaw rate is near zero within 0.3 s, without overshoot into a slide | Full-lock taps of 0.1 and 0.3 s and a 0.4 stick for 0.5 s: yaw under 0.02 rad/s **0.03–0.10 s** after the release (both classes), no overshoot the other way (0%), slip at most 3.8° (0.3 s full lock at 20 m/s). |
| D-A8 | **Gentle throttle is safe**: 5–20 m/s in a turn, gentle throttle doesn't step the rear out; full throttle with full lock still can (stock car) | Half lock and 0.3 throttle from 5–20 m/s: slip under 8°, both classes. Stock car, full throttle with 0.6–1 lock from 5 or 10 m/s for 4 s: past 15° (power oversteer). |

**Restated by prompt 16:** O4 (measured on the front straight; the old helper started in turn 4's exit and the stock car hit the wall ~54 m in, so its 54.0 m was the wall); R1's "late" driver (braking 10 m late for every corner instead of planning 30% more braking than the car has: the plan's braking is now capped by what the tyres take); W3 on the road courses (Fernhallow's open car out of the 1–3% band at 0.69%, #50; "gradual" measured against the same lap unworn, at most 1% more per lap); P5 on Brinecliff (10 of 12 cars stop, #59); A2 on Dustvale is a to-do (#47). The Dustvale best clean lap went from 14.72 to 14.86 s (T1: 13–17 s). Everything else (S1–S8, B1–B4, C1–C5, K1–K4, H-, D-, the other O-, W-, R-, P- and A-targets) passes unchanged.

## Keyboard steering targets (prompts 05 and 13)

Playtest 01: "I have to hold a key for quite long for the car to actually turn." Prompt 05 made the keys ramp quickly (full lock in 0.25 s) and limited how much the car can turn by speed instead. After playing the prompt 12 build the owner asked for more: "The handling should be more direct. It still feels like the longer you hold, the more you steer. Just set the steering to snap into an angle, so I can tap faster or slower to adjust my steering manually." Since prompt 13 keyboard steering **snaps**: a held key sets the steering to the snap angle in the step it goes down, and letting go returns it to straight in the step it comes up. Holding longer never steers harder; the player sets how much the car turns by how often and how long they tap. Tests: `client/src/input/handling-tap.test.ts` (K1–K3, C1) and `client/src/input/spin-catch.test.ts` (K4).

| # | Target | Test / current value |
|---|---|---|
| K1 | **Instant**: pressing a key sets the snap angle in the next physics step; releasing returns to straight in the next step | Through the real keyboard input (key events into `createKeyboardInput`): the step after a press steers the snap angle, every later step of the hold the same, the step after the release straight; switching keys goes straight to the other side; both keys held: straight. The car starts turning in the step of the press and has stopped turning (yaw rate under 0.01 rad/s) 0.25 s after the release, at 20, 45 and 75 m/s. |
| K2 | **Tapping holds the line**: a test driver tapping at a steady rhythm holds each lane through every turn on every oval, for both classes (road courses have no lanes and need braking: not tested, a playtest item since prompt 14), without wall contact. Holding the key continuously tightens the line toward the inside | The test driver taps **every 0.2 s** (five taps a second): at the start of each tap it presses the key for the share of the 0.2 s that the steering its line asks for is of the snap angle, in whole steps (asks for 0.5 of lock: down 0.1 s, up 0.1 s), and lets go until the next tap; the pedal keys pulse to match its pedals. Flat out on the big tracks, and on Dustvale at 90% of the speed where full lock just holds the line. Two laps in each lane of every track, both classes: lap 2 never more than **0.46–1.18 m** from the lane anywhere in a turn (the test allows 1.5 m; prompt 05's tap driver was allowed 2 m), no wall, no spin, slip at most 1.14° (S1), the key down 25–75% of the time in the turns at 3.6–5.0 taps a second. Lane error through turn 1 in the table below. Holding the key from 20% into turn 1's arc takes the car 1 m inside the lane in 0.23–0.32 s on Larkmoor, 0.45–0.65 s on the Proving Oval and 0.6–0.9 s on Brinecliff, and 0.5 m inside in 0.55–0.95 s on Dustvale (where it first drifts up to 0.22 m wide), slip under 1.5°. At the K2 pace full lock asks for **1.17×** the line's turn rate on Dustvale, **1.15–1.41×** on the Proving Oval and Brinecliff and **2.3–2.5×** on Larkmoor (the test asks for more than 1.05× everywhere): "a little more than the turn needs" holds on the tight tracks, while on Larkmoor's gentle turns a held key turns the car more than twice as hard as the line needs. |
| K3 | **Small taps are small**: a single 0.1 s tap at top speed on a straight moves the car sideways by roughly 0.5–1.5 m, with no wall contact and no slide beyond the S1 limit | Proving Oval front straight, from the middle at top speed: **0.77 m** (stock) and **0.86 m** (open) by the time the car has stopped turning (yaw rate under 0.01 rad/s, 0.15–0.2 s after the key goes up); slip at most 0.8°, no wall. The car keeps the new heading (3.4° stock, 3.6° open), so it drifts on at 4.4–5.4 m/s sideways until the player taps back: 2.2 m (stock) and 2.9 m (open) from the middle 0.5 s after the key went up, where prompt 05 measured K3. See the caveat below. |
| K4 | **Catching slides still works**: S4 and S7 still pass on keyboard (counter-steer taps catch slides up to about 25°), for both classes | S4: counter-steer taps every 0.1 s catch a 25° slide within 2 s at 50 and 70 m/s (28–32° measured, the same as raw input), stock and open; 35° spins. S7: two clean laps on the keys on every track, both classes; the S2 lift-off on Dustvale caught. |

K2's tap driver, lane error through turn 1 (spirals included) on lap 2, worst / mean, m:

| Track | Stock inside | Stock centre | Stock outside | Open inside | Open centre | Open outside |
|---|---|---|---|---|---|---|
| Dustvale Bowl | 0.62 / 0.32 | 0.67 / 0.33 | 0.70 / 0.38 | – | – | – |
| Brinecliff Speedway | 0.49 / 0.22 | 0.48 / 0.19 | 0.46 / 0.22 | 0.80 / 0.27 | 0.53 / 0.22 | 0.53 / 0.20 |
| Larkmoor Superspeedway | 0.78 / 0.46 | 0.80 / 0.46 | 0.79 / 0.46 | 1.02 / 0.58 | 0.98 / 0.54 | 0.96 / 0.58 |
| Proving Oval | 0.80 / 0.41 | 0.74 / 0.48 | 0.74 / 0.47 | 1.18 / 0.54 | 0.99 / 0.59 | 0.96 / 0.61 |

Prompt 05's targets, replaced in prompt 13: ~~K1 holding a key reaches the racing line's turn rate within 0.25 s~~, ~~K2 full lock asks for 1.1–1.4× the line's turn rate; light taps hold the lane within 2 m~~, ~~K3 a 0.15 s tap moves the car 1–2 m, a 0.5 s hold 3–5 m without the wall~~, ~~K4 releasing the key centres the steering within 0.2 s~~.

**Steering model.** Every device and the AI share the speed-sensitive maximum lock in the physics, `fullLockYawRate(params, speed)` in `shared/src/car/physics.ts`: the turn rate full lock asks for is `steeringRate / (1 + speed / steeringFalloffSpeed)` (1.6 rad/s halved by 45 m/s for the stock car), faded out below 5 m/s. At low speed full lock stays tight for recovering and turning around (≈1.1 rad/s at 20 m/s); at racing speed it asks for a little more than the tightest turns need, so a held key tightens the line and the same key turns the car less the faster it goes. Grip may allow less (asking for more scrubs speed). The keyboard (`client/src/input/steering.ts`) adds no smoothing of its own: a held key gives `KEYBOARD_STEERING.snapAngle` of full lock, at every speed. The gamepad stick is unchanged (no smoothing, response exponent 1.5); the D-pad is digital and snaps like the keys. The two-axle tyre model takes a moment to build the turn up after a snap (the yaw rate reaches most of full lock's rate in about 0.1 s at top speed) and to take it away after the release (about 0.2 s); nothing smooths it on top, and snapping at the limit causes no yaw kick (the K2 driver snaps full lock on and off at the limit on every track with the slip under 1.1°), so the tyre model did not need a change.

**The snap angle: full lock (1.0).** Prompt 13 asked to start from full lock and change it only if the targets need it; they don't, and nothing less works. On Dustvale full lock is what limits the speed (`steeringLimitSpeed`): at 95% of that speed (S7's pace) a held full lock only just holds the line. With a snap angle of 0.95 the K2 tap driver already runs 1.4–2.7 m wide there and touches the wall in the outside lane, at 0.9 it is 6 m wide; at 0.8 it cannot hold the Proving Oval's inside lane at top speed either (8.5 m wide). A smaller snap angle would not shrink taps much either: a 0.1 s tap moves the car 2.1 m (0.5 s after the key went up) at 0.9 against 2.2 m at 1.0, because full lock at top speed already sits at the tyres' peak slip, where the front force changes little with the angle.

**Caveat on K3 (open question #34).** Nothing straightens the car after a key is released: it keeps its new heading until the driver taps the other way. With snap steering every tap is a full-lock input for as long as the key is down, so even a 0.1 s tap turns the car 3.4° at top speed (4.4 m/s sideways), and a 0.15 s tap takes the open car from the middle into the wall within a second unless the player taps back. Short taps and taps back are how the keyboard is driven now. A short tap also costs more speed than the old ramp's (C1).

**Feel to check in playtests.** Whether tapping feels direct and controllable at top speed, or twitchy (K3 caveat); whether five taps a second is a comfortable rhythm for holding a lane; whether a held key on Larkmoor (2.3× what its turns need) dives into the apron too quickly; whether keyboard players lose noticeable speed to taps against gamepad players (C1).

## Drafting and contact (prompt 03)

Both are per car class, as named constants in `shared/src/car/stock.ts`. Code: `shared/src/car/draft.ts` and `shared/src/car/contact.ts`. Both are pure and deterministic and run inside every race step: drafts are computed from the current positions, then every car takes its physics step, then contact is resolved in a fixed order (car index), then the outer wall is applied again.

### Draft stats (stock class)

| Stat | Value | Meaning |
|---|---|---|
| `draftStrength` | 0.35 | Share of air drag removed right behind another car |
| `draftLength` | 28 m | How far behind the other car's rear the draft reaches (about 6 car lengths) |
| `draftHalfWidth` | 2.5 m | Half-width of the draft zone; a car a full lane over gets nothing |
| `draftLeadShare` | 0.15 | Share of that benefit the **lead** car of a close pair gets |
| `draftPackStrength` | 0.06 | Pack draft (prompt 09, #44): extra drag removed for a car in a close line of n cars, × (1 − 2/n): nothing for 2, a third for 3, half for 4, so each extra car helps a little less |
| `halfLength` | 2.3 m | Half the car's length (the draft zone starts at the rear; also used for contact) |

The draft fades smoothly (smoothstep) with distance and with sideways offset, and only works when both cars do at least 10 m/s and point the same way. Each car exposes its **draft amount** (0..1), shown in the HUD. Top speed is where drag balances the engine, so a drafting car's top speed rises to `topSpeed / √dragFactor` (about 81 m/s in a full draft). A car that leaves the draft faster than its normal top speed is not cut back at once: drag slows it down over the next seconds. A car on its own always uses drag factor 1, so **solo driving is bit-identical to prompt 02** (same golden hash, same handling bench).

### Contact stats (stock class)

| Stat | Value | Meaning |
|---|---|---|
| `contactRestitution` | 0.2 | Bounce of a bump (0 = speeds just even out, 1 = they swap) |
| `contactBumpLoss` | 0.15 | Each car loses this × the closing speed in a bump |
| `contactRubDrag` | 4 m/s² | Slowing of both cars while they touch side by side |
| `contactSpin` | 1 | Multiplier on the rigid-body yaw kick of an off-centre contact (S6) |

Cars are capsules (half-width 1 m, half-length 2.3 m). Overlapping pairs are pushed apart along the contact normal (up to four passes per step), closing speed is shared out with a little bounce and loss, and rubbing slows both cars. No damage or flips (damage stays an open question below). Since prompt 09 an off-centre hit gives a yaw kick (`contactSpin`), so a hit on the rear quarter can spin a car (S6). A rear hit gives the front car a small push and costs the hitting car speed; together they always lose a little. A car pushed towards the wall stays inside it. Every contact is recorded in the race state (`RaceState.contacts` for this step, `RaceCar.contacts` as a count).

### Drafting targets

`pnpm bench:handling` prints the draft table under the handling table. The runs use the bench test driver on the centre lane, flat out, plus simple gap-keeping and pull-out rules. In and before the turns it does not exceed 78 m/s (72 m/s before prompt 06; see the note below). Since prompt 06 the back straight is 280 m between the spiral entries; the draft runs are measured over the same 400 m as before, from the middle of one spiral to the middle of the next.

| # | Target | Test / current value |
|---|---|---|
| D1 | A close draft on the back straight closes a 1–2 car-length gap, and the car can pull alongside before the turn | From 1, 1.5 and 2 car lengths the drafting car closes up, pulls out, and its nose is **5.7–8.5 m past the lead car's tail** (alongside or slightly ahead; a car is 4.6 m long) when the lead car reaches the turn. Without drafting the gap stays at 4.6 / 6.9 / 9.2 m. |
| D2 | Pulling out late with a run completes a pass by the turn; without a run, staying behind is faster | Run from 2 car lengths, pulled out 206 m before the turn: leads by 1.1 m (centre to centre) at the turn and is still alongside mid-turn (its nose 3.4 m past the other car's tail). Before prompt 06 it still led mid-turn; now both cars are flat out at the same speed through the turn, so the passing car on the outside line loses a little ground there. The test asks for alongside mid-turn. A car 1 length back with no run that pulls out at once is 1.2 m behind at the turn; staying in the draft, 0.9 m. |
| D3 | A line of 2–3 drafting cars laps faster than a car alone; since prompt 09 (#44) each extra car adds a little less: 3 beat 2, 4 beat 3 by less | 23.208 s alone, 22.617 s for a line of 2 (−0.59 s), **22.392 s** for 3 (−0.82 s), **22.308 s** for 4 (−0.90 s), with no contact. |
| D4 | The solo handling targets still pass | Drafting does not change solo driving: a car on its own always uses drag factor 1. |

**Traffic and the turns.** In the draft a car reaches ~80 m/s, more than the inside lane holds (B4). The draft driver caps its turn speed at 78 m/s, which every lane holds. Before prompt 06 the turns were grip-limited even alone, a fixed lift overcooked a drafting car, and only a 72 m/s cap gained from the draft. A pull-out about 150 m before the turn gets alongside but not past: commit earlier or wait for the next straight.

## Road surfaces, camber and elevation (prompt 14)

Only on tracks with road data (road courses and street circuits); ovals take exactly the old paths and their golden hashes did not change. All in `shared/src/car/physics.ts` and `shared/src/track/road.ts`; the AI and the tools use the same functions.
- **Surfaces under the car** (`groundUnder`): the grip loss and drag of each surface strip under the car's width, as shares of the car's own grass values (`offTrackGripFactor`, `offTrackDrag`, `offTrackSpeedDrag`), so every class keeps its own grass feel: kerb 0.3 grip / 0.15 drag, grass 1 / 1, gravel 1.2 / 2.25 (4 until prompt 14 part 4: a car that stopped in a gravel trap could not drive out), paved 0 / 0 (`KERB_*`, `GRASS_*`, `GRAVEL_*` constants). A car with one side on the gravel gets a yaw pull to that side, like grass. `CarState.surface` reports `Kerb`, `Gravel` or `Runoff` (paved) as well as `Track` and `Grass`.
- **Camber both ways**: `availableGrip` takes an against-camber share; where the slope leans away from the turn (a right turn banked for a left, or off-camber) the grip falls by the difference between flat grip and `G·cos θ − g·sin θ`. Banking into the turn works as before.
- **Elevation**: gravity along the slope, `g × slope / √(1 + slope²)` taken off the drive force (uphill slows, downhill speeds up). No vertical load change and no airborne cars; the track check keeps crests gentle.
- **Barriers** on both sides use the wall rules unchanged, mirrored for the left side.
- **Kerb rumble** is visual only: the client shakes the camera lightly on a kerb, more with speed (`KERB_RUMBLE` in `client/src/main.ts`).
- `shared/src/track/road.test.ts`: kerb slower than track, grass slower than kerb, gravel slowest by far, a car stopped in the gravel drives out; a coasting car slows more uphill and less downhill than on the flat course; the mirror image of a course drives the mirror image of the same inputs.

## The open-wheel class: SRL Open (prompt 10)

`OPEN_CAR` in `shared/src/car/open.ts` uses the same two-axle tyre model as the stock car ([ADR 0010](../decisions/0010-two-axle-tyre-model.md)) plus **downforce**: extra grip that grows with the square of speed, `downforce × v²` (m/s² per (m/s)²), split between the axles by `downforceFront` and added on top of the normal load (so it does not change the load transfer). The draft's lower air pressure reduces it too (`× dragFactor`), and it is lost on grass. The stock car has `downforce: 0`, so its results are bit for bit what they were (its goldens did not change). The corner-speed formula with downforce is `v² = grip·R / (1 − D·R)` (`gripTurnSpeed`), used by the AI and the test driver.

The car class id is the series id, so a race's `carClass` of `"open"` means SRL Open. A track hosts SRL Open when its data has `openLaps` (see [tracks.md](tracks.md)); `resolveRaceConfig` refuses other combinations.

### Open-wheel constants

| Group | Value (stock car in brackets) |
|---|---|
| Size | 5.0 × 2.0 m, 0.97 m to the roll hoop (4.6 × 2.0 m); wheelbase 3.0 m, overhangs 0.75 / 1.25 m, wheel centres 0.82 / 0.78 m off the centreline, 0.70 m tyres 0.34 / 0.40 m wide |
| Pace | Top speed 86 m/s ≈ 310 km/h (75); acceleration 16 m/s² (12); brakes 50 m/s² (22 since prompt 16), brake grip 2.2× (1×), brake bias 0.76 front (0.74); engine braking 10 m/s² (8) |
| Grip and steering | Base grip 28 m/s² (26) + downforce 0.0012 × v², 45 % on the front axle; steering rate 1.8, falloff 52 m/s, max steer 30°; CG 54 % back from the front, load transfer 0.006, yaw inertia 2.2 |
| Draft | Strength 0.18 (0.35), length 20 m (28), half width 2 m, pack bonus 0.03 |
| Contact | Bump loss 0.35, rub drag 10, contact spin 1.5 (all costlier than the stock car's) |
| Grass | Top speed on grass 40 m/s |

### Open-wheel targets (O1–O8)

Checked by `shared/src/testing/open-wheel.test.ts`, the open-wheel AI tests (`tracks-ai-open-*.test.ts`), `client/src/input/spin-catch.test.ts` and `pnpm bench:handling open` / `pnpm bench:ai open`.

| # | Target | Result |
|---|---|---|
| O1 | Clearly faster lap (about 10–20 %) on its tracks | ✅ 12.8–13.8 % faster (prompt 12, with the cornering drag; 12.7–12.8 % before): Proving 20.39 s vs 23.65 s, Brinecliff 27.91 s vs 32.18 s, Larkmoor 46.23 s vs 53.02 s |
| O2 | Grip advantage grows with speed | ✅ grip vs stock 26.0 m/s²: 28.1 at 10 m/s (×1.08), 29.1 at 30 (×1.12), 31.0 at 50 (×1.19), 33.9 at 70 (×1.30), 36.9 at 86 (×1.42) |
| O3 | Holds the banking flat out in every lane on Brinecliff and Larkmoor | ✅ every lane flat at 86 m/s on all three tracks, the Proving Oval included (no lift needed; since prompt 12 the cornering drag may cost up to 8% through the turns, C5); slip at most 0.41° |
| O4 | Clearly shorter braking from top to half speed | ✅ 48.9 m vs 72.7 m since prompt 16 (on the front straight; the old 40.8 vs 54.0 m stopped the stock car at the wall) |
| O5 | Clearly smaller draft gain at the same gap | ✅ drag saved at 2 / 8 / 15 m: 17.1 / 9.4 / 0.7 % vs 34.1 / 24.8 / 7.5 % |
| O6 | Contact costs more; a rear-quarter hit spins it at a lower closing speed | ✅ a 10 m/s push costs both cars 5.42 m/s vs 2.21; spins from 15 m/s closing vs 20 |
| O7 | S1–S5, S7, S8 still hold | ✅ with one note: S2's catch needs `catchAfter(0.25, lift, 0.4)`, and the car is twitchier at other throttles; S5 allows a speed gain up to 1e-3; S7 by keyboard on all three tracks |
| O8 | A1–A6 hold in open-wheel races on each track | ✅ A2 asked for at least 5 overtakes per SRL Open race in prompt 10; since prompt 12's bolder passing both series ask for 10 again (#48 answered; 10-seed bench minimum 18 on Brinecliff and Larkmoor, 15 on the Proving Oval) |

## The GT class: SRL GT (prompt 17)

`shared/src/car/gt.ts`. Closed-roof GT race cars from **four invented makes**, each built from its own size (the numbers in [gt-proportions.md](../../assets/source/models/reference/gt-proportions.md), nothing else from the reference models), its **engine position** and its own balance-of-performance numbers. The class sits between the stock car and the open-wheel car: some downforce (less than the open car), strong and stable braking, a moderate draft, contact that costs more than in a stock car and less than in an open car. Same two-axle tyre model ([ADR 0010](../decisions/0010-two-axle-tyre-model.md#addendum-prompt-17-makes-within-a-class-and-the-engine-position)); the class id is `gt` for every make, and `CarParams.make` names the make.

### The four makes

| Set | Make (id) | Model | Engine | Length × width, m | Wheelbase, m | Character |
|---|---|---|---|---|---|---|
| A | **CFT Racing** (`cft`, the owner's name) | Kelvane | Front | 5.03 × 2.06 | 2.91 | Long and stable: top speed, fast corners, calm under braking |
| B | **Brennvik** (`brennvik`) | Fjell | Front | 4.74 × 2.08 | 2.63 | Compact and balanced: most mechanical grip, best in medium corners |
| C | **Ostvald** (`ostvald`) | Tarn | Rear | 4.79 × 2.06 | 2.50 | Best traction and braking, a lively rear that rotates on a lift |
| D | **Ilvane** (`ilvane`) | Sorrel | Mid | 4.51 × 2.04 | 2.67 | Agile: quickest off the line and quickest to change direction |

The names are made up and were checked against real car, motorsport and tuning brands; "CFT Racing" is one letter from a real team's name, kept as the owner's choice (open question #64, closed 2026-12-14: the name stays). Every body is an original design (part B). Heights, overhangs, wheel positions and tyres: `GT_DIMENSIONS`, recorded in the proportions file.

### Class values (every make)

| Group | Value (stock / open car in brackets) |
|---|---|
| Brakes | brake grip 1.5× the cornering grip (1 / 2.2); engine braking 9 m/s² (8 / 10) |
| Cornering | cornering drag 0.12 (0.15 / 0.1); steering rate 1.7, falloff 48 m/s (1.6 / 45, 1.8 / 52); max steer 30° |
| Draft | strength 0.26 (0.35 / 0.18), length 24 m (28 / 20), half width 2.3 m, pack bonus 0.045 |
| Contact | bump loss 0.22 (0.15 / 0.35), rub drag 6 m/s² (4 / 10), contact spin 1.2 (1 / 1.5) |
| Tyre wear | rate 4e-5 per make (5e-5 / 3e-5), braking and drive share 0.08 (0.1: the GT's ABS-like braking keeps the tyres from locking), left/right transfer 0.007 |
| Grass | top speed on grass 40 m/s |

### Engine position

Simple, in three places (`gtMakeParams`):

- **Where the weight sits** (`cgToFront`, the rear axle's share of the weight): front-engined 0.49, mid 0.57, rear 0.61. The rear-engined car's rear tyres carry the most load, so they put down the most drive (traction) and its brakes can use more of the rear.
- **How the car turns** (yaw inertia = a × b, the centre of mass to each axle, × 1.05 front, 0.85 mid, 1.2 rear): CFT Racing 2.22 m², Brennvik 1.82, Ostvald 1.78, Ilvane 1.49. The mid-engined car turns quickest.
- **How weight moves** (load transfer = 0.019 / wheelbase per m/s²): Ostvald 0.0076 (shortest wheelbase, most), Brennvik 0.0072, Ilvane 0.0071, CFT Racing 0.0065 (least). With the rear-heavy weight it makes Ostvald turn in hardest when the driver lifts.

Each make's brake bias is set from its weight under full braking, so the rear is the last axle to lock (0.70–0.78 front).

### Balance of performance

The one table of the makes' numbers is `GT_BALANCE` in `shared/src/car/gt.ts` (`pnpm bench:handling gt` prints it with every measure below). TODO(open-question #63): adjust after playtests.

| Make | Top speed | Acceleration | Brakes (bias) | Grip | Downforce (front share) | Rear grip bias |
|---|---|---|---|---|---|---|
| CFT Racing | 80.6 m/s (290 km/h) | 13.6 m/s² | 33 m/s² (0.76) | 27.2 m/s² | 0.0009 (0.44) | 1.05 |
| Brennvik | 79.9 m/s (288 km/h) | 13.6 | 33 (0.78) | 28.2 | 0.0006 (0.45) | 1.06 |
| Ostvald | 79.9 m/s (288 km/h) | 14.0 | 36 (0.70) | 27.9 | 0.0007 (0.36) | 1.06 |
| Ilvane | 79.8 m/s (287 km/h) | 14.4 | 33.5 (0.71) | 28.0 | 0.00062 (0.42) | 1.06 |

Where each is strongest: **CFT Racing** on the ovals (fastest on the Proving Oval and Brinecliff, and by a hair on Fernhallow Park) and in fast corners; **Brennvik** on the street circuit (Port Vellamy) and in medium corners; **Ostvald** under braking and out of slow corners; **Ilvane** off the line and out of hairpins. No make is fastest everywhere: on every track the four are within 0.9% of each other.

### GT targets (G1–G6)

Checked by `shared/src/testing/gt.test.ts` (G3, G4, the S-targets), `gt-balance-*.test.ts` (G1, G2), `driving-fixes.test.ts`, `cornering.test.ts` and `tyres.test.ts` (each with the four makes), and the client's `handling-tap.test.ts` and `spin-catch.test.ts` (keys and stick).

| # | Target | Result |
|---|---|---|
| G1 | Between the classes on Fernhallow Park and Brinecliff (and Copperbeck Ridge, part D: open 66.10 s, GT 67.05–67.55 s, stock 72.48 s) | ✅ best clean laps: Fernhallow **stock 68.07 s, GT 63.07–63.45 s, open 61.05 s** (GT 6.8–7.3% faster than stock, 3.3–3.9% slower than open); Brinecliff **stock 32.18 s, GT 29.82–30.03 s, open 27.92 s** (6.7–7.3% / 6.8–7.6%). Proving Oval: 23.63 / 21.80–21.92 / 20.38 s |
| G2 | On each GT track the four makes' best clean laps within about 1% | ✅ test limit 1.0%: Proving Oval 21.80 / 21.92 / 21.87 / 21.90 s (0.54%), Brinecliff 29.82 / 30.00 / 29.98 / 30.03 s (0.73%), Fernhallow Park 63.07 / 63.22 / 63.45 / 63.45 s (0.61%), Port Vellamy 67.52 / 66.93 / 67.15 / 67.13 s (0.87%), Copperbeck Ridge (part D) 67.05 / 67.38 / 67.10 / 67.55 s (0.75%) (CFT / Brennvik / Ostvald / Ilvane) |
| G3 | Each make fastest in at least one measured category | ✅ see the table below |
| G4 | Character from the layout | ✅ Ostvald has the best traction (0.78 of full throttle at 15 m/s using 80% of the grip, against 0.62–0.71) and turns hardest on a lift (22.2°/s gained within 1 s of lifting at 90% grip and 40 m/s; CFT 17.5, the others 20.5–20.8); CFT Racing is the most stable braking in a turn (rear slip grows 4.3° braking at 40% at 70% grip and 40 m/s; Ilvane 8.8°, Ostvald 11.8°, Brennvik 14.4°); Ilvane changes direction fastest (lock to opposite lock at 25 m/s: half its yaw rate back the other way in 0.134 s; 0.149–0.170 s) |
| G5 | S1–S8, K1–K4, D-A1–D-A8, C1–C5 and W1–W6 hold for every make, on keyboard and gamepad | ✅ with the restatements below. W3 (part C, with the GT lap choices): at 1× each make's longest race costs 1.1–2.0% of a lap on the Proving Oval (14 laps) and 1.0–1.3% on Fernhallow Park (5 laps), in the band; 0.3–0.6% on Brinecliff and 0–0.6% on Port Vellamy, at most 3% (open question #50); no axle past the cliff, no wall |
| G6 | The stock and open cars untouched | ✅ their constants and golden hashes did not change |

G3's categories (`shared/src/testing/gt-bench.ts`; best in bold):

| Category | CFT Racing | Brennvik | Ostvald | Ilvane |
|---|---|---|---|---|
| Top speed | **290.2 km/h** | 287.6 | 287.6 | 287.3 |
| 0–200 km/h | 5.42 s | 5.45 | 5.28 | **5.12** |
| 200–80 km/h | 36.7 m | 36.7 | **33.7** | 36.0 |
| Fast corner (flat, 150 m radius) | **247.2 km/h** | 245.4 | 246.2 | 245.0 |
| Medium corner (flat, 70 m radius) | 162.3 km/h | **163.4** | 163.1 | 163.0 |
| Hairpin exit (25 m hairpin, apex at 70 km/h to 200 m down the straight) | 5.92 s | 5.90 | 5.87 | **5.82** |

**Restated for the GT makes (G5):** S2's catch is a counter-steer after 0.25 s with 20% throttle (no throttle leaves Brennvik and Ilvane still sliding 8–12° after 5 s; the open car's catch uses 40%); W4's part lift is to 0.4 throttle (at 0.6 CFT Racing on worn rears slides to 39° without spinning, 6.5° on fresh ones); D-A7 allows 4.5° of slip where the rear axle is more than 1.45 m behind the centre of mass (CFT Racing's 2.91 m wheelbase: 4.2° of geometric slip in a full-lock turn at 20 m/s, no slide); C2 for the GT makes asks for a loss smaller than the stock car's in every lane (they lose about as much as the open car: 3.1–3.2% on the Proving Oval's inside lane against 3.3%). S5's spins from 60° end below walking pace in 6.6 s (CFT Racing) to 7.8 s (Ilvane); with a rear grip bias over 1.06 CFT Racing and Brennvik caught their own spins and rolled on, so their bias is 1.05 and 1.06. W3's slide limit on road courses (wear may add 4.5° to the unworn car's largest slide) is 15° for the mid- and rear-engined Ilvane and Ostvald: on rears about 15% worn by lap 5 they step out 9–12° on the throttle out of Fernhallow Park's hairpin and are caught (open question #66). Everything else passes unchanged for every make: S1 (flat out in every lane of the Proving Oval and Brinecliff, under 1.5°), S3, S4 (25° caught, 35° spins at 50 and 75 m/s; keys and stick on both GT ovals), S6 (a rear-quarter hit spins every make, a straight push and a bump-draft tap do not; a 10 m/s push costs a GT pair more than a stock pair and less than an open pair), S7 (two clean laps on the keys on all four GT tracks), S8, K1–K4, D-A1–D-A8 (stopping distances between the two other classes), C1, C3, C4, W1, W2 and W5–W6.

## 3D model (prompt 04)

The stock car model (`assets/export/models/car_stock_01.glb`, built by `assets/source/models/car_stock_01.py`, see [ADR 0008](../decisions/0008-script-generated-gltf-models.md)) is an original, generic stock-car shape: no real car's body lines, badges or brand. It is exactly **4.6 × 2.0 m** like `STOCK_CAR` in `shared/` (the mirrors reach the full width, the splitter and spoiler the full length); a unit test checks this.

Prompt 07 reworked it to the design language's shape rules (chamfered body edges, real proportions, printed headlights and grille as decals) and the cel-shaded look.

| | Detailed level (near) | Far level |
|---|---|---|
| Triangles | 6,346 | 1,152 |
| Parts | Shaped body with wheel arches and side skirts, greenhouse with an open driver window, cockpit with a driver (helmet, visor, suit, window net), splitter, air dam, spoiler, mirrors, roof fins, side exhaust, tow straps, headlight and tail-light stickers | Body, glass and wheels |
| Wheels | Tyre (lathed, sidewall marking) and rim (5 spokes, hub, nut) as separate parts | Simple cylinder and disc |

- **Liveries** are painted at runtime from 12 palette schemes (main colour, second colour for the swoosh, rocker band and spoiler, number colour), with decals from one atlas drawn in code: race numbers on the doors and roof, hood and side sponsors, contingency stickers, series badges, windscreen banner, nose and tail stickers, tyre lettering. The player's car is the only yellow one and wears **00**, so it is the easiest to spot. Since prompt 21 part B the player can repaint it in the garage (paint, livery pattern, number style, helmet, sponsor decals); it then keeps a yellow **00** plate on the roof (stock, GT) or rear wing (open), and no AI car wears its main colour. AI numbers the atlas does not hold (championship rivals past 15) are drawn into a free number cell for the race; before, they showed as 00. All sponsors are made up. Details: [design-language.md](../art-and-audio/design-language.md#liveries).
- **Motion is visual only** and derived from the drawn poses (`client/src/render/car-motion.ts`): all wheels spin with speed, the front wheels steer by the angle that matches how fast the direction of travel turns (since prompt 09, so a spinning car does not wave its wheels with the spin), the body rolls to the outside of a turn and pitches under acceleration and braking, and the brake lights glow when the car slows by more than 12 m/s². Since prompt 16 each axle's wheels roll from the ground speed and the tyres' slip (they stop when locked and spin up under wheelspin; D-A2) and the brake lights follow the brake pressure. Nothing feeds back into the physics.
- **Level of detail:** cars further than 45 m (High) or 16 m (Low) use the far level; the player's car always uses the detailed one.

### The open-wheel model (prompt 10)

`assets/export/models/car_open_01.glb`, built by `assets/source/models/car_open_01.py`, is an original open-wheel design: a lofted tub with an open cockpit and a visible helmet, sidepods, an engine cover with an airbox behind a low roll hoop (no other cockpit protection, the owner's choice), a floor and diffuser, a front wing with a flap and endplates, a two-element rear wing on a pylon, mirrors, suspension arms and a rain light. Its size is read from the shared constants (a unit test checks the length, width, height and every wheel position).

| | Detailed level (near) | Far level |
|---|---|---|
| Triangles | 5,496 | 1,038 |
| Wheels | Front and rear tyres of their own widths, deep rims with a centre-lock nut, sidewall lettering | Simple tyre and disc |

Render cost on Larkmoor with 12 cars (software rendering in the test browser, `tests/e2e/frame-time.mjs --series open`): Low 63 draw calls / 269k triangles (stock 64 / 273k), High 99 / 608k (stock 114 / 654k); the open car is no more expensive than the stock car.

Liveries come from 12 SRL Open schemes (the player still in yellow, wearing 00): the main colour on the body, the second colour on the wings, nose tip and helmet. Decal slots: the number on the nose, the engine cover sides and the rear wing (it reads from the chase camera), sponsors on the sidepods, the rear-wing endplates and the front wing, the SRL Open badge on the nose sides, tyre lettering.

### The GT models (prompt 17)

`assets/source/models/car_gt_01.py` builds the four SRL GT makes from one parametric body with four styles, one file per make (`car_gt_<make>_01.glb`). Each is an original design built from its make's size in `shared/` (`GT_DIMENSIONS`): a unit test per make checks the length, width, wing height, roof height and every wheel position against the physics, and the renderer's drawn shape (`CAR_SHAPES["gt:<make>"]`) against the same numbers. Each make's look (silhouette, nose, lamps, side vents, wing, tail lamps) is in [design-language.md](../art-and-audio/design-language.md#srl-gt-makes-prompt-17).

| | CFT Racing | Brennvik | Ostvald | Ilvane |
|---|---|---|---|---|
| Triangles near / far | 6,564 / 1,334 | 6,534 / 1,328 | 6,492 / 1,306 | 6,478 / 1,356 |
| File | 243 kB | 240 kB | 237 kB | 238 kB |

The near level has open side windows with the driver's helmet behind them; the far level glazes them. In a race each car is drawn with its own make's model, decals and size (one car kit per make, built on first use).

## Upgrades – Draft

- **Outside ranked:** cars can be upgraded with currency in a few steps per stat (e.g. 5 levels each).
- **In ranked:** all cars in a class use **fixed, equal stats** ("spec" mode). Upgrades never give a ranked advantage (design pillar 3).
- Performance tuning (gearing, downforce) — open question; keep simple for M1.

## Cosmetics

Paint, liveries, numbers, decals, rims, underglow, exhaust/trail effects, horn. Cosmetics never change stats. See [economy.md](economy.md).

## Questions this doc must answer

- How many cars at launch? (**Draft:** 1 for M1, 3–6 for web release.)
- Do cars within a class differ at all, or only visually? (**SRL GT, prompt 17:** four makes with their own stats, balanced to within about 1% a lap; the stock and open classes have one car each.)
- Is there damage? Visual only, or does it affect performance?

## Open questions

- Upgrades: per car or per class?
- Spec stats in ranked: fixed per class, or one fixed car per season?
- Damage model: none / visual / light performance effect.
