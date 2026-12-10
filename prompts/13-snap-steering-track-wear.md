# Prompt 13: Snap keyboard steering and per-track tyre wear

Copy everything below the line into a new Claude Code session opened on this repository.

---

You are continuing an original arcade oval-racing game set in a made-up league, the SRL. The owner played the prompt 12 build and asks for keyboard steering to be more direct:

> "The handling should be more direct. It still feels like the longer you hold, the more you steer. Just set the steering to snap into an angle, so I can tap faster or slower to adjust my steering manually."

This is a **small, focused session**: replace the keyboard steering ramp with snap steering, and give each track its own tyre wear rate (open question #50). Nothing else.

## Read first

1. `CLAUDE.md`: follow every rule in it.
2. `client/src/input/steering.ts` (`KEYBOARD_STEERING`: the steer value ramps to full lock at 4 per second, so full lock takes 0.25 s, and returns at 7 per second), `client/src/input/keyboard.ts`, `client/src/input/handling-tap.test.ts`, `client/src/input/spin-catch.test.ts`.
3. `shared/src/car/physics.ts` (`fullLockYawRate`: how far full lock turns the car at each speed), `shared/src/car/stock.ts` and `open.ts`, `shared/src/car/tyres.ts` (wear), `shared/src/track/` (track data), `shared/src/race/config.ts` (`tyreWear`).
4. Targets in `docs/game-design/cars.md`: K1–K4, S4, S7, C1, W1–W6, and the per-class open-wheel targets; `docs/game-design/controls.md`.
5. `roadmap/open-questions.md`: #34 and #37 (keyboard at top speed), #50 (tyre wear on other tracks), #51 (cornering speed loss).
6. `docs/playtests/2026-12-10-playtest-02.md` (record the owner's feedback here).

## Part 1: Snap keyboard steering

### Decision (owner)

- **Pressing a steering key sets the steering to its angle immediately**, in the same physics step. **Releasing it returns to straight immediately.** No ramp in either direction. Holding a key longer no longer steers more; the player controls how much the car turns by **how often and how long they tap**.
- Both keys held: straight. Pressing the other key while one is held: snap straight to the other side.

### How to build it

- In `client/src/input/steering.ts`, replace the ramp with snap steering. Keep it behind the existing input interface, so gamepad (analogue, unchanged) and AI (analogue, unchanged) aren't affected.
- **The snap angle**: one named setting, as a fraction of full lock, tuned with tests so that:
  - holding the key through the tightest racing-line turn at racing speed turns the car a little **more** than the turn needs (so tapping is how you hold the line), on every track and for both classes;
  - a single short tap at top speed is a small, controlled correction, not a swerve.
  Start from full lock (1.0) and change it only if the targets below need it. The speed-dependent limit in the shared physics (`fullLockYawRate`) already makes the same key turn less at high speed; keep that.
- The two-axle tyre model naturally takes a moment to build up turn after a sudden input; don't add smoothing back on top. If a snap at the limit causes violent yaw kicks, fix it in a way that keeps the steering feeling instant (for example in how the front tyre's slip builds), and explain it.
- Physics and AI don't change, so **golden hashes for the simulation stay the same** in this part (keyboard smoothing lives in the client).

### Targets

Replace K1–K4 with these (update `cars.md`), as tests through the real keyboard input path:

| # | Target |
|---|---|
| K1 | **Instant**: pressing a key sets the snap angle in the next physics step; releasing returns to straight in the next step. |
| K2 | **Tapping holds the line**: a test driver tapping at a steady rhythm (state the press/release pattern) holds each lane through every turn on every track, for both classes, without wall contact. Holding the key continuously tightens the line toward the inside. |
| K3 | **Small taps are small**: a single 0.1 s tap at top speed on a straight moves the car sideways by roughly 0.5–1.5 m, with no wall contact and no slide beyond the S1 limit. |
| K4 | **Catching slides still works**: S4 and S7 still pass on keyboard (counter-steer taps catch slides up to about 25°), for both classes. |

Also check C1 (a short tap costs almost no speed) and the open-wheel car's keyboard tests, and close or update #34 and #37 to match the new steering.

## Part 2: Per-track tyre wear (#50)

Prompt 12 found that at the default wear rate a normal driver loses 1.8% of lap time over the Proving Oval's longest race, but only 0.4% on Brinecliff and 0% on Larkmoor (target W3 asks 1–3%).

- Add a **tyre wear factor to each track's data** (like rougher or smoother tarmac), multiplied with the race's `tyreWear` setting. Tune each track so W3 (1–3% lap time lost by the end of the longest lap choice, driven normally) is met for both classes. Dustvale's −1.7% came from the test driver getting faster over a race; measure wear's effect on lap time in a way that separates it from that (for example compare against the same laps on fresh tyres).
- Keep the Proving Oval's factor at 1, so its golden hashes don't change. The other tracks' golden hashes will change; update them on purpose and explain why.
- Close #50 when W3 passes on every track.

## Checks

- `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm e2e` and `pnpm models:build --check` pass. If Node 26 can be installed, run them on it; if not, say so.
- Run `pnpm bench:tyres` before and after (every track, both classes).
- Print, for the K2 test driver, its tap pattern and the lane error through turn 1 on each track.

## Docs to update in the same change

- `docs/game-design/cars.md` (snap steering, new K1–K4, W3 per track), `controls.md` (how keyboard steering works now: tap to steer), `tracks.md` (wear factor per track).
- `roadmap/open-questions.md`: update or close #34, #37 and #50; add anything new.
- `docs/playtests/2026-12-10-playtest-02.md`: record the owner's feedback above and link this change.
- `prompts/README.md`: save this prompt as `prompts/13-snap-steering-track-wear.md` if it isn't there already, mark 13 as Done, and keep the placeholder row for 14.
- New ideas go to `ideas/inbox.md` (for example an optional "smooth keyboard steering" setting for players who prefer the old ramp). No changelog entry: nothing has been released to players.

## Don't

- Don't change gamepad steering, the AI, the physics model or the look of the game.
- Don't add settings screens, assists, tracks, cars or features.
- Don't add dependencies.
- Don't decide open questions in code beyond what this prompt decides. If you hit one, leave a `TODO(open-question #N)` comment and list it in your report.

## When you are done

1. Describe the snap steering, the chosen snap angle and why.
2. List every file you changed with a one-line summary.
3. Show which targets pass (K1–K4, S4, S7, C1, W1–W6, open-wheel keyboard tests) and the tyre bench before and after.
4. Report the check results, the Node version, and confirm which golden hashes changed (only the non-Proving tracks, from the wear factor) and which didn't.
5. Say what needs a human playtest.
6. Commit with a clear message and push to the current branch.
