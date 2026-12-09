# Prompt 09: Handling with oversteer and spins

Copy everything below the line into a new Claude Code session opened on this repository.

---

You are continuing an original arcade oval-racing game set in a made-up league, the SRL. It has four ovals, a stock car, AI opponents and a finished cel-shaded look. The owner's playtest verdict on the handling:

> "Right now it is impossible to spin out. The physics for the car's handling still need work."

They're right. The current physics turns the car by a **yaw-rate limit** and allows at most **3° between the nose and the direction of travel** (target B5, `STOCK_MAX_SLIP_ANGLE`). Any extra rotation is taken back in the same step, so the car can understeer but can **never oversteer or spin**, however badly it's driven or however hard it's hit. That makes it feel safe and on rails.

This session replaces that with handling where the **rear of the car can lose grip**: lift or brake mid-turn at the limit and the rear steps out, catch it with counter-steer or spin. It also folds in three physics fixes from prompt 08, so all golden hashes change only once.

## Read first

1. `CLAUDE.md`: follow every rule in it.
2. `docs/playtests/` and `roadmap/open-questions.md`, especially #28 (contact strength), #34 and #37 (keyboard at top speed), #36 (bumping after the flag), #42 (wall-riding on short ovals), #43 (short-oval lap time), #44 (pack draft).
3. `shared/src/car/` (`physics.ts`, `stock.ts`, `types.ts`, `contact.ts`, `draft.ts`), `shared/src/track/track.ts` (surface and banking), `docs/decisions/0003-custom-physics-in-shared.md`, and every handling target in `docs/game-design/cars.md` (B1–B5, H2, H4–H8, K1–K4, D1–D4) and in `docs/game-design/tracks.md` (T1–T5).
4. `shared/src/ai/` (driver and skill table), `shared/src/testing/` (benches, test driver), `client/src/input/` (keyboard ramp, gamepad curve), `client/src/render/chase-camera.ts`, `car-motion.ts`.

## Decisions this prompt makes (the owner approved them by asking for spins)

- **A simple two-axle tyre model replaces the yaw-rate limit.** Model the car as front and rear axles (a "bicycle model"): each axle has a slip angle and a grip curve that rises to a peak and then falls a little (so past the limit a tyre slides with less grip, which is what makes spins possible). Keep it arcade-simple and readable: few parameters, all named constants in `stock.ts`, deterministic, all maths through `shared/src/math/`. Record it in a new **ADR 0010 – Two-axle tyre model with oversteer**, status Accepted, with the options considered.
- **Load transfer:** braking shifts grip to the front (the rear gets light), accelerating shifts it to the rear. This is the main source of oversteer when braking into or lifting in a turn. Keep it a simple function of longitudinal acceleration.
- **The banking keeps holding the car.** The banking grip model from prompt 06 feeds both axles' grip, so B1 (flat out at top speed holds every lane) still holds on the Proving Oval and Brinecliff.
- **No driving assists in this prompt.** Whether to add a stability assist for keyboard players, and whether assists are allowed in ranked, stays open (see `controls.md`).
- **Fold in three fixes from prompt 08**, since every golden hash changes anyway:
  - **#42 wall-riding on short ovals:** leaning on the outside wall must never be faster than a clean lap on any track (raise wall friction or scrape loss).
  - **#44 pack draft:** each extra car in a close drafting line adds a little more speed, with diminishing returns, so a line of 3 is faster than a line of 2 and a line of 4 a little faster again.
  - **#43 short-oval lap time:** close it by accepting the measured ~14.5 s. Real half-mile ovals have laps of about that length, so the target was wrong, not the car. Update T1.

## How it should feel

- **Within the limit**: stable and planted, as now. A clean, smooth driver never spins.
- **At the limit**: the car talks to you. Too much entry speed pushes wide (understeer). **Lifting sharply** at the limit mid-turn makes the rear step out (lift-off oversteer). **Braking hard while turned in** rotates the car. **Getting back on the throttle hard** at low speed in a tight turn can kick the rear out on the short oval.
- **Catchable**: a moderate slide can be caught with counter-steer (on keyboard as well as gamepad). Past a point of no return, roughly 25–35° of slide, the car spins.
- **Overcorrection**: catching a big slide too hard snaps the car the other way.
- **Contact**: a hit on the **rear quarter** at speed can spin the car that's hit (the classic stock-car "turned around" moment); a straight push from behind (bump-drafting) stays safe. Side-by-side rubbing stays mostly safe.
- **Grass and apron**: dropping two wheels onto the grass or apron at speed unsettles the car (less grip on that side); it should be survivable with care, not an instant spin.
- **A spin ends sensibly**: the car slides, scrubs speed and comes to rest or rolls slowly, never flips, flies or gains speed. The driver can then drive off again; wrong-way detection and lap validation still work.

## Targets

Replace B5 with S1–S8 below, as tests using the benches and test driver (update `cars.md`):

