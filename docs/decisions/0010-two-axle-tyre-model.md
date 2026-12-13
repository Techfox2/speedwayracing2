# 0010 – Two-axle tyre model with oversteer

- **Status:** Accepted
- **Date:** 2026-12-09
- **Deciders:** project owner (prompt 09), implemented by an AI session
- **Related:** [ADR 0003](0003-custom-physics-in-shared.md) (custom physics in `shared/`), [cars.md](../game-design/cars.md) (targets S1–S8, model and constants), [playtest 01](../playtests/2026-12-08-playtest-01.md), open questions #42–#46

## Context

The owner, after playtest 01: "Right now it is impossible to spin out. The physics for the car's handling still need work." Since prompt 06 the physics limited the yaw rate to what the grip could follow and capped the slip angle at 3°, so past the limit the car always understeered with nose and path together (target B5). It could never oversteer, slide sideways or spin, and contact could only push.

The replacement must keep everything ADR 0003 asks for: pure, deterministic, all maths through `shared/src/math/`, cheap enough to run 12 cars at 60 Hz in the browser and on the server, few readable constants, and the car as planted as before within the limit (B1–B4, S1).

## Options considered

### Option A – keep the yaw limit, add a scripted "loose" state
When a trigger fires (lift at the limit, brake in a turn, a hit), switch to a separate slide state with its own rules until the car straightens or spins.
- Pros: small change; existing targets keep their numbers exactly.
- Cons: the triggers are arbitrary and hard to make feel fair; the car can't be partly loose; catching a slide is a scripted check, not driving; two models to tune and keep consistent with the AI.

### Option B – two-axle ("bicycle") model with a peaked grip curve
Yaw rate becomes state. Each axle has a slip angle and a grip curve that rises to a peak and falls a little beyond it; load moves to the front under braking or lifting; rear drive uses up rear grip.
- Pros: lift-off and braking oversteer, power oversteer, caught slides, contact spins and the point of no return all come from one set of rules; the AI and tools can ask the same helpers; still only a handful of constants.
- Cons: every golden hash and many measured values change; tuning for "planted within the limit" needs care (rear grip bias, slip-dependent caster); a substep loop costs a little CPU.

### Option C – full tyre model (Pacejka curves, four wheels, suspension)
- Pros: realistic.
- Cons: dozens of parameters, hard to make deterministic across platforms and cheap on the server, and arcade feel is the target, not realism.

## Decision

