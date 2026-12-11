# 0003 – Custom arcade car physics in `shared/`

- **Status:** Accepted
- **Date:** 2026-12-08
- **Deciders:** Project owner
- **Related:** [ADR 0001](0001-tech-stack.md), [ADR 0002](0002-renderer-threejs.md), [anti-cheat.md](../systems/anti-cheat.md), [multiplayer.md](../systems/multiplayer.md), [ranked.md](../systems/ranked.md)

## Context

Ranked results and time-trial records must be checked on the server ([anti-cheat.md](../systems/anti-cheat.md)). The plan is for the server to re-run a race from player inputs, or to run it live ([multiplayer.md](../systems/multiplayer.md)). That only works if client and server run the **same physics code** with **predictable results**. Arcade speedway handling (throttle, steering, grip, banking, drafting, simple car contact) is far simpler than what general physics engines are built for.

## Options considered

### Option A – Our own simple car physics in `shared/`
- Pros: the same TypeScript code runs in the browser, the desktop app and Node; we control every rule, so a race can be replayed predictably; small and fast, so the server can afford many races at once; handling stays easy to tune for arcade feel.
- Cons: we have to write and tune car handling and contact ourselves.

### Option B – A physics engine (e.g. a WebAssembly rigid-body library or an engine plugin)
- Pros: realistic collisions without writing them.
- Cons: more than we need; harder to keep identical between client and server; adds weight to the download and the server; arcade feel usually ends up fighting the engine.

## Decision

Write our own simple, predictable car physics as pure code in `shared/`. The client uses it for local play and prediction; the server uses the same code to run or re-run races.

## Consequences

Rules for the physics code:
- **Fixed timestep** (e.g. 60 Hz), separate from the render frame rate. The renderer interpolates between steps.
- **Pure functions:** next state = step(state, inputs, constants). No reading the clock, no global randomness (any randomness takes a seed), no I/O.
- **Physics constants** (per car class, track banking, draft strength) live in `shared/` and are versioned with the game data.
- **Floating-point caution:** basic arithmetic on JavaScript numbers gives the same result in every engine, but functions such as `Math.sin`, `Math.cos`, `Math.exp` and `Math.pow` can differ in the last bits between browsers and Node. Choose one of these and decide in the first physics prompt:
  1. Avoid those functions in the step, or use our own versions (lookup tables or polynomial approximations).
  2. Compare against the server with a small tolerance and accept tiny drift.
  3. Use fixed-point numbers.
  Re-simulation tests in `tests/` must cover this.
- Car contact is simplified (arcade bump and push), not rigid-body simulation.
- The client never sends "my position/time" as truth for ranked; it sends inputs (see [anti-cheat.md](../systems/anti-cheat.md)).

## Implementation status (M1, prompt 01)

