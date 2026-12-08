# Prompt 02: Handling pass, laps and race flow, gamepad

Copy everything below the line into a new Claude Code session opened on this repository.

---

You are continuing an original arcade oval-racing game. Prompt 01 built the pnpm monorepo, the pure physics in `@game/shared`, and a Three.js client where one placeholder car drives around one placeholder oval with the keyboard. This session does three things, in this order:

1. **Handling pass**: tune and adjust the car physics against measurable targets.
2. **Laps and race flow**: checkpoints, valid laps, a race of N laps with countdown, finish and results, with the rules in `shared/` so the server can reuse them.
3. **Gamepad input** as a second input source.

Still **one car**. Car-to-car contact, drafting and AI opponents are prompt 03. Don't start them.

## Read first

1. `CLAUDE.md`: follow every rule in it.
2. `prompts/01-scaffold-monorepo-physics-client.md` and its result: the code in `shared/src/` and `client/src/`, especially `car/physics.ts`, `car/stock.ts`, `track/track.ts`, `sim/`, `client/src/game/session.ts`, `client/src/input/`.
3. `docs/decisions/0003-custom-physics-in-shared.md` (pure, fixed-step, all maths through `shared/src/math/`).
4. `docs/game-design/controls.md`, `cars.md`, `tracks.md`, `game-modes.md`, `core-loop.md`, `docs/systems/anti-cheat.md` (lap validation).
5. `roadmap/roadmap.md` (M1) and `roadmap/open-questions.md`.

## Part 1: Handling pass

Prompt 01 measured these problems with a simple automatic driver:

- Full throttle all the way round is close to the fastest lap, so you never need to lift.
- Riding the outer wall costs almost nothing (flat out on the outside line, grinding the wall all lap, is only about 4 s slower than the inside line on a ~25 s lap).
- Keyboard steering is twitchy at high speed: a 0.7 s tap at ~190 km/h puts the car on the grass.
- No sliding: the car always goes exactly where it points until it hits the grip limit, so it feels like it's on rails.
- After a wall hit, the car snaps instantly parallel to the wall.
- Banking adds grip even when turning against the corner.
- Grass slowdown is a guess (flat out tops out around 80 km/h).

### Build a handling benchmark first

Before changing any constants, turn prompt 01's automatic driver into a reusable tool in `shared/` (for example `shared/src/testing/`, not exported from the package's public API). It drives laps on a chosen lane (inside, centre, outside) with a chosen throttle plan (flat out, or lift to a given throttle in the turns) and reports lap time, wall-contact steps, steps on grass and minimum speed. Add a root script, for example `pnpm bench:handling`, that prints a table of these runs. Run it before and after tuning and put both tables in your final report.

### Targets

Turn each of these into a test that uses the benchmark. The numbers are starting targets; if one turns out to be impossible or feels wrong, change it, explain why in your report, and update the doc.

| # | Target |
|---|---|
| H1 | On the best line, a driver that **lifts in the turns** (somewhere around 85–95% throttle) laps faster than one that stays flat out. Flat out should either run wide into the wall or lose speed by scrubbing. |
| H2 | A lap spent **riding the outer wall** is at least **10% slower** than a clean lap on the same lane. |
| H3 | A **0.5 s keyboard tap** at top speed on a straight moves the car sideways by roughly one car-lane (about 3–5 m), not off the track (the track is 18 m wide). |
| H4 | Beyond the grip limit the car **slides a little**: its direction of travel lags behind where it points, and it recovers on its own when the player eases off. Keep it arcade: small, readable slides, not spins. Add the minimum state needed (for example a slip angle or lateral velocity) to `CarState`. |
| H5 | After a **wall hit** the car keeps some of its angle and turns parallel over several steps instead of snapping; a hard hit costs clearly more speed than a light brush. |
| H6 | **Banking only helps when turning into the corner**; steering the other way gets no bonus. |
| H7 | **Grass** has a clear cost: driving with two wheels or more on the grass for a whole straight costs more time than lifting in the turn would have. Pick a grass top speed and explain the choice. |
| H8 | **Pace stays about the same**: a clean, well-driven lap on the proving oval stays within about 22–30 s, so a 3–5 minute race is roughly 8–12 laps (M1 exit criteria). |

Also:

- Re-check the steering smoothing in `client/src/input/steering.ts` together with H3. If any of it should apply to every input device (for example "steering is slower at speed"), move that part into `shared/` physics so client and server agree. Device-specific smoothing stays in the client.
- Every change keeps physics pure and deterministic, and all `Math.*` calls stay behind `shared/src/math/`.
- The golden hash test will change. Update the golden value on purpose, following the test's instructions, and say so in your report.
- Update `docs/game-design/cars.md` ("Implemented (M1)") and the comments in `stock.ts` with what each constant now does.

## Part 2: Laps and race flow

### In `shared/` (pure, reusable by the server)

