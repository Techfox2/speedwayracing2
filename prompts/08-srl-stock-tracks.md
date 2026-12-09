# Prompt 08: SRL Stock tracks: three new ovals and a track select

Copy everything below the line into a new Claude Code session opened on this repository.

---

You are continuing an original arcade oval-racing game set in a made-up league, the SRL (Simulated Racing League). After prompts 01–07 the game has one practice track (the Proving Oval), a stock car with tuned physics, AI opponents, and a finished cel-shaded design language. This session gives the **SRL Stock series its first real tracks**: three new ovals of clearly different types, a venue for each, and a track select on the start screen.

## Read first

1. `CLAUDE.md`: follow every rule in it.
2. `ideas/backlog/2026-12-08-srl-series-and-track-roster.md` (the series plan and track roster), `docs/game-design/tracks.md`, `docs/game-design/game-modes.md`.
3. `docs/art-and-audio/design-language.md` (all new venue work follows it: palette, toon shading and outline categories, shape rules, decals, signage) and ADR 0009.
4. The track system: `shared/src/track/` (`types.ts` with straight, arc and spiral segments, `track.ts`, `proving-oval.ts`), `shared/src/race/config.ts` (`TRACKS`, lap choices), and how checkpoints work in `shared/src/race/laps.ts`.
5. The physics and AI targets in `docs/game-design/cars.md` and `ai-opponents.md` (B1–B5, H2, H4–H8, K1–K4, D1–D4, A1–A5), `shared/src/testing/` benches, `shared/src/ai/driver.ts`.
6. The venue: `client/src/render/venue.ts`, `track-mesh.ts`, `signage.ts`, `assets/source/models/venue_props_01.py`, and where the Proving Oval layout is hard-wired (`PROVING_OVAL_LAYOUT`).
7. `roadmap/roadmap.md`, `roadmap/open-questions.md` (#6 race length, #30 apron, #31 infield collisions, #32 performance, #38 SRL name).

## The three tracks

Each track gets an **original layout and a made-up name** (propose names; check that none matches a real racetrack). Layouts are inspired by real *types* of oval, never traced from a real circuit.

| Type | Length (about) | Shape | Banking (about) | What it should feel like |
|---|---|---|---|---|
| **Short oval** | 0.5 mi / 800 m | Tight, almost round turns, short straights | 24–28° in the turns | Short laps, constant traffic, you must lift or brake for the turns; bumping is part of it |
| **Intermediate tri-oval** | 1.5 mi / 2.4 km | Two banked turns plus a gentle kink (a third, shallow left bend) in the middle of the front straight | 20–24° turns, about 6–10° on the kink | The series' standard track: flat out at top speed, but drafting and line choice decide passes; the inside lane at draft speed is the hard one |
| **Superspeedway** | 2.5 mi / 4 km | Very long, wide, sweeping turns, long straights, a tri-oval kink | 28–32° turns | Flat out everywhere; the race is decided by drafting in packs and lines of cars |

- Build every track from the existing segment types (straights, arcs, spirals into and out of every turn). If the tri-oval kink or wider tracks need anything new in the track system, add it in `shared/` with tests.
- Track **width** may differ per track (the superspeedway wider, the short oval narrower). Every per-track value lives in the track's data, never in code branches on a track id.
- **Checkpoints** for each track, following the same rules as the Proving Oval (an infield cut must miss a gate). If it's simple, generate them from the layout with a shared helper.
- The **Proving Oval stays exactly as it is** (it's the practice track). Its golden hashes must not change.

## Physics and AI on the new tracks

No new physics model; the banking grip model from prompt 06 should already make steeper banking hold more speed. Measure each track with the benches (extend `pnpm bench:handling` and `pnpm bench:ai` to run per track) and add tests for these targets:

| # | Target |
|---|---|
| T1 | **Short oval**: holding top speed into the turn is impossible; the best lap lifts or brakes to roughly 55–70% of top speed at the turn apex. Laps take roughly 18–24 s. |
| T2 | **Tri-oval**: flat out at top speed holds every lane through the turns and the kink (like B1); at draft speed the inside lane needs a lift (like B4). |
| T3 | **Superspeedway**: flat out everywhere in every lane, including at draft speed; a line of 3 or more drafting cars is clearly faster than a car alone (like D3, bigger effect). |
| T4 | **No new grip bugs**: B2 (no slide spike at turn entry) and B5 (understeer, not pointing in) hold on every track. |
| T5 | **AI on every track**: A1 (every car finishes, valid laps, no stuck cars), A2 (overtakes happen), A3 (contact stays rare) pass on each track, and A4 (Medium beats Easy) still holds. Tune per-track AI behaviour only through track data or general rules, never per-track code. |

If a target can't be met with the current car, explain why and propose the smallest change; don't retune the stock car in a way that breaks the Proving Oval targets.

## Race length per track

Open question #6 (race length) is still open. Give each track its own small set of lap choices aimed at about **1.5, 3 and 5 minutes** of racing (from its measured lap time), stored in the track data, with a default. Keep #6 open (the final numbers come from playtests), but update it with what you set.

## Venues

- **Generalise the venue** so it's laid out from any oval's track data instead of `PROVING_OVAL_LAYOUT`: grandstands along the front straight and around the turns, the start/finish gantry and timing tower at the line, pit road and garages along the front straight, infield buildings, light towers, fences, signage and scenery placed relative to the track.
- **Each track gets its own identity** through a small per-track theme in its data: for example a desert short track, a coastal tri-oval, a forest or plains superspeedway. Different environment colours (tuned to the palette, as the design language says), different scenery mix, different made-up sponsors and signage, and grandstand sizes to match the track (a huge superspeedway grandstand, a packed short-track bowl). Daytime only (night is open question #29).
- New or changed props follow the shape rules, including a shape pass on the **trees, bushes, team truck and spectators**, which prompt 07 left as lumpy placeholders.
- The **timing tower shows the live running order** (prompt 07 left it fixed).
- **Performance**: each track must stay within the Low preset's budget (draw calls and frame time no worse than the Proving Oval on Low by more than about 10%). Report draw calls, triangles and frame time per track on Low and High. The superspeedway is the risk: use instancing, detail levels and culling.

## Track select

- The start screen gains a **track choice** under the SRL Stock series heading: each track shows its name, type, length, turn banking and a **small map of its layout drawn from the track data**. Laps, opponents, difficulty and graphics stay as they are; the lap choices follow the selected track.
- Keyboard and gamepad navigation and focus states follow the design language.
- The selected track and settings may be remembered in local storage for convenience (with a safe fallback if storage isn't available).

## Checks

- `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm e2e` and `pnpm models:build --check` pass. If Node 26 can be installed, run them on it; if not, say so.
- The Proving Oval golden hashes are unchanged. Add a golden hash test per new track (solo and multi-car), with the usual "how to update on purpose" comment.
- Extend the e2e test: start a short race on each new track with AI, finish it with the autopilot, and confirm the results screen. No console errors.
- Screenshots at `deviceScaleFactor: 2` for each track: the start screen with that track selected, the grid, the chase view in a turn, and a wide venue view, on Low and High. Describe them.

## Docs to update in the same change

- `docs/game-design/tracks.md`: the four tracks (names, types, numbers), how track data and themes work, how to add a track.
- `docs/game-design/game-modes.md` (quick race with track choice), `docs/art-and-audio/design-language.md` (venue themes, if you extend the rules), `docs/technical/platforms.md` (per-track performance).
- `ideas/backlog/2026-12-08-srl-series-and-track-roster.md`: mark the three ovals as built and link the docs.
- `roadmap/roadmap.md`, `roadmap/open-questions.md` (#6 updated; anything new).
- `prompts/README.md`: save this prompt as `prompts/08-srl-stock-tracks.md` if it isn't there already, mark 08 as Done, and keep the placeholder row for 09.
- New ideas go to `ideas/inbox.md`. No changelog entry: nothing has been released to players.

## Don't

- Don't build the open-wheel car, road courses, a championship mode, audio or night racing. Those are later prompts.
- Don't change the stock car's physics model or retune it in a way that changes the Proving Oval targets or golden hashes.
- Don't use real track, series, sponsor or manufacturer names or layouts.
- Don't download models or textures; everything stays script-generated or drawn in code.
- Don't add dependencies beyond what earlier prompts allowed without explaining why in your report. A major new dependency needs an ADR.
- Don't decide open questions in code beyond what this prompt decides. If you hit one, leave a `TODO(open-question #N)` comment and list it in your report.

## When you are done

1. List every file you created or changed with a one-line summary.
2. For each track: name, type, length, banking, lap time, lap choices, theme, and the bench results with T1–T5.
3. Report the check results, the Node version, the per-track performance numbers, and confirm the Proving Oval golden hashes and targets are unchanged.
4. Describe the screenshots and say what each track feels like to race against the AI, and what needs a human playtest.
5. Commit with a clear message and push to the current branch.
