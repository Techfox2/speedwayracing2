# Prompt 16: Driving fixes, AI pace, small fixes, and a championship mode

Copy everything below the line into a new Claude Code session opened on this repository.

---

You are continuing an original arcade racing game set in a made-up league, the SRL: two series (SRL Stock and SRL Open), four ovals and two road courses, a two-axle tyre model with spins, cornering drag, tyre wear, pit stops, snap keyboard steering, a track builder and editor, and a cel-shaded design language. The owner played the prompt 15 build:

> "When sliding and pressing brakes, the wheels spin backwards. Handling at mid to slow speeds feels weird, and braking is also weird."

This session has **three parts**, in this order:

- **Part A: driving fixes** (the owner's feedback above). Highest priority.
- **Part B: AI pace and small fixes** (open questions #55, #58, #59, #60).
- **Part C: a championship mode.**

**Commit and push after each part** with all checks passing. **A target that isn't met in one part must not block the next part**: commit what works, record the gap as an open question, mark the affected tests `todo` with the reason, and carry on. This prompt runs **without stopping to ask the owner**: where something is unclear, pick the option that best fits the docs, write down why, and list it in your report.

## Read first

1. `CLAUDE.md`: follow every rule in it.
2. `docs/playtests/` (record the owner's feedback above in a new `docs/playtests/2026-12-12-playtest-03.md`).
3. `shared/src/car/physics.ts` (longitudinal step, two-axle tyre model, load transfer, `fullLockYawRate`, the friction-circle helper), `stock.ts`, `open.ts`, `tyres.ts`, ADRs 0003 and 0010, and every handling target in `docs/game-design/cars.md` (S1–S8, B1–B4, C1–C5, K1–K4, H-, D-, O-, W-, R-, P-targets).
4. `client/src/render/car-motion.ts` (wheel spin, steer, roll, brake lights), `client/src/input/` (snap steering, gamepad curve), `client/src/render/chase-camera.ts`.
5. `shared/src/ai/` (driver, skill table, pit strategy), `shared/src/testing/` (benches), `docs/game-design/ai-opponents.md`.
6. `shared/src/race/` (config, race, results), `client/src/ui/` (start and results screens), `docs/game-design/game-modes.md` (career/season mode), `docs/systems/progression.md`, `ideas/backlog/2026-12-08-srl-series-and-track-roster.md`.
7. `roadmap/open-questions.md`: #6 (race length), #34 (keyboard taps), #55, #58, #59, #60.

## Part A: Driving fixes

### A1. Brake while sliding drives the car backwards (bug)

**Cause, found by the session that wrote this prompt (confirm it):** in `stepCar`, `speed` is only the part of the car's velocity **along its nose**. "Stopped" is `|speed| < STOP_SPEED` (0.05 m/s), and once stopped the brake becomes reverse (`drive -= brake * reverseAcceleration`). In a big slide or a spin the velocity along the nose is near zero or negative while the car is still moving fast sideways, so **pressing the brake engages reverse mid-slide**. The car is driven backwards, and the wheels, animated from that same forward speed in `car-motion.ts` (`wheelAngle += speed * dt / tyreRadius`), spin backwards.

Fix:

- **Reverse only from a real stop**: the brake becomes reverse only when the car's **whole velocity** (forward and sideways) is below a small threshold, and only after the brake has been **released and pressed again**, or held at a stop for a short time (state which you chose and why). While the car is moving in any direction, the brake brakes.
- **Brakes act on the tyres' rolling**: braking while sliding slows the wheels' rotation and the car's motion along each tyre; it never pushes the car in a new direction.
- **Wheel animation follows the wheels**, not the body: give each axle a visual rolling speed that follows the ground speed along that wheel's direction, **drops toward zero under heavy braking** (locked or nearly locked wheels; a short lock is fine and readable), and spins up briefly under wheelspin at low speed. A wheel only turns backwards when the car is genuinely rolling backwards. Brake lights stay on while braking.
- Tests: braking in a slide and in a spin never makes the velocity point more backwards than before the brake; no reverse until the car has stopped; the wheel-rotation helper never runs opposite to the ground speed along the wheel while braking.

### A2. Braking feels weird

Investigate and **measure first** (print traces: speed, deceleration, pitch, front and rear load and slip, steering, yaw rate, every step) for straight-line braking from top speed, braking into a turn (trail braking), and braking at mid speed in a turn, for both classes. Likely causes to check:

- **Deceleration that is constant and instant**: full brake gives its full deceleration in one step, the same at every speed, then stops dead at zero.
- **Load transfer under braking** making the rear so light that ordinary braking with a little steering rotates the car (S3 wanted rotation when braking **hard while turned in**, not from normal braking).
- The brake's interaction with **engine braking** and **cornering drag** (decelerations stacking oddly), and the **friction-circle** easing.
- How the **camera and body pitch** show braking (too much, too little, or late).

Make braking **progressive and predictable**:

- Deceleration builds over a short moment and depends on available grip (less on worn tyres, gravel, grass, kerbs, a light axle), not a fixed number.
- Straight-line braking is stable: no rotation without steering input, a slight nose dive, braking distances that feel right for each class (state them; keep O4's ratio between the classes).
- Light trail braking (braking a little while turning in) helps the car turn in without spinning; **hard** braking with a lot of steering still rotates the car (S3) or locks the fronts and pushes it wide. State where the line between the two is.

### A3. Mid and low speed handling feels weird

Investigate with traces at **10–45 m/s** (hairpins, chicanes, Dustvale's turns, pit-lane entry, pulling away after a spin), on keyboard (snap steering) and gamepad. Likely causes to check:

- **Snap steering at full lock at low and mid speed**: at racing speed `fullLockYawRate` limits how far a key turns the car, but at mid and low speed full lock is large, so every tap is a big jolt. Consider a keyboard snap angle that **depends on speed** (full lock when slow for tight turns, a little less in the mid range), while K2 still holds (holding the key through every turn on every track turns a little more than the turn needs).
- **`steeringMinSpeed` fading** (steering fading out at walking pace), and the switch between the kinematic (low-speed) and tyre-limited (high-speed) parts of the turn model: look for a kink or a sudden change in how the car responds as speed rises through the mid range.
- **Yaw damping** at mid speed: the car may wobble or keep rotating after the steering is released (#34 notes nothing straightens the car after a key is released).
- **Throttle at low speed**: wheelspin and the traction circle on the rear making the car step out on gentle throttle.

Make it **predictable**: the same input gives the same, proportionate response across the speed range, with no sudden change in behaviour at any speed; the car settles straight on its own soon after the steering is released (a little self-straightening, more at low and mid speed), without taking away the slides and spins at the limit.

### Part A targets

Add as tests (update `cars.md`), for both classes:

| # | Target |
|---|---|
| D-A1 | **No reverse while moving**: brake in a slide or spin never adds backward drive; reverse starts only from a stop (state the rule). |
| D-A2 | **Wheels roll correctly**: the animated wheel rotation never runs opposite to the ground speed along the wheel while braking or sliding; heavy braking slows it clearly. |
| D-A3 | **Progressive braking**: full brake reaches its full deceleration over a short ramp (state it); braking distances from top speed and from mid speed are stated and feel plausible; O4's class ratio holds. |
| D-A4 | **Stable straight braking**: full brake on a straight with no steering gives no rotation beyond a small limit. |
| D-A5 | **Trail braking**: light braking while turning in tightens the line without a spin; hard braking with full lock still rotates or locks (S3). |
| D-A6 | **Proportionate response across speeds**: for a fixed keyboard tap and a fixed stick input, the car's peak yaw rate and the sideways move change smoothly with speed from 10 to 75 m/s, with no jump (state the curve). |
| D-A7 | **Settles after release**: after a tap at 20, 35 and 50 m/s, the yaw rate returns to near zero within a short time (state it) without overshoot into a slide. |
| D-A8 | **Gentle throttle is safe**: from 5–20 m/s in a turn, gentle throttle doesn't step the rear out; full throttle with full lock still can (on the stock car at least). |

All other targets must still pass (S1–S8, B1–B4, C1–C5, K1–K4, H-, D-, O-, W-, R-, P- and A-targets); restate any that the fixes change and explain why. All golden hashes will change: update them on purpose with an explanation. Run `pnpm bench:handling`, `pnpm bench:ai`, `pnpm bench:tyres` and `pnpm trace:turn` before and after.

**Commit and push** ("Prompt 16 part A: driving fixes").

## Part B: AI pace and small fixes

### AI pace variation (#55)

Prompts 14 and 15 found that on the road courses almost every overtake happens on lap 1: afterwards the field spreads out 20–100 m apart and equal cars can't catch each other. The decision now:

- **Give each AI driver a small, fixed pace difference** from the race seed: a few tenths of a second per lap, spread within each difficulty (and between Easy and Medium as now), applied through how close to its grip limit and how late it brakes, **never** as extra grip, power or speed. Faster cars then catch slower ones after lap 1 on every track, and Medium beats Easy because it's faster, not only on lap 1.
- **Realistic road-course targets**: road racing has fewer passes than ovals. Replace A2 on road courses with a target based on passes **after lap 1** (for example at least 4 per race for SRL Stock and 3 for SRL Open in a 3-lap race; state what you chose and why). A4 (Medium beats Easy) must hold in both classes on both road courses. Keep A2 on the ovals as it is.
- A1, A3 and A6 must still hold everywhere. Close #55 if the targets pass.

### Small fixes

- **#58 pit-lane touches**: when many cars stop on the same lap, AI cars in the pit lane keep a safe gap, queue for their box, and don't touch. Add a test with half the field stopping together.
- **#59 High wear per track**: make High wear mean something on every track. Larkmoor (nobody stops at High) should make a stop at least worth considering in its longest race, for example through its wear factor or a better wear model for gentle, flat-out tracks. Update P3 per track and close #59 if it's met.
- **#60 gantry leg**: move the oval start/finish gantry's inner leg out of the pit lane (models and layout), with a test that no venue prop stands in the pit lane or on the racing surface.

**Commit and push** ("Prompt 16 part B: AI pace and small fixes").

## Part C: Championship mode

Give races a reason: a season in each series.

- **Seasons**: one per series. **SRL Stock**: the four ovals plus Fernhallow Park. **SRL Open**: Brinecliff, Larkmoor, Fernhallow Park, Port Vellamy and the Proving Oval. Store the calendar as data (series, rounds in order, each round's track, lap count and tyre wear), not in code.
- **Race length**: championship rounds use longer races than quick race (for example about 6–10 minutes) so tyre wear and pit stops matter. Pick each round's laps from the track's lap time and state them. Update #6 with what you chose (quick race keeps its choices).
- **Points**: a points table for the top finishers (an original table; state it), a bonus point for the fastest lap if you think it adds something (state why), and tie-breaks by most wins, then most seconds, and so on. All rules in `shared/` as pure functions with tests.
- **Field**: the same AI drivers all season (each with a car number, a livery from the palette and a made-up driver name; check none matches a real racing driver), with their pace differences from Part B, so rivals become familiar. Difficulty is chosen when the season starts.
- **Flow**: from the start screen, choose **Quick race** or **Championship**. A championship shows the calendar and standings, then each round runs: optional practice lap is not needed; just the race. After each round: the race result, points gained, and the updated standings. After the last round: the champion, the final standings, and the player's season summary.
- **Saving**: the season in progress is saved in local storage through the platform layer (it falls back safely if storage isn't available), so the player can stop and continue later. One season per series at a time; starting a new one asks to confirm.
- **UI**: calendar, standings and round-result screens in the design language (slanted blocks, palette, fonts, focus states for keyboard and gamepad), fitting at 1280×720 and 800×600.
- **Not now**: no XP, levels, rewards, unlocks or ranked (those come later and must stay separate); no qualifying (open question #26 for starting positions: use a grid from the current standings, reversed or straight; state which and why).

### Championship targets

| # | Target |
|---|---|
| CH1 | **Points are right**: tests for points, the fastest-lap rule if used, and every tie-break. |
| CH2 | **A full season runs**: an automated test runs a whole season per series with the autopilot driving the player's car, every round finishing with valid results and standings adding up. |
| CH3 | **Save and resume**: a season stopped after any round resumes with the same standings, calendar position and AI drivers. |
| CH4 | **Deterministic**: a round with the same seed and inputs gives the same result (golden hash for one championship round). |

**Commit and push** ("Prompt 16 part C: championship mode").

## Checks (after every part)

- `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm e2e`, `pnpm models:build --check` and `pnpm track check --all` pass. If Node 26 can be installed, run them on it; if not, say so.
- e2e: a slide with the brake held (no reverse, wheels not spinning backwards); a championship started, one round raced, saved, reloaded and continued. No console errors.
- Screenshots at `deviceScaleFactor: 2`: a car braking hard in a slide (wheels and brake lights visible), the championship calendar, a round result with points, and the final standings. Describe them.

## Docs to update in the same change

- `docs/game-design/cars.md` (braking, reverse rule, low and mid speed handling, D-A1–D-A8, restated targets), `controls.md` (reverse rule, keyboard snap angle by speed if changed), ADR 0010 (what changed in the model).
- `docs/game-design/ai-opponents.md` (pace variation, road-course targets, pit-lane queueing), `tracks.md` (wear factors, venue rules), `game-modes.md` (championship), `docs/systems/progression.md` (how the championship will later connect to XP and rewards, without connecting it now), `design-language.md` (championship screens).
- `docs/playtests/2026-12-12-playtest-03.md` (the owner's feedback above and what was fixed), `docs/playtests/README.md`.
- `roadmap/roadmap.md`, `roadmap/open-questions.md` (#6 updated; #55, #58, #59, #60 closed or updated; #26 updated; #34 updated if the release behaviour changed; anything new).
- `ideas/backlog/2026-12-08-srl-series-and-track-roster.md` (championship built).
- `prompts/README.md`: save this prompt as `prompts/16-driving-fixes-ai-pace-championship.md` if it isn't there already, mark 16 as Done (or which parts are done), and add a placeholder row for 17.
- New ideas go to `ideas/inbox.md`. No changelog entry: nothing has been released to players.

## Don't

- Don't give the AI any grip, speed, power or braking advantage.
- Don't add XP, levels, rewards, ranked, online play, qualifying, damage, refuelling, safety cars, audio or new tracks and cars.
- Don't use real driver, team, series or sponsor names.
- Don't add dependencies beyond what earlier prompts allowed without explaining why in your report. A major new dependency needs an ADR.
- Don't decide open questions in code beyond what this prompt decides. If you hit one, leave a `TODO(open-question #N)` comment and list it in your report.

## When you are done

1. For each part: done or not, its commit, and anything left open.
2. Part A: confirm or correct the reverse-and-wheels cause, describe what made braking and mid/low-speed handling feel weird (with trace numbers before and after), and what you changed.
3. List every file you created or changed, grouped by part.
4. Show the bench tables before and after each part, and which targets pass.
5. The championship: calendars, round lengths, points table, tie-breaks, starting-grid rule, and the CH1–CH4 results.
6. Report the check results, the Node version, and every golden hash that changed with why.
7. Describe the screenshots and say what needs a human playtest.
