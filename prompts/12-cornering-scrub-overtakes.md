# Prompt 12: Cornering speed loss, tyre wear, more overtakes, and UI leftovers

Copy everything below the line into a new Claude Code session opened on this repository.

---

You are continuing an original arcade oval-racing game set in a made-up league, the SRL, with two series (SRL Stock and SRL Open), four ovals, a two-axle tyre model with oversteer and spins (prompt 09, ADR 0010) and a cel-shaded design language. The owner played the latest build:

> "Catching spins feels good on keyboard. Maybe the speed could drop while steering."
>
> "Can it also include tyre usage, so this can turn into pit stops later on."

This session does four things:

1. **Cornering speed loss**: turning the car costs speed, more the harder you turn.
2. **Tyre wear**: tyres wear with use and lose grip, built so pit stops can be added later.
3. **More overtakes**: passing fell sharply after prompt 09 (open questions #47 and #48).
4. **Two small UI leftovers.**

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

## Part 2: Tyre wear

Tyres wear as they work and slowly lose grip, so how you drive over a race matters. This is the foundation for **pit stops later**: no pit stops, pit lane gameplay or tyre choices in this prompt.

### Model (in `shared/`, pure and deterministic)

- **Four tyres** (front-left, front-right, rear-left, rear-right), each with a wear value from 0 (new) to 1 (worn out), in the car's state, so it's hashed, replayed and later checked by the server.
- **Wear comes from tyre work**: the same sideways and lengthways forces that drive cornering drag (Part 1), braking and wheelspin. Sliding past the grip peak wears much faster than gripping; smooth driving wears least.
- **Left and right differ**: the two-axle model has one slip angle per axle, so split each axle's work between its left and right tyre with a simple load-transfer rule (the outside tyre in a turn carries more load). On these left-turning ovals the **right-side tyres wear faster**, as they do on real ovals.
- **Grip falls with wear** on a gentle curve, with a steeper drop near the end (a "cliff"), applied per axle (average of its two tyres, or weighted by load). Worn rear tyres make oversteer and spins somewhat easier.
- **Per-class**: wear rate and grip-loss curve are named constants in `stock.ts` and `open.ts`. The open-wheel car may wear differently (state your choice and why).
- **Race setting**: a `tyreWear` multiplier in the race config (default 1). With today's short races (about 1.5–5 minutes), the default should make wear **noticeable but never force a stop**: by the end of the longest lap choice on each track, a car driven normally has lost roughly **1–3%** of lap time to wear. A higher multiplier (for example 3×) is how future longer races and pit-stop strategy will be tested. Whether the menu offers wear settings stays open: add it as a new open question; don't add a menu option now.
- **Ready for pit stops**: a pure function that fits a fresh set (resets the four values), and the per-tyre data shaped so a later prompt can add pit lanes, stops, tyre choices and strategy without changing the wear model. Note the plan in `ideas/inbox.md` or the SRL backlog idea.

### Wear targets

Add as tests (update `cars.md`):

| # | Target |
|---|---|
| W1 | **Driving style matters**: over the same number of laps, a car that slides or saws wears clearly more than one driven smoothly (state both). |
| W2 | **Right side wears faster** on every oval (state front-right versus front-left after a long race). |
| W3 | **Wear costs time gradually**: lap time rises slowly with wear; at the default rate a normal driver loses about 1–3% by the end of the longest lap choice on each track. |
| W4 | **The cliff**: at the 3× rate over a long run, grip drops off clearly once tyres pass a wear level you state, and the car oversteers more readily (S2-style check on worn tyres). |
| W5 | **Fresh set**: fitting a fresh set restores full grip, exactly. |
| W6 | **Deterministic**: wear is part of the state; the same inputs give the same wear and the same hashes every run. |

### AI and HUD

- The AI's grip model includes wear, so it drives within the limit on worn tyres (A1–A6 still hold). It doesn't need a wear strategy yet.
- **HUD**: a small tyre panel showing the four tyres' wear (for example four tyre shapes that fill or change colour from the palette's gain colour toward the loss colour, plus a percentage), following the design language and its slanted-block rule. It can be hidden with a key you add to `controls.md`. Show wear in the F3 debug overlay too.

## Part 3: More overtakes

