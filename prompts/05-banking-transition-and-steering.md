# Prompt 05: Fix the banking snap and make keyboard steering direct

Copy everything below the line into a new Claude Code session opened on this repository.

---

You are continuing an original arcade oval-racing game. The owner played it for the first time (`docs/playtests/2026-12-08-playtest-01.md`) and reported two problems that come before any new work. This is a **small, focused session**: fix these two things, nothing else.

1. **Banking snap (bug):** "When I drive between a banked curve and the level ground, I snap between those two layers without any real feeling to it."
2. **Indirect keyboard steering:** "I have to hold a key for quite long for the car to actually turn, and it makes it hard to steer through the turns."

## Read first

1. `CLAUDE.md`: follow every rule in it, including running all checks before committing.
2. `docs/playtests/2026-12-08-playtest-01.md` (the owner's notes).
3. Banking: `shared/src/track/track.ts` (`bankingAt`, `surfaceHeight`, `projectToTrack`, the `bankingTransition` blend), `shared/src/track/proving-oval.ts` (18° turns, 4° straights, 60 m transition), `shared/src/car/physics.ts` (how banking affects grip and the car), and on the client side `client/src/render/track-geometry.ts`, `track-mesh.ts`, `car-motion.ts` and `scene.ts` (how the track surface and the car's height, roll and pitch are drawn).
4. Steering: `client/src/input/steering.ts` (`KEYBOARD_STEERING`: full lock takes 1 s at top speed), `client/src/input/handling-tap.test.ts`, the steering constants in `shared/src/car/stock.ts` (`STOCK_STEERING_RATE`, `STOCK_STEERING_FALLOFF_SPEED`), and target H3 in `docs/game-design/cars.md`.
5. `docs/decisions/0003-custom-physics-in-shared.md`.

## Part 1: The banking snap

### Reproduce it first

Don't guess. Write a test (and a debug visualisation if it helps) that drives the car through **turn entry and turn exit** at several lateral positions: the inside edge, the middle, the outside near the wall, and **off the inside edge** onto the apron and grass. Record, every step, both what the physics uses and what the renderer draws: surface height, banking/roll angle, pitch, which track segment the projection picks, and the car's drawn position. Find where any of these **jumps** between two steps instead of changing smoothly.

Likely causes to check (it may be more than one):

- **The track mesh and the physics disagree** about the surface: different transition length or shape, or the mesh is built from samples too far apart, so the car sits above or below the drawn road and pops back.
- **The boundary between the banked surface and the flat apron/grass** (inside edge in the turns, and especially the top of the banking): a height or angle step where the car goes straight from banked to flat.
- **The car's roll and pitch** come from `bankingAt` (one number per distance along the track) instead of the real surface under the car, or aren't smoothed, so the body flips from tilted to level in one step.
- **`projectToTrack` switching segments** at a straight/turn boundary and returning a different distance or side for nearby points.
- The **linear banking blend** having a sharp corner at each end, and the turn's curve starting at full radius with no easing, so the change is felt as a kink.

### Fix it

- The surface must be **continuous everywhere a car can drive**: banked track, transitions, apron and grass. No step in height or angle between two physics steps beyond a small tolerance, at any lateral position.
- Make the banking transition **smooth at both ends** (an eased curve rather than a straight-line blend), and long enough to feel like driving up onto the banking. The physics, the track mesh, the apron and the car pose must all use **the same surface function** from `shared/`.
- **Give the transition feel**: the car body rolls and pitches smoothly with the real surface under its wheels, and the chase camera follows the roll gently (no snapping, no seasickness). If the apron and grass sit lower than the banked edge, add a believable slope between them instead of a cliff.
- Physics effects of banking (the grip bonus) must also change smoothly through the transition.
- Add a regression test: drive across every transition at several lateral positions and assert no jumps in height, roll or pitch above a tolerance you state.

Open question #30 (should the apron be its own surface in physics?) stays open. Only make the surface continuous; don't change how the apron drives.

## Part 2: Direct keyboard steering

The current design ramps the steering slowly on keyboard so a short tap at speed doesn't swerve (target H3). The owner finds it too indirect: steering only builds up after holding the key a long time, which makes the turns hard.

Change the approach: **steering responds quickly, and how much the car can turn is limited by speed instead of by a slow ramp.**

- **Fast ramp on keyboard:** pressing a key gets to the needed steering within about **0.15–0.25 s** at any speed; releasing returns to centre about as fast.
- **Speed-sensitive maximum lock** in the shared physics (so client, AI and server agree): at racing speed, full lock should turn the car a bit more than the proving oval's turns need (for example about 1.2–1.4× the turn rate of the racing line), so **holding the key through the turn follows the corner** with small corrections, without sawing at the key. At low speed full lock stays tight for recovering and turning around.
- Keep it stable: a short tap at top speed is a controlled lane change, not a swerve into the wall.

### Steering targets

Replace H3 with these, as tests (update `cars.md`):

| # | Target |
|---|---|
| K1 | Holding a steering key from straight reaches the turn rate the racing line needs within **0.25 s**, at any speed. |
| K2 | Holding full keyboard lock through the proving oval's turns at racing speed keeps the car on the track: it tightens toward the inside, but a driver can hold the line with light taps, not by sawing. |
| K3 | A **0.15 s tap** at top speed on a straight moves the car sideways by about **1–2 m**; a **0.5 s** hold moves it about one lane (3–5 m) and doesn't reach the wall from the middle of the track. |
| K4 | Releasing the key returns the steering to centre within about **0.2 s**. |

Also:

- All other handling targets (H1, H2, H4–H8), draft targets (D1–D4) and AI targets (A1–A5) must still pass. The AI drives with analogue input; if the new maximum lock changes how it corners, retune the AI so A1–A5 still pass.
- Gamepad steering should feel at least as direct as before; check the stick's response curve against the new maximum lock and say what you changed.
- Physics changes will change **both golden hashes**. Update them on purpose, following the tests' instructions, and explain why in your report.
- Run `pnpm bench:handling` and `pnpm bench:ai` and include the before and after tables.

## Checks

- `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm e2e` and `pnpm models:build --check` pass from a clean clone. If Node 26 can be installed, run them on it; if not, say so.
- Headless browser check: drive through turn 1 entry and exit on the inside, middle and outside, take screenshots at `deviceScaleFactor: 2` at the moment the car enters the banking, and describe them. Plot or print height and roll through the transition before and after the fix.

## Docs to update in the same change

- `docs/game-design/cars.md` (steering model, K1–K4 replacing H3), `docs/game-design/tracks.md` (banking transition shape and length), `docs/decisions/0003-custom-physics-in-shared.md` (speed-sensitive lock, eased banking), `docs/game-design/controls.md` if keyboard behaviour is described there.
- `docs/playtests/2026-12-08-playtest-01.md`: under Follow-up, link what was fixed.
- `roadmap/open-questions.md`: add anything new; #30 stays open.
- `prompts/README.md`: save this prompt as `prompts/05-banking-transition-and-steering.md` if it isn't there already and mark 05 as Done.
- No changelog entry: nothing has been released to players.

## Don't

- Don't change the look of the game (that's the design-language prompt, now prompt 07), and don't add tracks, cars or features.
- Don't make the apron its own physics surface (#30) or add infield collisions (#31).
- Don't add dependencies.
- Don't decide open questions in code beyond what this prompt decides. If you hit one, leave a `TODO(open-question #N)` comment and list it in your report.

## When you are done

1. Say what caused the banking snap, with the evidence from your reproduction test.
2. List every file you changed with a one-line summary.
3. Show the handling, draft and AI benchmark tables before and after, and which targets pass (H1, H2, H4–H8, K1–K4, D1–D4, A1–A5).
4. Report the check results, the Node version, the new golden hashes and why they changed.
5. Say what still needs a human playtest.
6. Commit with a clear message and push to the current branch.
