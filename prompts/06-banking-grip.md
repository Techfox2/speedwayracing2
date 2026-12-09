# Prompt 06: Make the banking hold the car

Copy everything below the line into a new Claude Code session opened on this repository.

---

You are continuing an original arcade oval-racing game. After prompt 05 the banking transition is smooth and keyboard steering is direct. The owner played that build and reports:

> "The steering on the straights feels a bit better, but the physics in the banking seem odd, against its purpose: I'm sliding out even though there is banking."

This is a **small, focused session**: make the banked turns do what banking is for (let the car carry speed through the turn) while keeping some skill in the turns. Nothing else.

## Read first

1. `CLAUDE.md`: follow every rule in it, including running all checks before committing.
2. `docs/playtests/2026-12-08-playtest-01.md` (the owner's notes).
3. `shared/src/car/physics.ts` (steering step 2 and grip/slide step 3), `shared/src/car/stock.ts` (`STOCK_LATERAL_GRIP` 26, `STOCK_BANKING_GRIP_GAIN` 30, `STOCK_SLIDE_YAW_FACTOR` 1.25, `STOCK_MAX_SLIP_ANGLE` 8°), `shared/src/track/track.ts` (`surfaceBankAt`, the eased banking blend), `shared/src/track/proving-oval.ts` (150 m turn radius, 18° turns, 120 m transition centred on each straight/turn boundary).
4. Targets in `docs/game-design/cars.md` (H1–H8, K1–K4), `docs/decisions/0003-custom-physics-in-shared.md`, open questions #34 and #35 in `roadmap/open-questions.md`.
5. `shared/src/testing/` (handling, draft and AI benchmarks) and `shared/src/ai/driver.ts` (how the AI decides its turn speed).

## What's wrong (analysis by the session that wrote this prompt; confirm it with numbers before fixing)

1. **Not enough grip for top speed in the turns, by design.** At 75 m/s on the 150 m turn the car needs about 37.5 m/s² of sideways grip (about 40 on the inside lane, about 36 on the outside). Grip is 26 + 30 × sin 18° ≈ 35.3. Prompt 02 did this on purpose so the turns "need a small lift" (H1). But it shows up as the car **sliding outward at full throttle on every lane**, which feels like the banking isn't working.
2. **The nose turns more than the tyres can follow.** The steering limit allows a turn rate of grip × 1.25 / speed (`slideYawFactor`), but step 3 only removes `grip × dt` of sideways velocity per step. So when grip runs out, the car **points into the corner while its velocity drifts out**: the "against its purpose" feeling.
3. **Prompt 05 made turn entry worse.** The 120 m eased banking blend is centred on the straight/turn boundary, so where the turn starts at **full curvature** (turns have no easing in, #35) the banking is only about half (≈ 9°). Grip is lowest at exactly the point where the demand jumps from zero to its maximum, so the slide starts at turn entry.

## What to do

### Make the banking hold

- **Banking must carry the car through the turn at full throttle.** Rework how banking adds grip so that a car at top speed with no draft holds any lane with steering alone. A model that follows the physics of a banked turn is welcome (the slope adds to what the tyres can hold, more the steeper the banking), as long as it stays simple, deterministic and goes through `shared/src/math/`.
- **Banking must clearly matter.** The same turn with no banking must need a big lift. Banking is the reason you can go fast here.
- **Fix turn entry.** The banking must be at (or very near) full where the curvature is full. Either move the banking blend so it finishes before the turn starts, or add **easing curves into and out of the turns** (spiral entries, open question #35) so curvature and banking build up together. Spiral entries are the better long-term fix, since real ovals have them and the future tracks in `ideas/backlog/2026-12-08-srl-series-and-track-roster.md` will need them. If you add them, update the track system, the track mesh, the checkpoints and the proving oval, and close #35.
- **Make running out of grip feel like understeer.** When a car asks for more turn than the grip allows, its nose and its path should stay roughly together and it runs wide gradually, instead of pointing in while sliding out. Small, readable slides (H4) are still welcome; the nose pointing far inside the direction of travel is not.
- **Optional, only if it stays simple:** gravity on the banking. A slow car on steep banking that isn't steering drifts gently down toward the inside. It's a real-world cue that makes banking feel physical. Skip it if it complicates the AI or breaks targets.

### Keep skill in the turns

Lifting no longer has to be needed at plain top speed. Skill comes from:

- **Speed above top speed** from the draft (up to about 80 m/s): flat out in a draft through the turn should push the car wide unless it lifts a little or takes a wider line.
- **Line choice**: the inside lane is shorter but tighter; at draft speed it should be the hardest to hold.
- **Smoothness**: sawing at the steering or turning in late still costs speed through scrub.

### Targets

Replace H1 with B1–B5 below, as tests (update `cars.md`):

| # | Target |
|---|---|
| B1 | At top speed (75 m/s, no draft), flat out, a driver holds each lane (inside, middle, outside) through both turns with steering only: drifts wide by at most **1 m**, slip angle stays small (state the limit), no wall contact. |
| B2 | **Turn entry**: no outward slide spike where the straight meets the turn; the worst slip angle at turn entry is no larger than in the middle of the turn. |
| B3 | **Banking matters**: on a test copy of the proving oval with the banking set to 0°, the same car must lift to about **75–85%** of top speed to hold the middle lane. |
| B4 | **Skill at draft speed**: at about 80 m/s (in a draft), flat out on the inside lane drifts wide by more than 2 m or touches the wall; lifting a little or using the middle/outside lane holds the line. |
| B5 | **Understeer, not pointing in**: when grip is exceeded, the angle between the nose and the direction of travel stays within a few degrees (state it) while the car runs wide. |

All other targets must still pass: H2, H4–H8, K1–K4, D1–D4 and A1–A5. Lap times will drop a little because the car carries more speed; keep H8 (22–30 s a lap). The AI picks its turn speed from the grip: update its model so it uses the new banking grip, then retune if A1–A5 need it (Medium should still be a fair fight for the bench driver).

Both golden hashes will change. Update them on purpose, following the tests' instructions, and say why.

## Checks

- `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm e2e` and `pnpm models:build --check` pass. If Node 26 can be installed, run them on it; if not, say so.
- Print, before and after, a trace through turn 1 at full throttle on each lane: speed, required versus available grip, slip angle and distance from the lane, every 10 m from 100 m before the turn to the turn's middle.
- Run `pnpm bench:handling` and `pnpm bench:ai` and include before and after tables.
- Headless browser check: a full-throttle lap on the middle lane with the autopilot, screenshots at `deviceScaleFactor: 2` at turn entry and mid-turn, no page errors.

## Docs to update in the same change

- `docs/game-design/cars.md` (B1–B5 replacing H1, the grip model), `docs/game-design/tracks.md` (banking and turn entry, spirals if added), `docs/decisions/0003-custom-physics-in-shared.md`, `docs/game-design/ai-opponents.md` if the AI's turn-speed model changed.
- `docs/playtests/2026-12-08-playtest-01.md`: under Follow-up, link this fix.
- `roadmap/open-questions.md`: close #35 if spirals are added; add anything new.
- `prompts/README.md`: save this prompt as `prompts/06-banking-grip.md` if it isn't there already and mark 06 as Done.
- No changelog entry: nothing has been released to players.

## Don't

- Don't change the look of the game (that's prompt 07: the design language), and don't add tracks, cars or features.
- Don't change keyboard steering (K1–K4) unless a target forces it; #34 stays open.
- Don't make the apron its own physics surface (#30) or add infield collisions (#31).
- Don't add dependencies.
- Don't decide open questions in code beyond what this prompt decides. If you hit one, leave a `TODO(open-question #N)` comment and list it in your report.

## When you are done

1. Confirm or correct the analysis above with your before-trace numbers.
2. Describe the new banking grip model and the turn-entry fix in a few sentences.
3. List every file you changed with a one-line summary.
4. Show the benchmark tables before and after, the turn traces, and which targets pass (B1–B5, H2, H4–H8, K1–K4, D1–D4, A1–A5).
5. Report the check results, the Node version, and the new golden hashes with why they changed.
6. Say what still needs a human playtest.
7. Commit with a clear message and push to the current branch.
