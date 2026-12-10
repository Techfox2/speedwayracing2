# Prompt 14: Track builder and editor, road courses, pit lanes and pit stops

Copy everything below the line into a new Claude Code session opened on this repository. Run it after prompt 13.

---

You are continuing an original arcade racing game set in a made-up league, the SRL, with two series (SRL Stock and SRL Open), four ovals, a two-axle tyre model with spins, cornering drag, tyre wear and a cel-shaded design language. This is a **large session in five parts**. The owner asked for all of it together:

1. **Track builder core**: one track spec format and a `track check` command, with the four existing ovals converted to it.
2. **Road-course track system**: right turns, chicanes, width changes, kerbs, run-off, barriers on both sides and gentle elevation, as builder pieces.
3. **Visual track editor**: a dev-only page to build and change ovals and road courses by hand.
4. **Road courses**: two new courses, built with the builder.
5. **Pit lanes and pit stops**: real pit lanes on every track and working pit stops that change tyres.

**Do the parts in order, and commit and push after each one** with all checks passing, so finished work is saved even if the session runs out of time. If a part can't be finished, commit what works, record what's missing as open questions, write it up in your report, and stop there rather than leaving later parts half-built on top of it.

This prompt runs **without stopping to ask the owner**. Every choice it needs is decided below; where something is still unclear, pick the option that best fits the docs, write down why, and list it in your report.

## Read first

1. `CLAUDE.md`: follow every rule in it.
2. `ideas/backlog/2026-12-10-track-builder.md`, `ideas/backlog/2026-12-10-pit-stops.md`, `ideas/backlog/2026-12-08-srl-series-and-track-roster.md`: the plans this prompt builds.
3. The track system: `shared/src/track/` (`types.ts`, `track.ts`, `oval.ts`, the four track files), `shared/src/race/` (`config.ts`, `laps.ts`, `race.ts`), `docs/game-design/tracks.md` ("How to add a track").
4. Physics and AI: `shared/src/car/` (physics, tyres, contact, draft), `shared/src/ai/`, ADRs 0003, 0007 and 0010, every target in `docs/game-design/cars.md`, `tracks.md` and `ai-opponents.md`.
5. The venue and look: `client/src/render/venue-layout.ts`, `venue.ts`, `track-mesh.ts`, `signage.ts`, `assets/source/models/venue_props_01.py`, `docs/art-and-audio/design-language.md`, ADR 0009.
6. `client/src/ui/start-screen.ts`, `client/src/hud/`, `client/src/game/session.ts`, the model viewer and style board pages (patterns for dev-only tools).
7. `roadmap/open-questions.md`, especially #6 (race length), #30 (apron), #31 (infield collisions), #49 (tyre wear in the menu), #38 (SRL name).

## Decisions (made by the owner or by this prompt)