- The physics lives in `shared/src/car/physics.ts` (`stepCar`), track geometry in `shared/src/track/`, the replay runner and state hash in `shared/src/sim/`.
- **M1 uses plain JavaScript maths**, but every `Math.*` call the simulation needs goes through one module, `shared/src/math/index.ts`. Biome's `noRestrictedGlobals` rule fails the lint if any other file in `shared/src` (tests excepted) uses `Math`. Switching to strategy 1, 2 or 3 means changing only that module.
- Determinism tests compare state hashes of repeated runs, and a golden-hash test catches accidental physics changes.
- **The final floating-point strategy is still open** (open question #22).

## Changes in prompt 02 (handling pass)

Tuned against the handling targets H1–H8 in [cars.md](../game-design/cars.md). The model stays simple, pure and deterministic, with all `Math.*` calls still going through `shared/src/math/`. Golden hash: `ef03d16a` → `56323a2f` (old recorded inputs no longer match; there are no stored replays yet).
- **Sideways velocity:** `CarState.lateralSpeed` (car frame). After the car rotates, grip removes up to `grip × dt` of the sideways speed per step; the rest is a slide, capped at `maxSlipAngle` (8°), which costs forward speed (`slideDrag`). The car may rotate up to `slideYawFactor` × what the grip can follow; asking for more scrubs speed (`understeerScrub`).
- **Banking** adds grip only when the requested turn is towards the low side of the track (H6).
- **Engine braking** when lifting, in proportion to speed, so a part lift slows the car before a turn but a part-throttle car can always pull away, even on grass.
- **Grass:** drag scaled by how much of the car is off the surface, with the speed part derived from a chosen grass top speed (40 m/s); lower grip on grass.
- **Wall:** an impact loss only on the first contact step (in proportion to the speed into the wall, plus a fixed 10% hit loss); friction while leaning on the wall; light speed-proportional scrape; the heading turns parallel by half the remaining angle each step.
- **Steering:** the falloff with speed stays in the physics (all devices). Keyboard smoothing (a speed-dependent ramp) stays in the client. *(Prompt 05: the ramp no longer depends on speed, see below.)*
- New: `curvatureAt` in the track module and checkpoint data on tracks (`TrackDef.checkpoints`), plus the pure race rules in `shared/src/race/`.

## Changes in prompt 03 (several cars, contact, drafting)

The solo golden hash is **unchanged** (`56323a2f`), and the handling bench gives the same numbers to the millisecond. A car on its own takes exactly the prompt-02 path.
- **Race step order** (`stepRace`): AI inputs from the previous step's view → drafts from the current positions → every car's `stepCar` → contact pass → lap progress. Fixed order, by car index.
- **Drafting** (`shared/src/car/draft.ts`): reduced air drag behind a car, fading smoothly in a box behind it; the lead car of a close pair gets a small share. `stepCar` takes a `dragFactor` (default 1). Top speed becomes `topSpeed / √dragFactor`, and a car above its top speed (after leaving a draft or a bump) is slowed by drag instead of being cut back at once.
- **Contact** (`shared/src/car/contact.ts`), decided for M1: simple bump and push. Cars are capsules; overlaps are pushed apart (up to four passes); closing speed is exchanged with a small bounce and loss; rubbing side by side slows both cars; the outer wall is applied again afterwards. No damage, spins or flips (damage stays open in [cars.md](../game-design/cars.md)). Contacts are recorded in the race state.
- Stats are per car class (see [cars.md](../game-design/cars.md)). A 12-car determinism test and a multi-car golden hash cover the whole multi-car step.

## Changes in prompt 05 (banking transition and direct steering)

Playtest 01 found a "snap" between banked and flat ground and indirect keyboard steering. Golden hashes: solo `56323a2f` → `e18f1773`, multi-car `42e5e3e7` → `b4f78e54` (old recorded inputs and race replays no longer match; there are no stored replays yet). Handling, drafting and AI targets still pass.
- **Eased banking:** `bankingAt` blends between segments along a smootherstep curve over `bankingTransition` (Proving Oval: 120 m, was a 60 m straight-line blend with a kink at each end). This is what changes the solo hash.
- **One ground surface:** `surfaceHeight` / `surfaceBankAt` / `surfacePose` describe the racing surface, a curved apron (`TrackDef.apronWidth`) and the flat infield with no step in height or slope. The physics takes the banking grip bonus from `surfaceBankAt` at the car's position, so it fades across the apron instead of switching from full to nothing at the inner edge. The apron still drives like grass (open question #30).
- **Speed-sensitive maximum lock:** the turn rate full lock asks for is now a named shared function, `fullLockYawRate(params, speed)`, used by `stepCar` for every device and the AI (same formula as before: `steeringRate / (1 + speed / steeringFalloffSpeed)`, faded below `steeringMinSpeed`). At racing speed it asks for about 1.35× the proving oval's racing line (target K2). Keyboard smoothing in the client is now a fast ramp that is the same at every speed (4/s in, 7/s back); the slow ramp at speed is gone.
- **AI:** `FOLLOW_GAP_PER_SPEED` 0.08 → 0.1 s, a slightly longer following gap at speed. The eased banking changed how the pack bunches; most extra contacts were cars running into one that had just taken the flag (it slows at ~20 m/s²). A1–A5 pass again.

## Changes in prompt 06 (banking grip and spiral turn entries)

Playtest 01: "I'm sliding out even though there is banking." At top speed the turns needed ~38 m/s² of grip and the banking gave ~35, so flat out could not hold any lane, and the car slid out with its nose pointing up to 7° inside its path. Prompt 06 replaced target H1 ("lifting beats flat out") with B1–B5 in [cars.md](../game-design/cars.md): the banking holds top speed on every lane; skill shows at draft speed and in smooth steering. Golden hashes: solo `e18f1773` → `907b794b` (new grip model and slide constants, and the proving oval's new spiral geometry under the recorded inputs), multi-car `b4f78e54` → `bf8c37c7` (the same, plus the AI's new turn-speed model and retune). Old recorded inputs and race replays no longer match; there are no stored replays yet.
- **Banked grip from a formula:** `bankedGrip(params, banking)` is the banked-turn formula a = (G·cos θ + g·sin θ) / (cos θ − μ·L·sin θ) with μ = G/g and `bankingLoadFactor` L = 0.375 (only that share of the extra load on the tyres counts, so arcade grip does not make steep banking bottomless). It replaces the linear `bankingGripGain × sin θ` bonus. `availableGrip` blends tyre grip towards it by how much the car turns into the corner (H6 unchanged) and applies grass; the AI and the tools call the same function. Plain maths through `shared/src/math/`, deterministic.
- **Grip turns the path:** after the car rotates, the velocity turns towards the nose by at most `grip × dt / speed`, keeping its length (before: grip removed sideways speed in the car's frame, which also braked the car). The slide that is left scrubs speed (`slideDrag` 2 → 0.5) without changing the slip angle.
- **Understeer, not oversteer:** the nose may point at most `maxSlipAngle` (8° → 3°) inside the path; rotation past that is taken back in the same step, so a car over the limit runs wide with nose and path together (B5). `slideYawFactor` 1.25 → 1.1.
- **Spiral segments** (`{ kind: "spiral" }`, clothoids) in the track data: curvature linear between the neighbouring segments, banking eased over the spiral. The proving oval's turns now enter and leave through 120 m spirals with the same lap length (see [tracks.md](../game-design/tracks.md)); open question #35 is closed.
- **AI:** the turn-speed model calls `availableGrip`. Easy's grip use 0.92 → 0.87, and Medium prefers the inside lane (new skill value `insideLaneChance` 0.8), because the turns are now engine-limited and the shortest lane is the fastest. See [ai-opponents.md](../game-design/ai-opponents.md).

## Changes in prompt 09 (two-axle tyre model, see ADR 0010)

The owner, after playtest 01: "Right now it is impossible to spin out. The physics for the car's handling still need work." The "grip turns the path" and "understeer, not oversteer" rules of prompt 06 are replaced by a two-axle tyre model in [ADR 0010](0010-two-axle-tyre-model.md): yaw rate is state, each axle has a slip angle and a peaked grip curve, load moves to the front when braking or lifting, rear drive uses up rear grip, and an off-centre contact gives a yaw kick. Still pure, deterministic and all maths through `shared/src/math/`; 4 substeps per 60 Hz step. Also: the wall's brush loss 0.1 → 0.2 (#42), a pack draft (#44), and a friction-circle cool-down after the flag. Golden hashes: solo → `5b2551e1`, multi-car → `b716ff43`, and new hashes for the three SRL tracks (see the test files). Old recorded inputs no longer match; there are no stored replays yet.

## Changes in prompt 14 (road courses: kerbs, run-off, camber, elevation)

Prompt 14 allows only three physics additions: elevation, kerbs and gravel. All three apply only on tracks with `road` data, so the oval golden hashes are **unchanged** (solo, multi-car and the three SRL tracks), and the four oval specs build bit for bit the same `TrackDef`.
- **Surfaces:** `groundUnder` replaces the single grass fraction on road tracks with the grip and drag shares of each strip under the car (kerb, grass, gravel, paved), all relative to the car's own grass values. New `Surface` values `Kerb`, `Gravel`, `Runoff`.
- **Camber either way:** banking is a roll angle, positive with the right side higher; the builder gives right turns negative roll so the outside is higher. `availableGrip`'s new against-camber argument lowers grip where the slope leans away from the turn.
- **Elevation:** `surfaceHeight` on a road is `elevationAt(s) + lateral × tan(banking)`, one plane over the whole cross-section; gravity acts along the slope on the drive force.
- **Barriers both sides:** the wall rules, mirrored for the left (`keepInsideBarriers` in the contact pass).
- Still pure and deterministic, all maths through `shared/src/math/`.
- **Part 4:** gravel drag eased from 4× to 2.25× the car's grass drag (`GRAVEL_DRAG_SHARE`), so a car that stops in a gravel trap can drive out; still clearly more than grass. Road-course only: the oval hashes did not change. The race's cool-down (not the car physics) brakes finished cars at a third of the oval's brake on road courses (`ROAD_COOL_DOWN_BRAKE`), and the AI changes of part 4 are road-only too, so no oval or Proving Oval golden hash changed.

## Open questions

- Which of the floating-point strategies above? (Decide before replays and ranked rely on it; the M1 prototype can start with plain maths plus a test harness.)
- ~~How detailed is car-to-car contact in M1?~~ **Decided in prompt 03:** simple bump and push, no damage (see above).