| # | Target |
|---|---|
| S1 | **Stable within the limit**: the bench's clean flat-out laps (B1 on the Proving Oval and Brinecliff, T2, T3) and clean lifting laps (T1 on Dustvale) never exceed a small slip angle (state it) and never spin. |
| S2 | **Lift-off oversteer**: at the grip limit mid-turn, dropping from full throttle to zero in one step makes the rear step out by a noticeable angle (state it); with no correction the car spins on at least the short oval; with a timely counter-steer it's caught. |
| S3 | **Braking in a turn**: full brake while holding full lock at racing speed rotates the car; with the steering straightened in time it doesn't spin. |
| S4 | **Point of no return**: slides beyond roughly 25–35° can't be caught and become a spin; slides below it can be caught with counter-steer from both keyboard and gamepad input (test both input paths through their smoothing). |
| S5 | **Spins end sensibly**: a spinning car loses speed steadily and is below walking pace within a few seconds, without leaving the ground or crossing the outside wall. |
| S6 | **Contact spins**: a hit on the rear quarter at a closing speed above a threshold (state it) can spin the hit car; a straight push from behind at the same closing speed doesn't. |
| S7 | **Keyboard can drive cleanly**: a keyboard-only test driver (through the real key ramp) completes clean laps on every track without spinning, and can catch the S2 slide. |
| S8 | **Grass and apron**: two wheels off at racing speed for a second unsettles the car (yaw disturbance, speed loss) but a driver who straightens up recovers without spinning. |

Also:

- **Keep**: B1–B4, H2, H4, H6–H8, K1, K3, K4, D1–D4, T1 (updated), T2–T5, A1–A5. If K2 or H5 need restating for the new model, restate them and explain why. Wall hits still turn the car toward parallel (H5) and must not cause instant spins on a light brush.
- **#42**: add a target that leaning on the wall is slower than a clean lap on every track.
- **#44**: update D3 and T3 so a line of 3 beats a line of 2 on Larkmoor and the Proving Oval.
- **All golden hashes change** (Proving Oval and the three SRL tracks, solo and multi-car). Update them on purpose with an explanation.
- Run `pnpm bench:handling`, `pnpm bench:ai` and `pnpm trace:turn` before and after, and include the tables.

## AI

- The AI drives with the new model: it must stay inside the limit most of the time, so spins are rare. Medium should almost never spin on its own; Easy may occasionally make a mistake that ends in a small slide it catches, and very rarely a spin.
- AI cars must **recover from spins** (their own, or contact-caused): stop, turn back the right way and rejoin without driving into traffic or the wrong way down the track (A1 still demands every car finishes with valid laps).
- AI should avoid hitting rear quarters (traffic awareness), so contact spins come mostly from mistakes, not from the AI wrecking people.
- Report AI spins per car per race, per difficulty and per track, and keep them low (state your limit) as a new target A6.

## Client

- **Camera**: the chase camera must stay usable in a spin: follow the car smoothly without whipping round in one frame (for example blend between the car's heading and its direction of travel, with damping), and settle again when the car stops.
- **Feedback**: tyre smoke puffs and skid marks when tyres slide past a threshold, in the cel-shaded style from `design-language.md` (flat toon puffs, ink outlines per the outline categories, short-lived, pooled, cheap; fewer on Low). A small visual cue is enough; no audio yet.
- **Keyboard and gamepad**: check the key ramp and the stick curve against the new model, so counter-steering is possible on both. Report what you changed.
- **Debug overlay (F3)**: show the front and rear slip angles.

## Checks

- `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm e2e` and `pnpm models:build --check` pass. If Node 26 can be installed, run them on it; if not, say so.
- The e2e race on each track still finishes with every car and valid laps.
- Headless browser check: script a lift-off at the limit in turn 1 of the short oval with no correction and record a spin; screenshot at `deviceScaleFactor: 2` mid-spin (smoke and skid marks visible) and describe it.

## Docs to update in the same change

- `docs/game-design/cars.md` (the handling model, S1–S8, updated targets), `tracks.md` (T1 and T3 updates), `ai-opponents.md` (spin avoidance and recovery, A6), `controls.md` (slip display in the overlay; anything about counter-steering on keyboard), `docs/art-and-audio/design-language.md` (smoke and skid marks).
- New ADR 0010 and the ADR indexes; ADR 0003 (what changed in the model).
- `roadmap/open-questions.md`: close #42, #43 and #44; update #28 (contact can now spin cars) and #34/#37 if the new model changes them; add anything new (for example whether a keyboard stability assist is wanted).
- `docs/playtests/2026-12-08-playtest-01.md`: under Follow-up, link this change.
- `prompts/README.md`: save this prompt as `prompts/09-handling-oversteer-spins.md` if it isn't there already, mark 09 as Done, and keep the placeholder row for 10.
- New ideas go to `ideas/inbox.md`. No changelog entry: nothing has been released to players.

## Don't

- Don't add damage, flips, cautions/yellow flags, a car reset key, assists or audio. Put ideas like these in `ideas/inbox.md`.
- Don't add tracks or cars, or change the look beyond the smoke, skid marks and debug overlay.
- Don't add dependencies.
- Don't decide open questions in code beyond what this prompt decides. If you hit one, leave a `TODO(open-question #N)` comment and list it in your report.

## When you are done

1. Describe the new handling model in a few sentences and list its constants.
2. List every file you changed with a one-line summary.
3. Show the bench tables before and after, and which targets pass (S1–S8, B1–B4, H2, H4–H8, K1–K4, D1–D4, T1–T5, A1–A6).
4. Report the check results, the Node version, and the new golden hashes with why they changed.
5. Describe the spin screenshot and say what needs a human playtest (how easy spins are to trigger and catch on keyboard and gamepad, how contact spins feel against the AI).
6. Commit with a clear message and push to the current branch.