Option B. `stepCar` integrates a two-axle model in 4 substeps per step: forward speed, sideways speed and yaw rate as state; axle slip angles; `tyreGrip` rising to `tyrePeakSlip` (1.5°) and falling to `tyreSlideGrip` (75%); `rearGripBias` (1.06) so the steady limit understeers; `loadTransfer` (0.008 per m/s²); a friction circle for rear drive above `tractionSpeed`; front wheels that follow a rear slide (caster) up to `maxSteerAngle` (30°), which sets the point of no return; tyre forces limited so an axle never overshoots within a substep; and a yaw kick on contact (`contactSpin`). `slideYawFactor`, `maxSlipAngle`, `slideDrag` and `understeerScrub` are removed. Details and values: [cars.md](../game-design/cars.md#tyre-model-prompt-09-adr-0010).

## Consequences

- Within the limit the car is as planted as before (clean laps under 1.5° of slip); at the limit lifting, braking, hard throttle at low speed and rear-quarter hits can spin it; slides below about 25–35° can be caught on every input device (targets S1–S8).
- The AI needed new rules to stay as clean as before: pedals eased to `maxTurnDecel` (`limitDecel`), a speed planner that brakes before turning in, throttle by feel when the rear slides, no bump-drafting in the first 45 s, and creeping round a stopped car (see [ai-opponents.md](../game-design/ai-opponents.md)).
- All golden hashes changed (solo, multi-car, and the three SRL tracks); old replays no longer match (there are none stored).
- Riding the wall is never faster than a clean lap (H9, #42), and the pack draft makes a line of 3 faster than 2 (#44), both folded in because the hashes changed anyway.
- Ranked will need a decision on driving assists (open question #46); the tyre constants are game rules and stay in `shared/`, re-checked on the server.

### Addendum (prompt 10): downforce and per-class parameters

The model is shared by every car class; a class is a `CarParams` record (`CAR_CLASSES` in `shared/src/race/config.ts`, id = series id). Prompt 10 added the open-wheel class and one new term, **downforce**: `downforceGrip = downforce × v² × dragFactor` (none on grass), split front/rear by `downforceFront` and added to each axle's grip after the load transfer, so the tyre curve, the friction circle and the yaw response are unchanged. The steady corner speed becomes `v² = grip·R / (1 − D·R)` (`gripTurnSpeed`). The stock car has `downforce: 0`, so its simulation is bit-identical and its golden hashes did not change; the open car has its own goldens (`shared/src/track/open-golden.test.ts`). Like every physics constant, the per-class values are game rules: they stay in `shared/` and the server re-checks them. No new ADR: this extends the decision above rather than replacing it.

### Addendum (prompt 12): cornering drag and tyre wear

Two additions inside the same model, after playtest 02 ("Maybe the speed could drop while steering"; "Can it also include tyre usage, so this can turn into pit stops later on"):

- **Cornering drag.** Until now a tyre within its grip cost no speed. Now each axle loses forward speed by `cornerDrag × |sideways force| × min(1, slip / peak slip)²` per substep, against its direction of travel (`withTyreDrag`), with the slide scrub on top past the peak. Quadratic in the slip: a keyboard correction on a straight costs ~0.15 km/h (C1), a turn at the limit 3.5–6.4% of top speed on the Proving Oval and Brinecliff (C2). Per class: stock 0.15, open 0.1 (C5). Restated with it: B1 (up to 8% lost through the turn), B2's entry margin (0.15°), B4 (83 m/s), S6 (22 m/s), the open car's S3 catch (0.25 s).
- **Tyre wear.** Four wear values in `CarState.tyreWear`, hashed and replayed. Each axle's tyre work (cornering drag, scrub and a share of the braking and drive force, × speed) adds wear, split left/right by a lateral load-transfer rule; each axle's grip is scaled by its two tyres' average wear on a gentle line with a cliff (`wearGripFactor`, `shared/src/car/tyres.ts`). A race setting `tyreWear` scales it (default 1). `fitFreshTyres` is the hook for pit stops.

Both are pure, deterministic and all maths goes through `shared/src/math`; the constants are game rules in `shared/` (`STOCK_CAR`, `OPEN_CAR`) and the race's `tyreWear` is validated by `resolveRaceConfig`, so the server can re-check results. Every golden hash changed (solo hashes through the drag and the wear, race hashes also through the AI's passing changes); old replays no longer match. No new ADR: this extends the tyre model rather than replacing it. Targets and values: [cars.md](../game-design/cars.md#cornering-drag-prompt-12-c1c5) (C1–C5, W1–W6).

### Addendum (prompt 16): brakes, reverse and wheel slip

After playtest 03 ("When sliding and pressing brakes, the wheels spin backwards. Handling at mid to slow speeds feels weird, and braking is also weird"). The cause of the first part was confirmed: "stopped" meant the speed **along the nose** was under 0.05 m/s, and then the brake drove the car backwards. In a slide that speed passes zero while the car still moves fast sideways, so the brake engaged reverse mid-slide (a 40° slide at 30 m/s with the brake held went to −10 m/s along the nose, 87° of slip, yaw 230°/s), and the wheels, drawn from that speed, spun backwards. Changes, all inside the same model:

- **Reverse from a real stop.** `CarState.reverseHold` counts how long the brake has been held with the car's whole velocity under `STANDSTILL_SPEED` (0.5 m/s); reverse engages at `REVERSE_DELAY` (0.25 s) and stays until the car moves forward or the throttle is pressed. While moving, the brake only brakes.
- **Brakes on the rolling, per axle.** `CarState.brake` is the brake pressure, ramping up over `BRAKE_RAMP_TIME` (0.12 s) and down over `BRAKE_RELEASE_TIME` (0.06 s). `brakeForces` splits the demand (`braking × pressure`) between the axles by `brakeBias` and caps each axle at `brakeGripRatio` × its grip on the load the deceleration puts on it (plus downforce, × wear, grass and kerbs via the surface grip); past the cap the axle locks and brakes less (down to `tyreSlideGrip` of its cap). The forces slow the speed along the nose towards zero, never past it, so braking cannot push the car in a new direction. The brake also takes over the engine braking (engine braking × (1 − pressure)). Engine braking no longer stacks on full brakes, which is most of why the stock car's peak deceleration fell from 43.5 to 32.5 m/s².
- **Friction circle with the brakes.** Each axle's sideways grip shrinks with its brake use (`sideShare`), down to `LOCKED_SIDE_GRIP` (15%) when locked: locked fronts push the car wide, a nearly locked rear lets it rotate. The rear's share is the combined circle of drive and brake. `maxTurnDecel` includes the brake's share of the rear grip.
- **Wheel slip.** `CarState.wheelSlip` (front, rear): −1 locked … 0 rolling … +1 wheelspin, for the renderer's wheel animation (each axle rolls at the ground speed along the car × (1 + slip)), never backwards unless the car rolls backwards.
- **Per class:** stock `braking` 22 (was 25; with the engine braking no longer stacked it stops from top speed in ~101 m instead of 77 m), `brakeBias` 0.74, `brakeGripRatio` 1; open `braking` 50, `brakeBias` 0.76, `brakeGripRatio` 2.2 (its tyres take more braking than cornering, which keeps O4).

The new state fields are hashed, so every golden hash changed; old replays no longer match. No new ADR: this refines the longitudinal part of the model. Targets D-A1–D-A8: [cars.md](../game-design/cars.md#driving-fixes-prompt-16-d-a1d-a8).

### Addendum (prompt 17): makes within a class, and the engine position

SRL GT is one class (`id: "gt"`) with **four makes**, each its own `CarParams` set (`GT_MAKE_PARAMS` in `shared/src/car/gt.ts`, with `make` set to the make's id). The model itself is unchanged; what is new is how the parameters are made and where they are used:

- **Parameters from the car.** `gtMakeParams(make, dimensions, balance)` builds a make's set from its size (`GT_DIMENSIONS`, the numbers in `assets/source/models/reference/gt-proportions.md`), its **engine position** and its balance-of-performance numbers (`GT_BALANCE`, the one table of them). The engine position works in three simple ways: it sets the centre of mass (`cgToFront`: front-engined 0.49, mid 0.57, rear 0.61 of the wheelbase back from the front axle, so the rear carries 49–61% of the weight), the yaw inertia (a × b, the centre of mass to each axle, × 1.05 front, 0.85 mid, 1.2 rear: weight hanging beyond an axle turns lazily, weight between the axles turns quickest), and, with the wheelbase, the load transfer (`0.019 / wheelbase` per m/s²: the short rear-engined car moves the most weight). Grip balance, downforce, top speed, acceleration, brakes and bias are each make's own numbers in the table.
- **What follows from it.** The rear-engined car has the most traction (its rear tyres carry the most weight) and turns quickest when the driver lifts (G4); the long front-engined car is the calmest under braking in a turn; the mid-engined car changes direction fastest. Each make's brake bias is set from its weight under full braking, so the rear is the last axle to lock (D-A3, D-A4).
- **Per car in a race (part C).** A race used one `CarParams` for every car; a GT race has a make per car (`RaceConfig.makes`, prompt 17 part C), so the physics step, the AI, the draft (each car's own length) and the contact pass (each car's own capsule, spin and losses) take each car's own set. With one set for every car the arithmetic is unchanged, so the stock and open cars' golden hashes did not change (G6).
- **A class constant, not a make's:** the GT tyres' braking wear share (`tyreWearLongitudinal` 0.08 against 0.1: the class's ABS-like braking keeps them from locking).

Like every physics constant, the make tables are game rules: they live in `shared/` and the server re-checks results with them. No new ADR: this extends the per-class parameters of the prompt 10 addendum. Targets and values: [cars.md](../game-design/cars.md#the-gt-class-srl-gt-prompt-17) (G1–G6).

## Open questions

- #45: Brinecliff's inside lane now holds at draft speed (T2 asked for a lift).
- #46: whether assists are allowed in ranked (the keyboard stability assist itself is not built: owner, prompt 12).
- #49: tyre wear settings in the menu; #50: wear on tracks other than the Proving Oval costs under 1% at 1×.
- #63: whether the SRL GT balance of performance needs adjusting after playtests.