- **The spec is the only source of truth for a track.** Generated `TrackDef`s are build output, never edited by hand.
- **Spec format**: a typed TypeScript spec per track (reviewable, type-checked) that can also be read and written as JSON by the editor. Record the format and the builder in a new **ADR 0011 – Track specs, builder and `track check`**, status Accepted.
- **Road courses come in two kinds**: a permanent **road course** for both series, and a **street circuit** for SRL Open only.
- **Elevation is gentle and simple**: hills and dips along the track, with gravity along the slope affecting speed. No jumps, no crests that unload the car. If elevation threatens the rest of the session, ship the road courses flat, record elevation as an open question, and carry on.
- **Track limits**: cutting a corner beyond the kerbs in a way that gains time gives a warning; the third warning in a race adds a **+3 s time penalty** to the race time, shown in the HUD and results. All rules live in `shared/`. Keep the numbers as named constants; ranked rules stay open.
- **Pit stops**: the player drives into the pit lane; an **automatic speed limiter** switches on at the pit-lane line; the car **stops itself** when it reaches its box; the service changes **four tyres or only the two right-side tyres** (oval strategy; on road courses four only), with a stop time from named constants; then the player drives out. No refuelling, damage repairs or pit crew mini-game.
- **Tyre wear in the menu (#49, decided)**: the start screen offers **Tyre wear: Normal (1×) / High (3×)**. At Normal a stop is never worth it in today's race lengths; at High a stop becomes a real strategy in the longest races.
- **Ranked stays out of scope**: nothing here changes ranked rules; record new ranked questions (track limits, pit rules) as open questions.

## Part 1: Track builder core

- **The spec**: a track is described as a list of high-level pieces (for example `straight`, `turn` with radius, angle, banking and spiral lengths, `kink`) plus width, apron, walls, checkpoints rules, series, lap choices, wear factor and venue theme. The existing `ovalTrack` helper becomes one way of producing a spec (an oval template), not a separate system.
- **The builder** turns a spec into the existing `TrackDef` and layout data, with **automatic closing**: one chosen piece (for example the back straight) is adjusted so the loop closes exactly, and the builder reports how far off it was.
- **Convert the four ovals to specs.** They must produce **identical** track data: every golden hash stays the same, and a test compares the old and new data for each track.
- **`pnpm track check <id>`** (and `--all`) prints a report and writes pictures to an ignored output folder:
  - **shape**: closes, no self-crossing, no jumps in curvature, banking, width or height, checkpoints valid;
  - **corners**: a numbered list with radius, angle, banking, and predicted corner speed per class;
  - **driving**: predicted lap time per class (from the handling bench), the per-track targets it meets;
  - **AI**: a short AI race summary per class (finish, valid laps, overtakes, contact, spins);
  - **performance**: the venue's draw calls and triangles against the Low budget;
  - **pictures**: a top-down SVG map with corner numbers, corner speeds and checkpoints, plus a few rendered views (grid, a corner, wide venue) from the real renderer.
- **Templates** for each track type in the roster (short oval, tri-oval, superspeedway, flat oval, egg-shaped oval, roval, road course, street circuit), so a new track starts from sensible numbers.
- Document "How to add a track" in `tracks.md` as the spec → `track check` → adjust loop.
- **Commit and push** ("Prompt 14 part 1: track specs, builder and track check").

## Part 2: Road-course track system

Extend the track system in `shared/` so specs can describe road courses. Every feature is a builder piece and goes through `track check`:

- **Right-hand turns** and **chicanes** (left-right or right-left pairs). Banking works for turns in either direction (the higher edge is always the outside of the turn), including flat and slightly negative-cambered corners.
- **Width changes** along the track, with smooth transitions.
- **Kerbs** on the inside and outside of corners, as their own surface (more grip than grass, less than track, a little bumpy in feel, readable in the cel-shaded style).
- **Run-off** beyond the track edge: grass and gravel (gravel slows a car hard), then a **barrier**. Road courses need boundaries on **both sides**; walls can sit close (street circuits) or far (road courses). Barrier collisions reuse the wall rules.
- **Elevation**: gentle height changes along the track, smooth (no steps in height or slope), with gravity along the slope in the physics. Banking and elevation combine in the shared surface function, which physics, mesh and car pose all keep using.
- **Lap validation and track limits** for any layout: checkpoints generated from the layout, corner-cut detection and the warning/penalty rule above.
- **AI on any layout**: a racing line generated from the track data (for example a simple minimum-curvature or apex-seeking line within the track width), braking points from each class's grip and the planned corner speed, and passing in braking zones and on straights. No per-track code: per-track tuning only through track data.
- **Tests**: surface continuity across every new piece type (like `surface.test.ts`), right and left turns behave as mirror images, kerbs and gravel behave as described, elevation changes speed correctly, corner-cut detection, AI lines stay inside the track. All existing ovals' golden hashes stay unchanged in this part.
- **Commit and push** ("Prompt 14 part 2: road-course track system").

## Part 3: Visual track editor

A **dev-only** page (not in the production build), for example `client/editor.html`, in the style of the model viewer:

- Open any track spec, or start a new one from a template.
- A top-down view of the track: select pieces, change their numbers in a side panel (radius, angle, length, banking, width, kerbs, run-off, elevation), drag handles for the main shape, insert and delete pieces, and see the loop close automatically.
- A live 3D preview of the track and its venue in the game's look.
- **Drive it** straight away with the real physics and either car, and run a quick AI race.
- Shows the `track check` warnings live (loop doesn't close, banking jump, corner too tight for a class, checkpoint problems).
- **Save** writes the spec file in the repo's format (in dev, via the Vite dev server), so a person can build a track and commit it.
- It must not import real circuit maps or trace real tracks.
- Document how to use it in `tracks.md` and `tools/README.md`.
- **Commit and push** ("Prompt 14 part 3: visual track editor").

## Part 4: Road courses

Build two courses with the builder, each with an **original layout and a made-up name** (check that neither matches a real circuit), and run `track check` on both:

| Course | Series | Length (about) | Character |
|---|---|---|---|
| **Road course** | SRL Open and SRL Stock | 3.5–4.5 km | A permanent circuit in open country: a long main straight with the pit lane, a heavy braking zone into a hairpin, fast sweepers, a chicane, gentle elevation, wide run-off with gravel |
| **Street circuit** | SRL Open only | 2.5–3.2 km | City streets: walls close on both sides, 90° corners, a tight hairpin, one long boulevard straight, little run-off, a city venue in the spirit of the owner's stylised low-poly city mood reference (feel only, nothing copied) |

- **Venues**: generalise the venue layout so it works for any layout (prompt 08 did ovals only): pit building and grandstands along the pit straight, grandstands at the key corners, marshal posts, signage, scenery. The street circuit gets city blocks, shop fronts with made-up names, barriers and fences along the walls, all following the design language and its shape rules. Both stay within the Low performance budget (report per course).
- **Lap choices** per course and class aimed at about 1.5, 3 and 5 minutes; a wear factor tuned so W3 holds (#6 stays open).
- **Targets** (add as tests, per course and class where it applies):

| # | Target |
|---|---|
| R1 | **Braking matters**: the heavy braking zone needs hard braking in both classes; braking too late runs wide or into the run-off. The open-wheel car's harder braking (O4) shows clearly here. |
| R2 | **Corner variety**: the course has slow, medium and fast corners (state the predicted speeds); the open-wheel car's downforce advantage is largest in the fast ones. |
| R3 | **Kerbs and run-off**: using the kerbs is slightly faster than not; cutting further (beyond the kerbs) triggers a track-limits warning; gravel costs clearly more time than grass. |
| R4 | **Street walls punish**: on the street circuit, touching a wall costs clearly more than a kerb mistake, and a hard hit can spin the car. |
| R5 | **AI**: A1–A6 hold on both courses for each allowed class (every car finishes, valid laps, overtakes happen, contact and spins stay low). |
| R6 | **Open faster**: the open-wheel car laps clearly faster than the stock car on the road course (state the margin). |

- **Start screen**: the track cards show road courses too (map drawn from the track data, type "Road course" / "Street circuit"), filtered by series as now.
- **Commit and push** ("Prompt 14 part 4: road courses").

## Part 5: Pit lanes and pit stops

### Rework the pit zones

Today the pit road, pit wall and stalls are scenery only, and a car can drive through them (open question #31). Make the pit lane real:

- The pit lane is part of the **track spec**: entry point (leaving the track before the last corner or on the final straight), the pit road along the pit straight with a **speed limit**, one **box per car** (12), and the exit merging back onto the track after the first corner. On ovals it runs along the infield side of the front straight; on road courses along the main straight.
- The pit road is a real driving surface in the shared surface function, with a **pit wall** between it and the track that cars collide with, and walls or barriers at entry and exit so cars can't cut across. Close #31 for the pit wall and pit buildings (infield objects elsewhere can stay as they are if they're out of reach; state which).
- The venue's pit building, garages, pit wall and box markings are rebuilt from the pit-lane data, following the design language.
- **Lap validation**: a lap through the pit lane counts; the timing line extends across the pit lane.

### Pit stops

- **Entering**: the player drives into the pit entry. At the pit-lane line the **speed limiter** switches on automatically (HUD shows it); at the exit line it switches off.
- **Stopping**: the car steers and brakes itself into its box only for the final few metres (a light assist), stops, and the **service** runs: **four tyres**, or **right-side tyres only** on ovals (the player picks with a key while approaching or in the lane, shown in the HUD; default four). Stop times are named constants (state them, for example about 6 s for two tyres and 10 s for four, plus the time lost in the lane).
- **Service** uses `fitFreshTyres` (for four) or a two-tyre version (for the right side), both pure functions in `shared/`.
- **AI pit strategy**: from its tyre wear, the laps left and the time a stop costs, each AI decides whether and when to stop and which service to take, staggered so not everyone stops on the same lap. At Normal wear in today's race lengths the AI doesn't stop.
- **HUD**: a "PIT" indicator in the pit lane with the limiter and service choice, a stop timer during the service, the tyre panel refreshing, and a gentle "box this lap?" hint when the tyres are near the cliff. **Results**: stop count per car.
- **Start screen**: the **Tyre wear: Normal / High** choice (#49), remembered like the other choices.

### Pit targets

| # | Target |
|---|---|
| P1 | **Pit lane is safe and contained**: no car can leave the pit lane except at the exit, or cross from the track into the pit lane except at the entry; the pit wall stops cars like a wall. |
| P2 | **Stop cost**: a stop (lane plus service) costs about the time you'd expect on each track; state the loss per track for two and four tyres. |
| P3 | **Strategy works**: at **High** wear in the longest race on the Proving Oval and Brinecliff, a well-timed one-stop beats no stop; at **Normal** wear no stop is faster in every race. |
| P4 | **Right-side stops**: on ovals, a right-side-only stop is quicker and nearly as good as four tyres late in a race (because the right side wears faster). |
| P5 | **AI**: at High wear the AI stops at sensible times, staggered, with no pit-lane collisions; A1–A6 still hold in races with stops. |
| P6 | **Deterministic**: races with stops replay exactly; add golden hash tests for a High-wear race with stops. |

The pit lane changes the ovals' collision geometry, so **the ovals' golden hashes may change in this part**: update them on purpose and say exactly why. Tracks without the pit lane in use must still drive the same on the racing surface (compare lap times before and after).

- **Commit and push** ("Prompt 14 part 5: pit lanes and pit stops").

## Checks (after every part)

- `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm e2e` and `pnpm models:build --check` pass. If Node 26 can be installed, run them on it; if not, say so.
- `pnpm track check --all` passes for every track.
- Extend the e2e tests: a race on each road course with AI; a High-wear race on the Proving Oval where the autopilot makes a pit stop; the tyre-wear choice surviving a reload. No console errors.
- Screenshots at `deviceScaleFactor: 2`: the editor with a road course open; each road course's grid, a braking zone, and a wide view; a car stopped in its pit box with the stop timer; the start screen with road courses. Low and High where it matters. Describe them.

## Docs to update in the same change

- `docs/game-design/tracks.md` (specs, builder, `track check`, editor, road-course features, the two courses, pit lanes), `cars.md` (kerbs, gravel, elevation, track limits), `game-modes.md` (pit stops, tyre wear choice, track limits), `ai-opponents.md` (racing lines on any layout, braking, pit strategy), `controls.md` (pit service key), `design-language.md` (road-course and street venues, pit lane, new HUD elements).
- New ADR 0011, ADR 0003 (elevation, kerbs, gravel), `tools/README.md` (editor and `track check`).
- The three backlog ideas: mark what's built and link the docs.
- `roadmap/roadmap.md`, `roadmap/open-questions.md` (#31 and #49 closed or updated; new ranked questions for track limits and pits; anything else new).
- `prompts/README.md`: save this prompt as `prompts/14-track-builder-road-courses-pit-stops.md` if it isn't there already, mark 14 as Done (or which parts are done), and keep the placeholder row for 15.
- New ideas go to `ideas/inbox.md`. No changelog entry: nothing has been released to players.

## Don't

- Don't change the cars' physics model beyond what elevation, kerbs and gravel need; existing handling targets must keep passing.
- Don't add refuelling, damage, safety cars or yellow flags, tyre compounds, a championship mode, audio or a player-facing track editor.
- Don't use real circuit names or layouts, or real brands; don't download models, textures or maps.
- Don't add dependencies beyond what earlier prompts allowed without explaining why in your report. A major new dependency needs an ADR.
- Don't decide open questions in code beyond what this prompt decides. If you hit one, leave a `TODO(open-question #N)` comment and list it in your report.

## When you are done

1. For each part: done or not, its commit, and anything left open.
2. List every file you created or changed, grouped by part.
3. For each road course: name, series, length, corners, elevation, lap times per class, lap choices, venue, and R1–R6 results.
4. Pit stops: stop times per track, P1–P6 results, and the AI strategy in a High-wear race.
5. Report the check results, the Node version, `track check --all` results, performance per new track, and every golden hash that changed with why.
6. Describe the screenshots and say what needs a human playtest.
