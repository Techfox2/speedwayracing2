# Prompt 15: Pit lanes and pit stops, and road-course AI racecraft

Copy everything below the line into a new Claude Code session opened on this repository.

---

You are continuing an original arcade racing game set in a made-up league, the SRL. Prompt 14 built the track specs, builder and `track check`, the road-course track system, a visual track editor and two road courses (Fernhallow Park and Port Vellamy). It stopped before its **Part 5 (pit lanes and pit stops)** because the road-course AI targets (R5) weren't fully met (open question #55).

This session does two things, in this order:

- **Part A: pit lanes and pit stops**, exactly as prompt 14's Part 5 describes, on every track including the road courses.
- **Part B: road-course AI racecraft**, to close #55 as far as it can be closed cleanly.

**Commit and push after each part** with all checks passing. **A target that isn't met in one part must not block the other part**: commit what works, record the gap as an open question, mark the affected tests `todo` with the reason (as prompt 14 did), and carry on. This prompt runs **without stopping to ask the owner**: where something is unclear, pick the option that best fits the docs, write down why, and list it in your report.

## Read first

1. `CLAUDE.md`: follow every rule in it.
2. **`prompts/14-track-builder-road-courses-pit-stops.md`**: its "Decisions" section and its **Part 5** are the spec for Part A. Follow them as written, with the additions below.
3. `ideas/backlog/2026-12-10-pit-stops.md`, `docs/game-design/tracks.md` (specs, builder, road-course features, the two courses), ADR 0011.
4. `shared/src/track/` (specs, builder, road pieces, layout), `shared/src/race/` (laps, track limits, race, config), `shared/src/car/` (physics, tyres with `fitFreshTyres`), `shared/src/ai/` (driver, racing line, skill), `shared/src/testing/` (benches, `track-check`).
5. `client/src/render/` (venue and road-venue layouts, signage), `client/src/hud/`, `client/src/ui/start-screen.ts`, `client/src/editor/`.
6. `roadmap/open-questions.md`: #55 (road-course AI), #31 (infield collisions), #49 (tyre wear in the menu), #6 (race length), #36 (cool-down), #50 (tyre wear on some tracks).

## Part A: Pit lanes and pit stops

Do **Part 5 of prompt 14** in full: real pit lanes in the track spec with a speed limit, a box per car and a pit wall cars collide with (closing #31 for the pit area); the venue's pit buildings rebuilt from the pit-lane data; laps through the pit lane counting; the automatic limiter, the short assist into the box, the four-tyre or right-side-only service (right-side only on ovals); the AI pit strategy; the HUD and results changes; and the **Tyre wear: Normal / High** choice on the start screen (#49). Targets P1–P6 as written there.

Additions to prompt 14's Part 5:

- **Pit lanes on all six tracks**, including **Fernhallow Park** (along its main straight) and **Port Vellamy** (a tight street pit lane; if the street layout makes a full lane impractical, explain the compromise you chose).
- **Built with the builder**: the pit lane is part of each track's spec and goes through `track check`, which gains pit-lane checks (lane inside its walls, entry and exit don't cross the racing line except where they merge, boxes fit, speed limit set) and draws the pit lane on the map.
- **The editor** shows and edits the pit lane (entry, exit, box count, speed limit) with the same live warnings.
- **P3 on road courses too**: at High wear in the longest race on Fernhallow, report whether a stop beats no stop for each class. It's not a target there yet, because road-course races are short (lap choices start at 1 lap; #6), just a measurement.
- **Golden hashes** of tracks whose collision geometry changes will change: update them on purpose and say exactly why. Show that lap times on the racing surface are unchanged when no car uses the pit lane.

**Commit and push** ("Prompt 15 part A: pit lanes and pit stops").

## Part B: Road-course AI racecraft (#55)

Prompt 14 found on the road courses:

- **A2 fails**: Fernhallow stock averages 17.5 overtakes per race (target 20); the open class has as few as 7 (Fernhallow) and 6 (Port Vellamy), target 10.
- **A4 fails for the open class**: Medium is 2–3.5% faster than Easy on its own but rarely gets past after lap 1.
- **A1 fails for the open class at Fernhallow**: the bench test driver doesn't finish cleanly in traffic.

