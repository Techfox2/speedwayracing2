# Cars

> **Status: Draft.** All car designs are original. No real manufacturer names, logos or recognisable body shapes from other games.

## Car classes – Draft

| Class | Feel | Top speed | Grip | Unlock |
|---|---|---|---|---|
| Rookie | Forgiving, slower | Low | High | Start |
| Stock | All-rounder, the "main" class | Medium | Medium | Early levels |
| Super | Fast, heavier draft effect | High | Medium | Mid levels |
| Open-wheel (SRL Open, built in prompt 10) | Very fast, light, sharp | Very high | High aero, grip grows with speed | In the game |

Ranked queues are **per class** (or one fixed class per season) so cars in a race are comparable.

## Series (SRL)

The races belong to a made-up league, the **Simulated Racing League (SRL)**, with two series. Each series is a car class with its own look ([design-language.md](../art-and-audio/design-language.md#the-two-series)). Names are placeholders; SRL is not the game's name.

| Series | Car class | Status |
|---|---|---|
| **SRL Stock** (SRL Stock Series) | The stock car (`stock` in `shared/`): heavy, wide, drafting and contact matter | In the game |
| **SRL Open** (SRL Open-Wheel Series) | The open-wheel car (`open` in `shared/`): 5 m long, open cockpit, grip-focused, downforce ([proportions](../../assets/source/models/reference/open-wheel-proportions.md)) | In the game since prompt 10 (Proving Oval, Brinecliff, Larkmoor) |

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

## Handling targets (prompts 02, 06, 09 and 12)

The stock car is tuned against measurable targets. Each one is an automated test that uses the handling benchmark (`shared/src/testing/handling.test.ts`) or the spin scenarios (`shared/src/testing/spin-bench.ts`), except the keyboard steering targets K1–K4 and the keyboard and gamepad parts of S4 and S7, which are client tests because input smoothing lives in the client (`client/src/input/handling-tap.test.ts`, `client/src/input/spin-catch.test.ts`). `pnpm bench:handling` prints the benchmark table and `pnpm trace:turn` prints a turn-1 trace (speed, needed vs available grip, slip angle and distance from the lane every 10 m). The benchmark driver is a test tool, not game AI: it steers by geometric pure pursuit, which holds a lane exactly in a steady turn.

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
| S4 | **Point of no return 25–35°**: slides below it are caught with counter-steer, beyond it they spin, on keyboard and gamepad too | Raw input, at 50 and 70 m/s on the Proving Oval and Dustvale: a **25°** slide is caught, **35°** spins (at 30 m/s up to 40° is catchable). Through the key ramp and the stick curve (client test): a 20° slide is under 2° within 2 s on both devices; 35° spins on both. The mechanical lock (`maxSteerAngle` 30°) is what sets the point of no return. |
| S5 | **Spins end sensibly**: speed falls steadily to below walking pace within a few seconds, never rising, never crossing the outside wall | From 40°, 60° and 90° slides with no input: below 1.5 m/s in **4.4–4.8 s** from 54 m/s (Dustvale) and **5.5–6.8 s** from 75 m/s (every big track); speed never rises from one step to the next; no wall contact. The tests allow 6 s and 8 s. |
| S6 | **Contact spins**: a rear-quarter hit above a closing speed spins the hit car; a straight push at the same speed doesn't | Back straight at 50 m/s, the hit car not correcting: a hit on the rear quarter (1.2 m off centre) at **22 m/s** closing speed spins it (20 m/s until prompt 12: the cornering drag of the sliding tyres slows the slide a little, so 20 m/s now gives a ~44° slide; 15 m/s: a ~20° slide); a straight push at 20 m/s leaves it under 1°; a 5 m/s bump-drafting tap on the quarter stays under 5°. Contact gives a yaw kick (`contactSpin` 1 × lever arm × impulse / yaw inertia). |
| S7 | **Keyboard can drive cleanly**: a keyboard-only driver through the real key ramp laps every track clean without spinning, and catches the S2 slide | Client test: two laps on each track (Dustvale at 95% of the grip, the others flat out), no spin, no wall, slip under 3°; the S2 lift-off on Dustvale caught with the keys after 0.25 s. |
| S8 | **Grass and apron**: two wheels off at racing speed for a second unsettles the car; straightening up recovers without a spin | Back straight, half the car on the grass for 1 s flat out: a yaw disturbance (0.10 rad/s at 60 m/s, 0.43 at 75) and 6.8–8 m/s lost against the track; at 75 m/s the car is already sliding ~10°. Counter-steering from then on (half throttle) catches it every time. Steering hard back onto the track at 70+ m/s instead spins it: rejoin gently. |

The keyboard ramp and the gamepad curve did not need changing: both catch S4's slides and S7's lift-off (the ramp reaches full counter-lock in 0.25 s).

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

Checked by `shared/src/testing/cornering.test.ts` (the bench is `shared/src/testing/corner-bench.ts`; `pnpm bench:handling` prints the table) and, for C1 through the real key ramp, `client/src/input/handling-tap.test.ts`. "Loss" is the drop from the turn-entry speed to the slowest point, as a share of top speed, flat out from top speed with the test driver.

| # | Target | Test / current value |
|---|---|---|
| C1 | A **0.15 s keyboard tap** at top speed on a straight costs less than **0.5 km/h** | Through the client's key ramp (4/s up, 7/s back): **0.15 km/h**, measured 1.15 s after the tap against no keys. |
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
- **Race setting**: `tyreWear` in the race config multiplies all wear (default **1**, 0 = no wear, up to 10; `resolveRaceConfig` checks it). At 1× a normal driver loses a little time by the end of the longest race and never needs a stop; **3×** is for testing the cliff. Whether players can change it in the menu is open question #49.
- **Fresh set**: `fitFreshTyres(state)` puts on four new tyres (exactly `FRESH_TYRES`); it is all a future pit stop has to do to the car.
- **AI**: the drivers plan corner speeds with `carWearGrip` (the lower axle's wear grip), so they lift a little more on worn tyres instead of sliding.
- **HUD**: a tyre panel with the four tyres and the worst tyre's life (T / gamepad X hides it, see [controls.md](controls.md)) and the wear of each tyre on the F3 overlay.

| Constant | Stock car | Open car |
|---|---|---|
| `tyreWearRate` (per unit of tyre power × s) | 5e-5 | 3e-5 |
| `tyreWearLongitudinal` | 0.1 | 0.1 |
| `tyreLateralTransfer` (per m/s²) | 0.008 | 0.006 |
| `tyreWearGripLoss` | 0.4 | 0.4 |
| `tyreWearCliff` | 0.7 | 0.7 |
| `tyreWearCliffLoss` | 0.25 | 0.25 |

Checked by `shared/src/testing/tyres.test.ts`; `pnpm bench:tyres` prints lap-by-lap wear for every track and class at 1× and 3×, smooth and rough (the bench is `shared/src/testing/tyre-bench.ts`). "Lap cost" is the last lap against the first flying lap.

| # | Target | Test / current value |
|---|---|---|
| W1 | Driving style matters: sawing wears clearly more than smooth driving (at least 10% more), and a slide wears far faster than a turn at the limit | Mean wear after the longest race at 1×: Proving 43% rough vs 38% smooth, Brinecliff 35% vs 25%. Larkmoor 13% vs 4% (Dustvale is left out: the rough test driver lifts there and wears less). A 20° slide for 1 s at the Proving Oval apex wears more than **5×** a second at the limit flat out. |
| W2 | The right side wears faster on every oval, for both classes: FR over FL, RR over RL | Proving, 10 laps at 1×: FL / FR / RL / RR 20 / 63 / 17 / 51%. Brinecliff 12 / 38 / 14 / 38% (the rears nearly even on the tri-oval's kinks). |
| W3 | Wear costs time gradually: about **1–3%** lap time by the end of the longest race at 1×, a little more every lap, no stop needed | **Proving Oval (stock, 10 laps): 1.8%** (24.05 → 24.48 s), no lap more than 0.5% slower than the one before. Open car on the Proving Oval (15 laps) 1.3%. **Shortfall**: on the other tracks the cost at 1× is under 1%: Brinecliff 0.4% (stock) / 0.2% (open), Larkmoor 0.0% (its gentle turns hardly work the tyres), Dustvale reads −1.7% (the test driver's lap gets faster as its plan settles; the wear is real, 82% grip left on the worst axle). The test asks every track for at most 3%, no axle past the cliff and no wall. A per-track wear rate would fix it; that is a design choice, open question #50. |
| W4 | The cliff: gentle up to 70% wear, steep after; at 3× laps slow far faster once a tyre passes it; worn rears oversteer more easily | The grip curve loses 28% at the cliff and 65% at full wear. Proving at 3×: 24.13 → 30.03 s over 10 laps, each lap past the cliff costing over 3× a lap before it. A part lift (throttle to 0.6) mid-turn spins a car on worn rears (80%, fronts 48%) and only twitches one on fresh tyres. |
| W5 | A fresh set restores full grip exactly, and the car then drives bit for bit like one that never wore | `fitFreshTyres` gives `FRESH_TYRES`; the following steps match a never-worn car's exactly. |
| W6 | Deterministic: wear is in the hashed state, a race replays to the same wear and hashes, and `tyreWear` scales it (0 = none) and is validated | Tests. |

Measured in the game (the e2e autopilot, 12 cars on the Proving Oval, 10 laps at 1×): the autopilot (it drives harder than the test driver) reached FL 23 / FR 77 / RL 17 / RR 51% on the last lap: the front-right just past the cliff, the front axle at 80% grip, laps 23.7 → 24.4 s (2.7%). An AI's tyres cost it about 1.4% (Medium) to 3.3% (Easy, it slides more) per lap by the end of a 15-lap open-wheel race on the Proving Oval.

## Keyboard steering targets (prompt 05)

Playtest 01: "I have to hold a key for quite long for the car to actually turn." The old design ramped the keys slowly at speed (full lock took 1 s at top speed) so a tap would not swerve (H3). Prompt 05 changed the approach: **steering responds quickly, and how much the car can turn is limited by speed** instead of by a slow ramp. Tests: `client/src/input/handling-tap.test.ts`.

| # | Target | Test / current value |
|---|---|---|
| K1 | Holding a steering key from straight reaches the turn rate the racing line needs within **0.25 s**, at any speed | Measured in turn 1 at 20–75 m/s against speed ÷ 150 m: reached in 0.03 s (20 m/s) to 0.22 s (75 m/s). |
| K2 | Holding full keyboard lock through the turns at racing speed tightens toward the inside, and a driver can hold the line with light taps, not by sawing (since prompt 09 the tap driver must stay within **2 m** of its lane, was 1.5 m: the yaw rate now builds and dies with the tyres, so on/off taps swing a little further) | Full lock asks for **1.15–1.25×** the racing line's turn rate at racing speed, which since prompt 06 is top speed on every lane (75 m/s; before, 67–72 m/s gave 1.35–1.37×). The test's lower bound went from 1.2 to **1.1** for that reason; the steering itself is unchanged. A key-only driver arriving at 75 m/s, flat out, stays within 0.1–0.3 m of the inside, centre and outside lanes through the constant-radius part of turn 1, with the key down ~67–68% of the time and never pressing right. Held full lock drifts gently inside (1.7–4.0 m in 1 s), never wide, slip at most 1.4°. |
| K3 | A **0.15 s tap** at top speed moves the car sideways ~1–2 m; a **0.5 s** hold moves it about one lane (3–5 m) and doesn't reach the wall from the middle | Tap: **1.8 m**, measured 0.5 s after the key goes up. Hold: **4.6 m** when the steering is back at centre (0.65 s after the key went down), no wall contact. See the caveat below. (1.7 m and 4.5 m before prompt 06's smaller slip cap.) |
| K4 | Releasing the key returns the steering to centre within about **0.2 s** | 0.14 s from full lock; 0.2 s after the steering is centred the yaw rate is under 0.01 rad/s (restated in prompt 09: the tyres take the yaw rate away instead of it ending at once). |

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

## The open-wheel class: SRL Open (prompt 10)

`OPEN_CAR` in `shared/src/car/open.ts` uses the same two-axle tyre model as the stock car ([ADR 0010](../decisions/0010-two-axle-tyre-model.md)) plus **downforce**: extra grip that grows with the square of speed, `downforce × v²` (m/s² per (m/s)²), split between the axles by `downforceFront` and added on top of the normal load (so it does not change the load transfer). The draft's lower air pressure reduces it too (`× dragFactor`), and it is lost on grass. The stock car has `downforce: 0`, so its results are bit for bit what they were (its goldens did not change). The corner-speed formula with downforce is `v² = grip·R / (1 − D·R)` (`gripTurnSpeed`), used by the AI and the test driver.

The car class id is the series id, so a race's `carClass` of `"open"` means SRL Open. A track hosts SRL Open when its data has `openLaps` (see [tracks.md](tracks.md)); `resolveRaceConfig` refuses other combinations.

### Open-wheel constants

| Group | Value (stock car in brackets) |
|---|---|
| Size | 5.0 × 2.0 m, 0.97 m to the roll hoop (4.6 × 2.0 m); wheelbase 3.0 m, overhangs 0.75 / 1.25 m, wheel centres 0.82 / 0.78 m off the centreline, 0.70 m tyres 0.34 / 0.40 m wide |
| Pace | Top speed 86 m/s ≈ 310 km/h (75); acceleration 16 m/s² (12); brakes 50 m/s² (25); engine braking 10 m/s² (8) |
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
| O4 | Clearly shorter braking from top to half speed | ✅ 40.8 m vs 54.0 m |
| O5 | Clearly smaller draft gain at the same gap | ✅ drag saved at 2 / 8 / 15 m: 17.1 / 9.4 / 0.7 % vs 34.1 / 24.8 / 7.5 % |
| O6 | Contact costs more; a rear-quarter hit spins it at a lower closing speed | ✅ a 10 m/s push costs both cars 5.42 m/s vs 2.21; spins from 15 m/s closing vs 20 |
| O7 | S1–S5, S7, S8 still hold | ✅ with one note: S2's catch needs `catchAfter(0.25, lift, 0.4)`, and the car is twitchier at other throttles; S5 allows a speed gain up to 1e-3; S7 by keyboard on all three tracks |
| O8 | A1–A6 hold in open-wheel races on each track | ✅ A2 asked for at least 5 overtakes per SRL Open race in prompt 10; since prompt 12's bolder passing both series ask for 10 again (#48 answered; 10-seed bench minimum 18 on Brinecliff and Larkmoor, 15 on the Proving Oval) |

## 3D model (prompt 04)

The stock car model (`assets/export/models/car_stock_01.glb`, built by `assets/source/models/car_stock_01.py`, see [ADR 0008](../decisions/0008-script-generated-gltf-models.md)) is an original, generic stock-car shape: no real car's body lines, badges or brand. It is exactly **4.6 × 2.0 m** like `STOCK_CAR` in `shared/` (the mirrors reach the full width, the splitter and spoiler the full length); a unit test checks this.

Prompt 07 reworked it to the design language's shape rules (chamfered body edges, real proportions, printed headlights and grille as decals) and the cel-shaded look.

| | Detailed level (near) | Far level |
|---|---|---|
| Triangles | 6,346 | 1,152 |
| Parts | Shaped body with wheel arches and side skirts, greenhouse with an open driver window, cockpit with a driver (helmet, visor, suit, window net), splitter, air dam, spoiler, mirrors, roof fins, side exhaust, tow straps, headlight and tail-light stickers | Body, glass and wheels |
| Wheels | Tyre (lathed, sidewall marking) and rim (5 spokes, hub, nut) as separate parts | Simple cylinder and disc |

- **Liveries** are painted at runtime from 12 palette schemes (main colour, second colour for the swoosh, rocker band and spoiler, number colour), with decals from one atlas drawn in code: race numbers on the doors and roof, hood and side sponsors, contingency stickers, series badges, windscreen banner, nose and tail stickers, tyre lettering. The player's car is the only yellow one and wears **00**, so it is the easiest to spot. All sponsors are made up. Details: [design-language.md](../art-and-audio/design-language.md#liveries).
- **Motion is visual only** and derived from the drawn poses (`client/src/render/car-motion.ts`): all wheels spin with speed, the front wheels steer by the angle that matches how fast the direction of travel turns (since prompt 09, so a spinning car does not wave its wheels with the spin), the body rolls to the outside of a turn and pitches under acceleration and braking, and the brake lights glow when the car slows by more than 12 m/s². Nothing feeds back into the physics.
- **Level of detail:** cars further than 45 m (High) or 16 m (Low) use the far level; the player's car always uses the detailed one.

### The open-wheel model (prompt 10)

`assets/export/models/car_open_01.glb`, built by `assets/source/models/car_open_01.py`, is an original open-wheel design: a lofted tub with an open cockpit and a visible helmet, sidepods, an engine cover with an airbox behind a low roll hoop (no other cockpit protection, the owner's choice), a floor and diffuser, a front wing with a flap and endplates, a two-element rear wing on a pylon, mirrors, suspension arms and a rain light. Its size is read from the shared constants (a unit test checks the length, width, height and every wheel position).

| | Detailed level (near) | Far level |
|---|---|---|
| Triangles | 5,496 | 1,038 |
| Wheels | Front and rear tyres of their own widths, deep rims with a centre-lock nut, sidewall lettering | Simple tyre and disc |

Render cost on Larkmoor with 12 cars (software rendering in the test browser, `tests/e2e/frame-time.mjs --series open`): Low 63 draw calls / 269k triangles (stock 64 / 273k), High 99 / 608k (stock 114 / 654k); the open car is no more expensive than the stock car.

Liveries come from 12 SRL Open schemes (the player still in yellow, wearing 00): the main colour on the body, the second colour on the wings, nose tip and helmet. Decal slots: the number on the nose, the engine cover sides and the rear wing (it reads from the chase camera), sponsors on the sidepods, the rear-wing endplates and the front wing, the SRL Open badge on the nose sides, tyre lettering.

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