- **Checkpoints**: a track gets an ordered list of checkpoints (gates across the track, for example the start/finish line plus at least 4 more around the lap), defined as track data, not hard-coded per track.
- **Lap validation**: a lap counts only if every checkpoint was passed in order since the last valid lap. Cutting across the infield, or reversing over the line and crossing it again, must not count a lap. Add **wrong-way detection** (driving the wrong way for more than a short time).
- **Race state**: a pure state machine stepped once per physics step: `countdown` (3, 2, 1, go, measured in steps; inputs ignored until go) → `racing` → `finished` (after the last lap) and a car-level `finished` flag. Times are counted in **physics steps**, never wall-clock time.
- **Race config**: track, number of laps, car class. Default race length comes from one constant. **Race length is still open question 6** (to be settled by playtests), so keep it easy to change, offer a small set of choices (for example 3, 5 and 10 laps), and don't close the question.
- **Positions**: a function that orders N cars by finished time, then laps completed, then distance along the current lap. It only has one car to sort this session, but write it and test it for N cars so prompt 03 can use it.
- **Results**: a pure function from the final race state to a results object: finishing position, total time, every lap time, best lap, and whether each lap was valid.
- **Race simulation**: extend `simulate` (or add `simulateRace`) so a whole race runs from a config plus an input list and returns the results. Add determinism tests: the same inputs give the same results and the same hash every time.
- Tests for: laps counted on a normal lap; no lap for an infield cut; no lap for reversing over the line; wrong-way detection; countdown blocks inputs; finish after N laps; lap times add up to the total.

### In the client

- Replace the debug lap timer in `client/src/game/session.ts` with the shared race state.
- **Start screen**: minimal HTML overlay to pick the lap count from the allowed choices and start. No other menus.
- **Countdown** overlay (3, 2, 1, go), driven by the race state.
- **Race HUD**: lap X of N, current lap time, last lap, best lap, and a "wrong way" warning. Keep the debug info (FPS, steps/s, surface) behind a toggle key that you add to `controls.md`.
- **Results screen** when the race finishes: total time, each lap time, best lap highlighted, and buttons for "race again" and "back to start".
- Plain HTML/CSS overlays only; UI layer choice is still open in ADR 0002.

## Part 3: Gamepad

- Add a **gamepad input source** behind the existing `InputSource` interface in `client/src/input/`, using the browser Gamepad API with the standard mapping.
- Bindings from `controls.md`: left stick and D-pad steer, right trigger throttle, left trigger brake/reverse, Start/Menu pause.
- **Dead zone** and **steering sensitivity** as named settings with sensible defaults in one place, ready for a settings screen later. No settings UI yet.
- **Combine** keyboard and gamepad so either works at any time without switching modes (for example take whichever input is stronger for each control). Handle a gamepad connecting or disconnecting mid-race without crashing; pause the race if the active gamepad disconnects.
- Steering smoothing for digital keys must not apply to analogue stick input.
- Unit tests using fake gamepad objects: dead zone, sensitivity, trigger mapping, combining with keyboard, disconnect.
- Note in your report what you could not test without a real controller.

## Checks

- `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build` pass from a clean clone.
- If Node 26 (the version pinned in `.nvmrc`) can be installed in your environment, run the checks on it. Prompt 01 could only run them on Node 22. If you can't, say so.
- Headless browser check with Playwright on the production build: start a 3-lap race, see the countdown, hold throttle with steering to finish laps, and confirm the results screen appears with 3 lap times and no console errors. A simple scripted driver that reads the car state through a test-only hook is fine; keep that hook out of production builds or behind a flag. Take one screenshot of the race HUD and one of the results screen and describe them.

## Docs to update in the same change

- `docs/game-design/cars.md`, `tracks.md` (checkpoints), `controls.md` (debug toggle key, gamepad defaults, dead zone and sensitivity), `game-modes.md` (quick race as it now works).
- `docs/systems/anti-cheat.md`: lap validation is now implemented in `shared/`.
- `docs/decisions/0003-custom-physics-in-shared.md`: what changed in the physics model (slip, wall, banking).
- `roadmap/roadmap.md`: tick "One car with arcade physics", "One original oval track with banking", "Keyboard + gamepad input" if fully done, and note that "Laps, positions, finish, results screen" is done for one car (positions get their real test with AI in prompt 03).
- `roadmap/open-questions.md`: add anything new you hit. Question 6 (race length) stays open.
- `prompts/README.md`: save this prompt as `prompts/02-handling-race-gamepad.md` if it isn't there already, mark 02 as Done, and add a placeholder row for 03 (multi-car contact, drafting, AI opponents).
- New ideas that come up go to `ideas/inbox.md`, not into code.
- No changelog entry yet: nothing has been released to players.

## Don't

- Don't add other cars, car-to-car contact, drafting or AI. That's prompt 03.
- Don't add audio, settings screens, rebinding UI, online play, accounts, XP or ranked.
- Don't download models, textures, fonts or sounds. Everything stays made in code.
- Don't add dependencies beyond what prompt 01 allowed without explaining why in your report. A major new dependency needs an ADR.
- Don't decide open questions in code beyond what this prompt decides. If you hit one, leave a `TODO(open-question #N)` comment and list it in your report.

## When you are done

1. List every file you created or changed with a one-line summary.
2. Show the handling benchmark table **before and after** tuning, and which targets H1–H8 pass, plus any target you changed and why.
3. Report lint, typecheck, test and build results, which Node version they ran on, and the headless browser check with the screenshot descriptions.
4. Say how the driving feels now compared with the problem list above, and what still needs a human playtest.
5. Suggest the scope of prompt 03. Expected: several cars, simple car-to-car contact and drafting in `shared/` with multi-car determinism tests, and AI opponents on inside, middle and outside lanes that draft and pull out to pass, Easy and Medium difficulty.
6. Commit with a clear message and push to the current branch.