Road-course passing works differently from ovals: most passes happen **under braking into slow corners** and on the exit onto long straights, not in the draft through a banked turn. Teach the AI that, without giving it any grip or speed advantage:

- **Braking-zone passes**: when it's close behind on the approach to a slow corner, move to the inside early and brake a little later than the car ahead (within its own grip limit), committing once alongside; the car being passed gives room when a car is clearly alongside on the inside.
- **Exit passes**: take a wider entry and earlier throttle to get a better exit onto a long straight, then use the draft (weak for the open car, but present) to pull alongside before the next braking zone.
- **Defending, lightly**: a car under attack may cover the inside into a braking zone once, not weave.
- **Skill differences show**: Medium uses these chances more and better than Easy (more willing to commit, later and more accurate braking), so A4 holds in the open class.
- **Clean racing stays**: A3 (contact) and A6 (spins) must keep holding; no dive-bombs that end in contact.
- **The bench test driver**: fix whatever makes it fail A1 in open-wheel traffic at Fernhallow (for example traffic awareness on corner entry), without changing the racing physics.

Targets: A2 (20 per race for stock, 10 per race for open on both courses), A4 (Medium beats Easy, both classes), A1 (every car finishes with valid laps, including the test driver). If one can't be met cleanly, keep the best clean result, record why under #55, and keep the test `todo` with the reason.

Re-check the ovals: the AI changes must not break A1–A6 on the four ovals (rerun the AI bench everywhere).

**Commit and push** ("Prompt 15 part B: road-course AI racecraft").

## Checks (after each part)

- `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm e2e`, `pnpm models:build --check` and `pnpm track check --all` pass. If Node 26 can be installed, run them on it; if not, say so.
- Extend the e2e tests: a High-wear race on the Proving Oval and one on Fernhallow where the autopilot makes a pit stop; the tyre-wear choice surviving a reload. No console errors.
- Run `pnpm bench:ai` (every track, both classes) before and after Part B and include the tables.
- Screenshots at `deviceScaleFactor: 2`: a car stopped in its box with the stop timer (an oval and Fernhallow), the pit lane in the editor, the start screen with the tyre-wear choice, and an AI braking-zone pass on Fernhallow. Describe them.

## Docs to update in the same change

- `docs/game-design/tracks.md` (pit lanes in specs, `track check` and the editor), `game-modes.md` (pit stops, tyre wear choice), `ai-opponents.md` (pit strategy, road-course racecraft, new bench tables), `controls.md` (pit service key), `design-language.md` (pit lane and new HUD elements), ADR 0011 (pit-lane pieces).
- `ideas/backlog/2026-12-10-pit-stops.md` and the SRL backlog idea: mark what's built.
- `roadmap/roadmap.md`, `roadmap/open-questions.md` (#31 and #49 closed; #55 updated or closed; new ranked questions for pit rules; anything else new).
- `prompts/README.md`: mark prompt 14 as done (part 5 carried out in prompt 15), save this prompt as `prompts/15-pit-stops-road-course-ai.md` if it isn't there already, mark 15 as Done (or which parts are done), and keep the placeholder row for 16.
- New ideas go to `ideas/inbox.md`. No changelog entry: nothing has been released to players.

## Don't

- Don't change the cars' physics or give the AI any grip, speed or braking advantage.
- Don't add refuelling, damage, safety cars or yellow flags, tyre compounds, a championship mode, audio or new tracks.
- Don't add dependencies beyond what earlier prompts allowed without explaining why in your report. A major new dependency needs an ADR.
- Don't decide open questions in code beyond what this prompt (and prompt 14's decisions) decide. If you hit one, leave a `TODO(open-question #N)` comment and list it in your report.

## When you are done

1. For each part: done or not, its commit, and anything left open.
2. List every file you created or changed, grouped by part.
3. Pit stops: stop times per track (two and four tyres), P1–P6 results, the Fernhallow High-wear measurement, and how the AI pitted in a High-wear race.
4. Road-course AI: the bench tables before and after, and A1, A2, A4 (plus A3, A6) per course and class; oval results unchanged or still passing.
5. Report the check results, the Node version, `track check --all` results, and every golden hash that changed with why.
6. Describe the screenshots and say what needs a human playtest.
