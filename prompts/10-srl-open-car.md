# Prompt 10: SRL Open: the open-wheel car

Copy everything below the line into a new Claude Code session opened on this repository. Run it **after prompt 09** (it builds on 09's two-axle tyre model).

---

You are continuing an original arcade oval-racing game set in a made-up league, the SRL. The SRL Stock series has a stock car and four ovals; prompt 09 gave the car a two-axle tyre model with oversteer and spins. This session builds the **second series, SRL Open**: an original open-wheel race car with its own physics class, model, liveries and AI, raced on the ovals that suit it, chosen from the start screen.

This prompt runs **without stopping to ask the owner**: every choice it needs is decided below. Where something is unclear, pick the option that best fits the docs, write down why, and list it in your report.

## Read first

1. `CLAUDE.md`: follow every rule in it.
2. `assets/source/models/reference/open-wheel-proportions.md`: **the owner's decisions** for this car (5 m long, open cockpit, grip-focused) and the reference proportions. The reference model files aren't in the repo and must not be copied; only the numbers are used.
3. `ideas/backlog/2026-12-08-srl-series-and-track-roster.md` (the two series), `docs/art-and-audio/design-language.md` (SRL Open identity, palette, toon rules, shape rules, decals), ADR 0009, ADR 0010 (two-axle tyre model, from prompt 09).
4. `shared/src/car/` (physics, stock car class, types, contact, draft), `shared/src/league.ts` (series constants), `shared/src/race/config.ts` (`CAR_CLASSES`, race config), `shared/src/track/` (track data, the `series` field).
5. `shared/src/ai/`, `shared/src/testing/` (benches, test driver), all handling targets in `docs/game-design/cars.md` and `tracks.md`.
6. `assets/source/models/` (car and venue scripts, `lib.py`), `tools/models/build-models.mjs`, `client/src/render/` (car model, liveries, decals, toon), `client/src/ui/start-screen.ts`.

## Decisions (made by the owner or by this prompt)

- **Size (owner):** about **5.0 m long**, wheelbase about **3.0 m**, overall width about **2.0 m**, height about **0.95–1.0 m**, tyres sized for a car this big. Confirm final numbers and put them in `shared/` (the physics size); the model is built from them.
- **Cockpit (owner):** **open**, no halo or screen, only a low roll hoop behind the driver's head, and a visible driver helmet.
- **Character (owner):** grip-focused, in the spirit of top-level single-seater racing: **downforce** (grip that grows with speed), sharp, precise steering, hard braking, a **smaller draft effect** than the stock car, and **costly contact**.
- **Original design (rule):** draw the nose, front and rear wings, sidepods, engine cover, roll hoop and floor fresh, following the design language's shape rules. Nothing traced from the reference model or any real car or game.
- **Which tracks:** SRL Open races on the **Proving Oval, Brinecliff Speedway and Larkmoor Superspeedway**. Dustvale Bowl stays SRL Stock only (too tight for this car). Store which series each track hosts in the track data, not in code.
- **One class per race.** No mixed stock and open-wheel fields.
- **No new tracks, no road courses** in this prompt (road courses need a bigger track system; they come later).

## Physics: the open-wheel class

Build it as a second `CarParams` set on **the same two-axle model** from prompt 09, adding only what the model lacks:

- **Downforce**: extra grip on each axle that grows with the square of speed (front/rear split as a named constant), with matching extra drag. It must stay deterministic and go through `shared/src/math/`.
- Lighter, quicker: higher acceleration and top speed than the stock car, much harder braking, sharper steering (check K1–K4 still make sense; restate them per class if needed).
- **Draft**: weaker and shorter than the stock car's, so pack racing matters less and line and braking matter more. Losing downforce in a close draft (less grip behind another car) is a welcome touch if it stays simple.
- **Contact**: wheel-to-wheel or nose-to-tail contact costs much more speed than in the stock car and spins the car more easily. No damage, flips or flying cars.
- The **stock car's physics must not change**: its golden hashes from prompt 09 stay the same.

### Targets

Add these as tests, per class where it applies (update `cars.md`):

| # | Target |
|---|---|
| O1 | **Faster**: on the Proving Oval, Brinecliff and Larkmoor, a clean open-wheel lap is clearly faster than the stock car's (state the margins; roughly 10–20%). |
| O2 | **Downforce feel**: at low speed the open-wheel car has less grip advantage over the stock car than at high speed (show grip versus speed for both). |
| O3 | **Holds the banking flat out** at its own top speed on Brinecliff and Larkmoor in every lane (like B1); the Proving Oval may need a lift (state where). |
| O4 | **Harder braking**: braking from top speed to half speed takes clearly less distance than the stock car (state both). |
| O5 | **Smaller draft**: the open-wheel draft gain is clearly smaller than the stock car's at the same gap (D1-style comparison). |
| O6 | **Costly contact**: the same closing-speed hit costs the open-wheel car more speed than the stock car, and a rear-quarter hit spins it at a lower closing speed (S6-style comparison). |
| O7 | **Still catchable**: S1–S5, S7 and S8 from prompt 09 hold for the open-wheel car (it may be twitchier, but a clean driver doesn't spin and moderate slides can be caught on keyboard and gamepad). |
| O8 | **AI**: A1–A6 hold for open-wheel races on each of its three tracks. |

## Model and look

- A new script, for example `assets/source/models/car_open_01.py`, building `car_open_01.glb` with two detail levels (near and far), separate tyre/rim wheel pivots that steer and spin, a visible helmet, and the livery materials the client paints at runtime. Budget: **under 10k triangles** for the near level. Size read from `shared/`, with a test that the model matches the physics size, like the stock car's.
- Toon shading and outlines per the outline categories (a test already walks the scene).
- **Liveries**: at least 12 SRL Open schemes from the palette, distinct from each other and from the stock car liveries' look, with the player still the easiest car to spot (yellow, as the design language sets). Race numbers, made-up sponsor decals and the SRL Open badge from the decal atlas, placed where an open-wheel car carries them (nose, sidepods, engine cover, rear wing endplates).
- Wheel motion, brake lights or a rain light, smoke and skid marks (from prompt 09) work on this car too.
- `pnpm models:build` regenerates it; `--check` passes.

## Start screen and race flow

- A **series choice** (SRL Stock / SRL Open) above the track cards, using the series names and badges from `shared/src/league.ts`. Choosing a series shows only its tracks and picks a sensible track and lap count; the choice is remembered like the track is.
- Lap choices for SRL Open per track, aimed at the same ~1.5 / 3 / 5 minutes, stored in the track data (open question #6 stays open).
- The HUD, standings, results and timing tower work for both series and show the series badge.
- The model viewer and style board include the new car.

## Checks

- `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm e2e` and `pnpm models:build --check` pass. If Node 26 can be installed, run them on it; if not, say so.
- **Stock-car golden hashes are unchanged** from prompt 09. Add golden hash tests for open-wheel races (solo and multi-car) on each of its tracks.
- Extend the benches to run either class (`pnpm bench:handling`, `pnpm bench:ai`).
- Extend the e2e test: an SRL Open race on each of its tracks to the flag with AI, all laps valid, plus the series choice surviving a reload. No console errors.
- Screenshots at `deviceScaleFactor: 2`: the open-wheel car close up (front and rear three-quarter), the SRL Open start screen, a grid of open-wheel cars, and a chase view in a turn on Larkmoor, on Low and High. Describe them. Report draw calls, triangles and frame time for an open-wheel race compared with a stock race on the same track.

## Docs to update in the same change

- `docs/game-design/cars.md` (the open-wheel class, O1–O8, per-class targets), `tracks.md` (which series each track hosts, SRL Open lap choices), `game-modes.md` (series choice), `ai-opponents.md` (open-wheel AI), `docs/art-and-audio/design-language.md` (SRL Open car and livery rules, if extended).
- ADR 0010 (downforce and per-class parameters), `assets/README.md` (the new model script).
- `assets/source/models/reference/open-wheel-proportions.md`: record the final dimensions.
- `ideas/backlog/2026-12-08-srl-series-and-track-roster.md`: mark the open-wheel car as built.
- `roadmap/roadmap.md`, `roadmap/open-questions.md` (anything new).
- `prompts/README.md`: save this prompt as `prompts/10-srl-open-car.md` if it isn't there already, mark 10 as Done, and add a placeholder row for 11.
- New ideas go to `ideas/inbox.md`. No changelog entry: nothing has been released to players.

## Don't

- Don't change the stock car's physics, model or golden hashes.
- Don't build road courses, new tracks, a championship mode, mixed-class races, damage, assists or audio.
- Don't copy or trace the reference model, real cars or other games; use real series, team, sponsor or manufacturer names; or download models or textures.
- Don't add dependencies beyond what earlier prompts allowed without explaining why in your report. A major new dependency needs an ADR.
- Don't decide open questions in code beyond what this prompt decides. If you hit one, leave a `TODO(open-question #N)` comment and list it in your report.

## When you are done

1. Give the open-wheel car's final dimensions and physics constants, and how it differs from the stock car.
2. List every file you created or changed with a one-line summary.
3. Show the bench tables for both classes and which targets pass (O1–O8, plus the stock car's unchanged targets).
4. Report the check results, the Node version, performance numbers, the new golden hashes, and confirm the stock car's are unchanged.
5. Describe the screenshots and say what needs a human playtest.
6. Commit with a clear message and push to the current branch.
