# Prompt 12: Cornering speed loss, more overtakes, and UI leftovers

Copy everything below the line into a new Claude Code session opened on this repository.

---

You are continuing an original arcade oval-racing game set in a made-up league, the SRL, with two series (SRL Stock and SRL Open), four ovals, a two-axle tyre model with oversteer and spins (prompt 09, ADR 0010) and a cel-shaded design language. The owner played the latest build:

> "Catching spins feels good on keyboard. Maybe the speed could drop while steering."

This session does three things:

1. **Cornering speed loss**: turning the car costs speed, more the harder you turn.
2. **More overtakes**: passing fell sharply after prompt 09 (open questions #47 and #48).
3. **Two small UI leftovers.**

## Read first

1. `CLAUDE.md`: follow every rule in it.
2. `shared/src/car/` (`physics.ts`, `stock.ts`, `open.ts`, `types.ts`), ADR 0010 and ADR 0003, every handling target in `docs/game-design/cars.md` and `tracks.md` (S1–S8, B1–B4, H2, H4–H9, K1–K4, D1–D4, T1–T5, O1–O8).
3. `shared/src/ai/` (driver, skill table), `docs/game-design/ai-opponents.md` (A1–A6, the bench tables), `shared/src/testing/` (benches, test driver).
4. `roadmap/open-questions.md`: #46 (keyboard assist), #47 (fewer overtakes), #48 (SRL Open overtake target), #28 (contact), #36 (bumping after the flag).
5. `client/src/ui/start-screen.ts`, `client/src/style.css`, `docs/art-and-audio/design-language.md`.

## Part 1: Cornering speed loss

Today a car at full throttle keeps nearly all its speed through a banked turn: grip turns the direction of travel without costing speed, unless the tyres are past their peak. The owner wants steering to cost speed, which is also how real tyres behave: a tyre that's working sideways drags.

- Add **cornering drag** to the tyre model: each axle loses forward speed in proportion to how hard it's working sideways (its lateral force, or slip angle relative to peak), so:
  - small corrections on a straight cost almost nothing;
  - a steady turn at the limit costs a clear, steady amount;
  - sawing at the wheel costs more than one smooth input;
  - sliding past the peak costs much more (keep the existing slide scrub, tuned together with the new drag).
- Use named constants per car class in `stock.ts` and `open.ts`, deterministic, all maths through `shared/src/math/`.
- **Banking still matters and still holds the car.** Restate B1: flat out at top speed still holds every lane on the Proving Oval and Brinecliff with no lift needed, but the car may lose some speed through the turn and gain it back on the straight. State the speed loss.
- The open-wheel car loses proportionally less (its downforce does more of the work), so it stays faster in the turns (O1, O3 still hold).

### Targets

Add as tests (update `cars.md`):

| # | Target |
|---|---|
| C1 | **Straight-line corrections are cheap**: a 0.15 s keyboard tap at top speed costs less than about 0.5 km/h. |
| C2 | **A turn costs speed**: flat out through the Proving Oval and Brinecliff turns at top speed, the stock car drops by roughly **3–8%** of top speed at the apex and recovers on the straight (state the numbers per lane). Lap times stay inside H8 (and T-targets). |
| C3 | **Smooth beats sawing**: the same turn driven with sawing inputs loses clearly more speed than with one smooth input (state both). |
| C4 | **Tighter costs more**: the inside lane loses more speed per turn than the outside lane, so line choice matters more (useful for passing). |
| C5 | **Open-wheel**: loses a smaller share than the stock car at the same corner (state both). |

All other targets must still pass. If C2 makes the inside lane slower than the outside on some track, that's fine (it makes passing lines more varied); just report it. All golden hashes change: update them on purpose with an explanation.

## Part 2: More overtakes

After prompt 09 the AI became careful to avoid contact spins, and overtakes fell (for example Dustvale Medium from about 40 to 17 per race; SRL Open on Brinecliff sometimes under 10). Cornering drag (Part 1) should already help, since cars that turn harder lose more speed and leave gaps. Then tune the AI:

- **Commit to passes it can make**: pull out of the draft when the run is good enough, go side by side through a turn when there's room, and hold its lane rather than backing out at the first sign of a car alongside.
- **Use line choice**: an outside or inside line that's faster on that track (because of C4) is a passing chance.
- **Stay clean**: don't raise contact or spins to get passes. A3 (contact under 0.1 per car per lap) and A6 (spins) must hold.
- **Targets**: restore overtakes to at least about **60% of their pre-prompt-09 levels** in SRL Stock on every track (the pre-09 numbers are in `ai-opponents.md` and prompt 09's report), and raise SRL Open to at least **10 per race** on Brinecliff and Larkmoor (A2's original level). If one can't be met cleanly, say why and record the best result. Update #47 and #48 (close them if met).

## Part 3: UI leftovers

- **Start screen at 1280×720**: the hint line at the bottom is cut off since the series row was added. Make the whole start screen fit at 1280×720 and at a narrow window, without making text smaller than the design language's minimum sizes.
- **Wrong-way warning at 800×600**: it overlaps another HUD block. Fix the layout at small sizes.
- Extend the HUD layout e2e check (`tests/e2e/hud-slant.e2e.mjs` or a new one) to cover both.

## Owner's decision to record

- **#46 keyboard stability assist**: the owner finds catching spins on keyboard feels good, so **no assist for now**. Close #46 for the assist part; whether assists are allowed in ranked stays open as part of the ranked rules.

## Checks

- `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm e2e` and `pnpm models:build --check` pass. If Node 26 can be installed, run them on it; if not, say so.
- Run `pnpm bench:handling` and `pnpm bench:ai` (both classes, every track) and `pnpm trace:turn` before and after, and include the tables: speed loss per lane per track, overtakes, contact and spins.
- Screenshots at `deviceScaleFactor: 2` of the start screen at 1280×720 (both series) and the HUD at 800×600. Describe them.

## Docs to update in the same change

- `docs/game-design/cars.md` (cornering drag, C1–C5, restated B1), `tracks.md` if track targets change, `ai-opponents.md` (passing behaviour, new bench tables), ADR 0010 (cornering drag), `design-language.md` if UI rules change.
- `roadmap/open-questions.md` (#46 assist part closed; #47 and #48 updated or closed; anything new).
- `docs/playtests/2026-12-08-playtest-01.md` or a new playtest note: record the owner's feedback above and link this change.
- `prompts/README.md`: save this prompt as `prompts/12-cornering-scrub-overtakes.md` if it isn't there already, mark 12 as Done, and add a placeholder row for 13.
- New ideas go to `ideas/inbox.md`. No changelog entry: nothing has been released to players.

## Don't

- Don't add tracks, cars, assists, audio or new features.
- Don't make the AI faster than the physics allows or give it any grip or speed advantage.
- Don't add dependencies.
- Don't decide open questions in code beyond what this prompt decides. If you hit one, leave a `TODO(open-question #N)` comment and list it in your report.

## When you are done

1. Describe the cornering drag and the AI passing changes in a few sentences.
2. List every file you changed with a one-line summary.
3. Show the bench tables before and after, and which targets pass (C1–C5 plus every existing target).
4. Report the check results, the Node version, and the new golden hashes with why they changed.
5. Describe the screenshots and say what needs a human playtest.
6. Commit with a clear message and push to the current branch.
