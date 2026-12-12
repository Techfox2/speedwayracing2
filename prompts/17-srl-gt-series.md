# Prompt 17: SRL GT, a third series with four GT makes

Copy everything below the line into a new Claude Code session opened on this repository. Run it after prompt 16 (it uses the championship mode and the AI pace from prompt 16).

---

You are continuing an original arcade racing game set in a made-up league, the SRL, with two series (SRL Stock and SRL Open), four ovals and two road courses, a two-axle tyre model, tyre wear and pit stops, a track builder and editor, a championship mode and a cel-shaded design language. This session adds a **third series, SRL GT**: closed-roof GT race cars from **four invented makes**, each with its own look and its own stats, racing mainly on road courses. The owner wants it before the first public web release.

This session has **four parts**, in this order. **Commit and push after each part** with all checks passing. A target that isn't met in one part must not block the next: commit what works, record the gap as an open question, mark the affected tests `todo` with the reason, and carry on. It runs **without stopping to ask the owner**: where something is unclear, pick the option that best fits the docs, write down why, and list it in your report.

- **Part A: the GT physics class and the four makes' stats** (`shared/`).
- **Part B: the four car models, makes and liveries.**
- **Part C: the series in the game**: car choice, AI, tracks, championship.
- **Part D: a new road course for the GT series**, built with the track builder.

## Read first

