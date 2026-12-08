# Prompt 03: Several cars, contact, drafting and AI opponents

Copy everything below the line into a new Claude Code session opened on this repository.

---

You are continuing an original arcade oval-racing game. After prompts 01 and 02 there is one car with tuned arcade physics (handling targets H1–H8), a race flow (countdown, N laps, lap validation, results) and keyboard plus gamepad input. This session turns it into a real race against AI opponents. That's the last big piece of M1 ("a 3–5 minute race against AI that playtesters want to replay").

Work in this order. Each step builds on the one before:

1. **Several cars in the simulation** and simple **car-to-car contact**.
2. **Drafting** (slipstream).
3. **AI opponents** (Easy and Medium).
4. **Client**: grid of AI cars, live positions, full results.

## Read first

1. `CLAUDE.md`: follow every rule in it, including running all four checks before committing.
2. `prompts/02-handling-race-gamepad.md` and the code it produced, especially `shared/src/car/`, `shared/src/race/` (`createRace`, `stepRace`, `racePositions`, `raceResults`, `simulateRace`, grid slots), `shared/src/testing/` (handling benchmark and automatic driver) and `client/src/game/session.ts`.
3. `docs/decisions/0003-custom-physics-in-shared.md` (pure, fixed-step, deterministic, all maths through `shared/src/math/`).
4. `docs/game-design/ai-opponents.md`, `cars.md` (the Draft stat), `game-modes.md` (quick race), `docs/systems/multiplayer.md` (why contact must be deterministic).
5. `roadmap/roadmap.md` (M1) and `roadmap/open-questions.md`.

## Decisions this prompt makes (the owner has approved them by running this prompt)

- **AI lives in `shared/`, as pure seeded code.** An AI driver is a function from the race state, its own memory, its difficulty and a seed to a `CarInput`, with no clock, no global randomness and no I/O. Reason: a race with AI must replay exactly from the human inputs plus the seed (so the server can check results later), and online casual lobbies may fill empty slots with AI run on the server. The client only calls it. Record this in a new **ADR 0007 – AI opponents as pure seeded code in `shared/`**, status Accepted, and update the `client/` and `shared/` READMEs, which currently put offline AI in the client.
- **Seeded random numbers:** one small deterministic random-number generator in `shared/` (integer maths only, through the maths module). Every source of AI variety (lane choice, mistakes, reaction delays) draws from it. A race config carries the seed.
- **Car contact for M1 is simple bump and push:** cars are treated as simple shapes (for example a capsule or rounded box per car), overlaps are pushed apart, some speed is exchanged or lost, and side-by-side rubbing slows both cars a little. No damage, no spins, no flips. This answers the "How detailed is car-to-car contact in M1?" question in ADR 0003. Whether there's damage later stays open (`cars.md`).
- **No rubber-banding in this prompt.** AI cars use exactly the same `CarParams` and physics as the player; difficulty comes only from how well they drive. Whether Easy gets mild catch-up later stays an open question in `ai-opponents.md`. Don't close it.
- **AI drivers are labelled by number** for now (for example "Car 4"). Named drivers and personalities stay an open question.

## Part 1: Several cars and contact (`shared/`)