After prompt 09 the AI became careful to avoid contact spins, and overtakes fell (for example Dustvale Medium from about 40 to 17 per race; SRL Open on Brinecliff sometimes under 10). Cornering drag (Part 1) should already help, since cars that turn harder lose more speed and leave gaps. Then tune the AI:

- **Commit to passes it can make**: pull out of the draft when the run is good enough, go side by side through a turn when there's room, and hold its lane rather than backing out at the first sign of a car alongside.
- **Use line choice**: an outside or inside line that's faster on that track (because of C4) is a passing chance.
- **Stay clean**: don't raise contact or spins to get passes. A3 (contact under 0.1 per car per lap) and A6 (spins) must hold.
- **Targets**: restore overtakes to at least about **60% of their pre-prompt-09 levels** in SRL Stock on every track (the pre-09 numbers are in `ai-opponents.md` and prompt 09's report), and raise SRL Open to at least **10 per race** on Brinecliff and Larkmoor (A2's original level). If one can't be met cleanly, say why and record the best result. Update #47 and #48 (close them if met).

## Part 4: UI leftovers

- **Start screen at 1280×720**: the hint line at the bottom is cut off since the series row was added. Make the whole start screen fit at 1280×720 and at a narrow window, without making text smaller than the design language's minimum sizes.
- **Wrong-way warning at 800×600**: it overlaps another HUD block. Fix the layout at small sizes.
- Extend the HUD layout e2e check (`tests/e2e/hud-slant.e2e.mjs` or a new one) to cover both.

## Owner's decision to record

- **#46 keyboard stability assist**: the owner finds catching spins on keyboard feels good, so **no assist for now**. Close #46 for the assist part; whether assists are allowed in ranked stays open as part of the ranked rules.

## Checks

- `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm e2e` and `pnpm models:build --check` pass. If Node 26 can be installed, run them on it; if not, say so.
- Run `pnpm bench:handling` and `pnpm bench:ai` (both classes, every track) and `pnpm trace:turn` before and after, and include the tables: speed loss per lane per track, overtakes, contact and spins. Add a wear bench (for example `pnpm bench:tyres`) that prints wear per tyre and lap time per lap over the longest lap choice on each track, at 1× and 3×, for smooth and rough driving.
- Screenshots at `deviceScaleFactor: 2` of the start screen at 1280×720 (both series), the HUD at 800×600, and the race HUD with the tyre panel late in a long race. Describe them.

## Docs to update in the same change

- `docs/game-design/cars.md` (cornering drag, C1–C5, restated B1, tyre wear, W1–W6), `controls.md` (tyre panel key), `tracks.md` if track targets change, `ai-opponents.md` (passing behaviour, new bench tables), ADR 0010 (cornering drag), `design-language.md` if UI rules change.
- `roadmap/open-questions.md` (#46 assist part closed; #47 and #48 updated or closed; anything new).
- `docs/playtests/2026-12-08-playtest-01.md` or a new playtest note: record the owner's feedback above and link this change.
- `prompts/README.md`: save this prompt as `prompts/12-cornering-scrub-overtakes.md` if it isn't there already, mark 12 as Done, and add a placeholder row for 13.
- `ideas/backlog/2026-12-08-srl-series-and-track-roster.md` or `ideas/inbox.md`: pit stops as the next step for tyre wear, with what's now ready for them.
- New ideas go to `ideas/inbox.md`. No changelog entry: nothing has been released to players.

## Don't

- Don't add pit stops, a pit lane, tyre compounds or choices, fuel, damage, tracks, cars, assists or audio.
- Don't make the AI faster than the physics allows or give it any grip or speed advantage.
- Don't add dependencies.
- Don't decide open questions in code beyond what this prompt decides. If you hit one, leave a `TODO(open-question #N)` comment and list it in your report.

## When you are done

1. Describe the cornering drag, the tyre wear model and the AI passing changes in a few sentences.
2. List every file you changed with a one-line summary.
3. Show the bench tables before and after (including the wear bench), and which targets pass (C1–C5, W1–W6 plus every existing target).
4. Report the check results, the Node version, and the new golden hashes with why they changed.
5. Describe the screenshots and say what needs a human playtest.
6. Commit with a clear message and push to the current branch.