1. `CLAUDE.md`: follow every rule in it, especially originality.
2. **`assets/source/models/reference/gt-proportions.md`**: the four proportion sets (A–D), the owner's make name **CFT Racing**, the signature features to avoid, and the rule that the reference model files are never used. **Only the numbers in that file may be used.**
3. `ideas/backlog/2026-12-12-srl-gt-series.md`, `ideas/backlog/2026-12-08-srl-series-and-track-roster.md`, `prompts/10-srl-open-car.md` (how SRL Open was added; follow the same pattern).
4. `shared/src/car/` (physics, `stock.ts`, `open.ts`, tyres, contact, draft), ADRs 0003 and 0010, every handling target in `docs/game-design/cars.md`.
5. `shared/src/ai/`, `shared/src/race/` (config, championship from prompt 16), `shared/src/track/` (specs, builder, templates), `docs/game-design/tracks.md`, `ai-opponents.md`, `game-modes.md`.
6. `assets/source/models/` (car scripts, `lib.py`), `client/src/render/` (car kits, liveries, decals, toon), `docs/art-and-audio/design-language.md`, ADR 0009, `client/src/ui/`.
7. `roadmap/open-questions.md` (#6, #17, #26 and anything prompt 16 added).

## Decisions (owner, 2026-12-12, and this prompt)

- **Four makes, one per proportion set.** Set A is **CFT Racing** (owner's name). Invent the other three make names and short model names (for example "CFT Racing R-4"), each with an original badge drawn as our own SVG in the decal atlas. Check that no name matches or imitates a real car, motorsport or tuning brand (no near-misses like swapped letters of a real brand). Never state, in the game or the docs, which real car a proportion set came from (the reference file's provenance note is the only place).
- **Different stats, balanced.** Each make's stats follow from its layout and size (Set A: long and stable, strong at high speed; Set B: front-engine balanced, strong in medium corners; Set C: rear-engine, great traction and braking, lively rear; Set D: mid-engine, agile). They are **balanced so no make is fastest everywhere**: on each GT track the four makes' best clean laps are within about **1%** of each other, while each make is best somewhere (state where). This is the series' "balance of performance"; record the numbers in one table in `shared/`.
- **The GT class sits between the stock car and the open-wheel car**: some downforce (less than the open-wheel car), strong and stable braking, a moderate draft, contact less costly than open-wheel. Built on the two-axle tyre model as `CarParams` sets; per-make values may differ in mass distribution (front/mid/rear engine changes load transfer and rotation), grip balance, downforce, top speed, acceleration, braking and tyre wear.
- **Tracks:** SRL GT races on **Fernhallow Park, Port Vellamy, the new road course from Part D, Brinecliff Speedway and the Proving Oval**. Store which series each track hosts in the track data.
- **Car choice:** the player picks a make (and sees its strengths) in SRL GT; AI drivers each drive one make all season, spread across the four makes.

## Part A: GT physics class and the four makes

- A `gt.ts` (or similar) with the GT base class and the four make variants, all named constants, sizes from `gt-proportions.md` (length, width, wheelbase, track, tyre size, engine position) put into `shared/` so the models and physics agree.
- **Engine position matters** in a simple way: where the weight sits changes front/rear load, how load transfers under braking and throttle, and how readily the rear rotates (Set C rotates most, Set A least).
- Downforce: some, growing with speed, less than the open-wheel car.

### Targets (add as tests; update `cars.md`)

| # | Target |
|---|---|
| G1 | **Between the classes**: on Fernhallow and Brinecliff a clean GT lap is faster than the stock car and slower than the open-wheel car (state the margins). |
| G2 | **Balanced makes**: on each GT track the four makes' best clean laps are within about 1% of each other (state the table). |
| G3 | **Different strengths**: each make is fastest in at least one measured category (top speed, acceleration 0–200 km/h, braking 200–80 km/h, fast-corner speed, hairpin exit) or on at least one track; state the table. |
| G4 | **Character from layout**: Set C (rear-engine) has the best traction out of slow corners and rotates most on lift-off; Set A is the most stable under braking; Set D changes direction fastest in the chicane (state the measures). |
| G5 | **Still drivable**: S1–S8, K1–K4, D-A targets from prompt 16, C1–C5 and W1–W6 hold for every make, on keyboard and gamepad. |
| G6 | **Existing classes untouched**: the stock car's and open-wheel car's golden hashes and targets don't change. |

**Commit and push** ("Prompt 17 part A: GT class and four makes").

## Part B: Models, makes and liveries

- **Four original car models**, one script per make or one parametric script with four body styles (for example `car_gt_01.py`), building `.glb` files with two detail levels (under **10k triangles** near), wheel pivots that steer and spin, a visible helmet, and the livery materials. Sizes read from `shared/`, with a test per make that the model matches the physics size.
- **Each make looks clearly different** at a glance and from the chase camera: its own nose and grille form, light signature, roofline, side vents, rear and wing. Write each make's visual signature into `design-language.md`.
- **Avoid every signature feature listed in `gt-proportions.md`**, and anything else that would make a car recognisable as a real model. Follow the design language's shape rules (real proportions, chamfered edges, no raw primitives, detail as decals) and the toon outline categories.
- **Liveries**: at least 12 GT schemes from the palette, plus each make's "works" scheme; race numbers, made-up sponsor decals, the make's badge and the SRL GT badge. The player's car stays the easiest to spot.
- Add the cars to the model viewer and style board. `pnpm models:build` regenerates them; `--check` passes.

**Commit and push** ("Prompt 17 part B: GT models, makes and liveries").

## Part C: The series in the game

- **League**: add SRL GT to `shared/src/league.ts` with its badge; the start screen's series row shows three series.
- **Car choice**: in SRL GT the start screen (and the championship start) has a make row showing each make's name, badge and a short strengths line (for example "Stable at speed" / "Best traction"); remembered like the other choices.
- **AI**: the AI handles every make (its corner-speed and braking model uses each make's numbers); AI drivers are spread across the makes and keep their make all season; per-driver pace from prompt 16 still applies. A1–A6 hold on every GT track, plus the realistic road-course targets from prompt 16.
- **Lap choices** per GT track aimed at about 1.5, 3 and 5 minutes; tyre wear factors so W3 holds; pit lanes work for GT cars (P1–P6 still hold).
- **Championship**: an SRL GT calendar (the five tracks above, longer championship race lengths as prompt 16 set for the other series). The standings can also show a makes' table (points per make) if it's simple.
- **HUD, results, timing tower**: show the make badge next to each driver.

**Commit and push** ("Prompt 17 part C: SRL GT in the game").

## Part D: A new road course for SRL GT

Build one new road course **with the track builder** (spec → `pnpm track check` → adjust), to give the series a home track:

- An **original layout and a made-up name** (check it doesn't match a real circuit), about **3.5–5 km**, in a new environment that suits GT racing (for example hills and woodland, or a coastal cliff road), with elevation, a fast section, a slow technical section and a long straight with the pit lane.
- Venue built from the track data in the design language; within the Low performance budget.
- Available to SRL GT, and to SRL Open and SRL Stock if it suits them (state which and why).
- Targets: R1–R6 from prompt 14 for every class that races there; AI targets from prompt 16.

**Commit and push** ("Prompt 17 part D: new road course").

## Checks (after every part)

- `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm e2e`, `pnpm models:build --check` and `pnpm track check --all` pass. If Node 26 can be installed, run them on it; if not, say so.
- Extend the e2e tests: an SRL GT race on each GT track with mixed makes; the make choice surviving a reload; an SRL GT championship round. No console errors.
- Screenshots at `deviceScaleFactor: 2`: each of the four makes close up (front and rear three-quarter), a mixed GT grid, a GT race on the new road course, and the start screen with the make row. Low and High where it matters. Describe them, and say for each make why it doesn't resemble a real car.

## Docs to update in the same change

- `docs/game-design/cars.md` (GT class, the four makes and their stats table, G1–G6), `tracks.md` (the new course, which series race where), `game-modes.md` (SRL GT, make choice, GT championship), `ai-opponents.md` (GT AI), `design-language.md` (each make's visual signature, GT liveries).
- ADR 0010 (per-make parameters and engine position), `assets/README.md` (GT model scripts), `assets/source/models/reference/gt-proportions.md` (the final make names per set and the final dimensions).
- `ideas/backlog/2026-12-12-srl-gt-series.md` and the SRL roster idea: mark what's built.
- `roadmap/roadmap.md` (SRL GT before the web release), `roadmap/open-questions.md` (#17 ranked queues per series; anything new, for example whether balance of performance needs adjusting after playtests).
- `prompts/README.md`: save this prompt as `prompts/17-srl-gt-series.md` if it isn't there already, mark 17 as Done (or which parts are done), and keep the placeholder row for 18.
- New ideas go to `ideas/inbox.md`. No changelog entry: nothing has been released to players.

## Don't

- **Don't open, import, trace or copy the reference model files**, even if you find them somewhere; use only the numbers in `gt-proportions.md`.
- Don't use real car, manufacturer, team, sponsor or driver names, logos, light signatures or body shapes, or near-miss imitations of them.
- Don't change the stock car's or open-wheel car's physics or golden hashes.
- Don't add XP, levels, unlocks, purchases, ranked, online play, damage or audio.
- Don't add dependencies beyond what earlier prompts allowed without explaining why in your report. A major new dependency needs an ADR.
- Don't decide open questions in code beyond what this prompt decides. If you hit one, leave a `TODO(open-question #N)` comment and list it in your report.

## When you are done

1. For each part: done or not, its commit, and anything left open.
2. The four makes: names, badges, layout, final dimensions, stats table, where each is strongest, and how each looks.
3. List every file you created or changed, grouped by part.
4. Show the benches and which targets pass (G1–G6, the GT AI targets, R1–R6 on the new course, plus the existing targets).
5. The new road course: name, length, corners, elevation, lap times per class, venue.
6. Report the check results, the Node version, `track check --all`, performance, and every golden hash that changed with why.
7. Describe the screenshots and say what needs a human playtest.