- `stepRace` already steps several cars. Add a **contact pass** after every car has stepped: find overlapping pairs, resolve them in a fixed order (for example by car id) so the result is the same every time, and apply the bump-and-push rules above. Wall rules still apply to each car after contact, so a push can never put a car through the wall.
- Contact constants (how hard cars push apart, speed lost per bump, rubbing drag) are named constants in `shared/`, per car class where it makes sense.
- Record contacts in the race state (for example a per-car contact counter or a list of the step's contacts) so the client can react later (sound, vibration) and the benchmark can count them.
- Tests:
  - two cars driving into each other separate and never end a step overlapping by more than a small tolerance;
  - a car pushed toward the wall stays inside it;
  - side-by-side rubbing slows both cars;
  - a car hit from behind gains a little speed and the hitting car loses some (an arcade "bump draft"; keep it small);
  - **multi-car determinism**: a 12-car race with fixed inputs gives the same final hash every run, and a new golden hash test for a multi-car race (with the same "how to update on purpose" comment as the existing one).

## Part 2: Drafting (`shared/`)

- A car close behind another, roughly in line with it, gets **less air drag**. The effect grows the closer and more directly behind it is, and fades smoothly to nothing at the edges of a draft zone. Use a cone or a box behind each car, not a hard on/off switch.
- Optionally, the lead car of a close pair gets a very small drag reduction too (two cars together go faster than one alone). If you add it, keep it much smaller than the trailing car's gain.
- Draft strength, zone length and width are car-class stats (`cars.md` already lists "Draft" as a stat).
- Expose a per-car "draft amount" (0..1) in the state so the HUD can show it later.

### Draft targets

Turn each into a test, using the benchmark tools from prompt 02 extended to several cars:

| # | Target |
|---|---|
| D1 | A car in a close draft on the back straight gains clearly on the car ahead: it closes a gap of about 1–2 car lengths and can pull alongside before the next turn. |
| D2 | A car that pulls out of the draft late on a straight can complete a pass by the turn **if** it had a run; with no run, staying behind is faster. Passing should be possible but take some skill. |
| D3 | A line of 2–3 cars drafting each other laps faster than a car alone. |
| D4 | The solo handling targets **H1–H8 still pass** (drafting must not change how one car drives alone). |

Prompt 02 found that lifting in the turns is only about 1% faster than flat out. Note in your report whether drafting and traffic make throttle control matter more, but don't retune solo handling in this prompt unless a target fails.

The new contact and draft physics will change the existing golden hashes only if they affect a single car. If the solo golden hash changes, explain why.

## Part 3: AI opponents (`shared/`)

Follow `docs/game-design/ai-opponents.md`. Implement **Easy** and **Medium** only; Hard and Pro come later.

- **Racing lines**: inside, middle and outside lanes from the track data (no hand-placed points per track; it must work for any track the track system can describe). Each AI picks a preferred lane from its seed and can change lanes.
- **Speed control**: lift in the turns based on what the car can actually take (using the track's curvature and banking and the car's grip), with skill deciding how close to the limit it drives.
- **Drafting**: tuck in behind a car on the straights when that's faster.
- **Passing**: pull out of the draft near the end of a straight into a lane with space; give up a pass that won't work.
- **Traffic awareness**: don't steer into a car alongside; leave room; brake or lift rather than ram the car ahead.
- **Mistakes**: occasional small errors (a slightly late lift, running a little wide, a missed draft), more often on Easy. Mistakes must never look absurd (no driving into the wall on purpose, no stopping).
- **Recovery**: an AI that ends up on the grass, against the wall or facing the wrong way gets back on track and continues.
- **Difficulty table**: put the Easy and Medium parameters (line accuracy, reaction delay in steps, how close to the grip limit, draft use, mistake rate) in one table of named constants, matching the table in `ai-opponents.md`.
- AI outputs analogue `CarInput` directly; keyboard smoothing doesn't apply to it.
- **Race config** gains: number of AI cars, AI difficulty, seed, and the player's grid slot. M1 asks for **5–11 opponents**; allow a small set of choices (for example 5, 7 and 11), with the default in one constant. **Default player grid slot: the back of the grid**, so the player has to race through traffic. Keep it as one constant, easy to change after playtests.
- `simulateRace` takes the human inputs only; AI inputs are regenerated from the seed. Add a determinism test: the same config, seed and human inputs give the same results and hash every run.

### AI benchmark and targets

Add an AI race benchmark (for example `pnpm bench:ai`) that runs many full races headless with several seeds and prints, per difficulty: average finishing spread, overtakes per race, contacts per car per lap, laps on grass or against the wall, cars that didn't finish, and invalid laps. Turn these into tests (use a handful of seeds so the test suite stays fast):

| # | Target |
|---|---|
| A1 | In a 10-lap race with 11 AI cars, **every AI car finishes** with only valid laps, across at least 20 seeds. No car gets stuck. |
| A2 | **Overtakes happen**: positions change several times per race among the AI, not just a procession. |
| A3 | **Contact is rare**: low contacts per car per lap. AI cars don't pile into each other at the start or in the turns. |
| A4 | **Medium beats Easy**: in mixed races, Medium cars finish ahead of Easy cars on average. |
| A5 | **Rough balance**: the benchmark's best solo driver (from prompt 02), placed at the back of the grid, wins most races against Easy and finishes around the middle against Medium. This is a starting target; adjust it and explain if it doesn't feel right. |

Put the before/after benchmark tables in your report.

## Part 4: Client

- **Start screen**: add choices for the number of opponents and the AI difficulty next to the lap count. The seed is picked at random when a race starts (the client may read the clock or a random source for this one value) and shown in the debug overlay, so a race can be reproduced.
- **Cars**: draw every car with the existing low-poly car mesh, each in a different original colour from the palette, with the player's car clearly recognisable. A small number marker above each AI car is enough for now.
- **Live positions**: the race HUD shows the player's position ("P4 / 8"), and a compact standings list (position, car label, gap to the car ahead) that updates during the race. Keep it readable at a glance; it can be hidden with a key you add to `controls.md`.
- **Draft indicator**: a simple meter or icon in the HUD that shows when the player is drafting, using the per-car draft amount.
- **Results screen**: the full classification (position, car, total time or "+N laps", best lap), with the player's row highlighted. "Race again" keeps the same settings with a new seed.
- **Performance**: with 12 cars the physics must still hold 60 steps per second. Report the time per physics step for 12 cars (in the browser and in Node).
- Plain HTML/CSS overlays only. Don't download models, textures or fonts.

## Checks

- `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` and `pnpm e2e` pass from a clean clone. If Node 26 can be installed in your environment, run them on it; if not, say so (prompts 01 and 02 could only use Node 22).
- Extend the end-to-end test: start a 3-lap race with 7 AI opponents, let the scripted driver finish, and confirm the results screen lists 8 cars, with every lap valid, and no console errors. Take one screenshot during the race (several cars in view, standings visible) and one of the results screen, and describe them.

## Docs to update in the same change

- `docs/game-design/ai-opponents.md` (what is implemented, the difficulty table), `cars.md` (draft and contact stats), `game-modes.md` (quick race with AI), `controls.md` (new keys).
- `docs/decisions/0003-custom-physics-in-shared.md`: contact and drafting in the physics model; close its contact open question.
- New `docs/decisions/0007-...md` and the ADR index.
- `docs/systems/multiplayer.md`: note that contact and AI are deterministic and seeded, which supports server simulation later.
- `roadmap/roadmap.md`: tick "Basic AI (follow line, draft, pass) — 5–11 opponents" if A1–A5 pass, and update the positions note.
- `roadmap/open-questions.md`: add anything new. Keep #6 (race length) open.
- `ideas/inbox.md`: the drafting example idea is now partly built; mark it so (don't move it to `shipped/`: nothing has been released). New ideas go here too.
- `prompts/README.md`: save this prompt as `prompts/03-multi-car-drafting-ai.md` if it isn't there already, mark 03 as Done, and add a placeholder row for 04.
- No changelog entry yet: nothing has been released to players.

## Don't

- Don't add Hard or Pro AI, named AI drivers, rubber-banding, damage, pit stops or new tracks.
- Don't add audio, menus beyond the start-screen choices, settings screens, online play, accounts, XP or ranked.
- Don't change the solo handling to make AI easier to write. If an AI target needs a physics change, say why and keep H1–H8 passing.
- Don't add dependencies beyond what earlier prompts allowed without explaining why in your report. A major new dependency needs an ADR.
- Don't decide open questions in code beyond what this prompt decides. If you hit one, leave a `TODO(open-question #N)` comment and list it in your report.

## When you are done

1. List every file you created or changed with a one-line summary.
2. Show the handling, draft and AI benchmark tables, which targets (H1–H8, D1–D4, A1–A5) pass, and any target you changed and why.
3. Report lint, typecheck, test, build and e2e results, which Node version they ran on, the time per physics step for 12 cars, and the screenshot descriptions.
4. Say what racing against the AI is like now, what looks unnatural, and what needs a human playtest.
5. Suggest the scope of prompt 04. Expected: placeholder audio (engine, contact, crowd) made in code or properly licensed, a playtest build hosted somewhere easy to share, a short in-game "how to play", and fixes from the first human playtest.
6. Commit with a clear message and push to the current branch.
