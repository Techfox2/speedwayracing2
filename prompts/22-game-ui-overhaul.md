# Prompt 22: Fix the UI's overlaps, and make it look and feel like a game

Copy everything below the line into a new Claude Code session opened on this repository.

---

You are continuing **CFT Academy**, an original cel-shaded arcade racing game (web and an Electron PC app). The owner's verdict on the current UI:

> "Currently, there are many bugs including overlaps in different fonts and buttons. Additionally the current UI looks more like a dashboard than an actual game."

Both are true, and `docs/playtests/2026-12-22-playtest-06.md` shows where, with pictures. **Look at those pictures before you start.** This session fixes the bugs, then replaces the dashboard-style menus with game menus.

There are **five parts**, in this order. **Commit and push after each part** with all checks passing. A target that isn't met in one part must not block the next: commit what works, record the gap as an open question and carry on. Work **without stopping to ask the owner**: where something is unclear, pick what best fits this prompt, write down why, and list it in your report.

- **Part A: the overlap test, and the bug fixes.**
- **Part B: the foundation**: scaling, full-screen pages and the live 3D stage.
- **Part C: title, main menu and the way into a race.**
- **Part D: garage, championship, challenges, results and the small menus.**
- **Part E: the race HUD.**

## Read first

1. `CLAUDE.md`, and `docs/playtests/2026-12-22-playtest-06.md` with its images.
2. `docs/art-and-audio/design-language.md`: the palette, fonts, slant, line weight and hard shadows **stay**. Its layout rules for menus ("upright menu panel", "fits without scrolling", the start screen's rows) are what made the dashboard, and **this prompt replaces them**.
3. `client/src/ui/`, `client/src/hud/`, `client/src/style.css` (2,400 lines), `client/src/theme/`, `client/src/main.ts`, `client/src/render/` (scene, car models, the garage stand), `client/src/input/`.
4. `tests/e2e/`: many tests drive the menus through `data-screen`, `data-action` and `data-option`.

## Part A: The overlap test, and the bug fixes

**Write the test first.** The current checks only measure whether panels fit and whether HUD blocks keep 12 px apart, so they missed everything the owner sees. Add `tests/e2e/layout.e2e.mjs`, run by `pnpm e2e`, which opens **every** screen and state and fails on any of these:

- a piece of text overlapping another piece of text, or covered by a button, a button's hard shadow or its focus ring;
- text or a control spilling out of its button, card, row, panel or slanted outline, or off the screen;
- two controls overlapping or closer than 8 px, **shadows included**;
- text cut off with "…", except a player's own name;
- a number separated from its unit by a line break.

Measure what is really on top (for example `elementFromPoint` over each glyph box, plus shadow extents), not only bounding boxes. Slanted neighbours have overlapping bounding boxes without touching, so test their real shapes.

Run it over:

- **sizes**: 800 × 600, 1024 × 600, 1280 × 720, 1368 × 770 and 1440 × 820 (a Surface with browser bars), 1920 × 1080, 2560 × 1080, 3840 × 2160;
- **browser zoom** 125% and 150%, and device scale 1.5 and 2;
- **fonts**: the real ones, and with the font files blocked, so a slow or failed font can't break a layout;
- **states**: all three series and all makes, a level 1 and a level 50 profile, the longest player name, title, track and driver names, every settings tab, a rebind in progress, a championship before, during and after, results with XP and a level-up, every HUD panel showing at once, the pit panel, hints and warnings.

Keep it fast: run sizes in parallel pages and reuse one page per size. Run it on the current code and **record what it finds** (screens, sizes, counts) before you fix anything. It must find at least the bugs listed in playtest 06. If it doesn't, the test is wrong.

Then fix what it finds, at the cause: spacing that counts the shadow as part of a button, units joined with non-breaking spaces, `min-width: 0` and wrapping rules, grid gaps rather than margins. Don't shrink text to make things fit.

**Commit and push** ("Prompt 22 part A: overlap test and fixes").

## Part B: The foundation

- **The UI scales with the window.** Today everything is in fixed pixels, so on a 1920 × 1080 screen the menu fills about 40% of the width. Use one UI unit derived from the window (its height, limited by its width), and size type, spacing, borders and shadows from it. The smallest text is 14 px at 1280 × 720 and grows from there. Add a **UI size** setting (80–130%).
- **Pages fill the screen.** No centred dark panel, and **never a panel on top of a panel**. Each screen is a full page laid over the live 3D world, with text on small slanted blocks, or on a gradient at one edge, only where it needs contrast. The world stays bright: dim it only behind text.
- **A 3D stage behind the menus.** One scene that stays loaded and shows the player's own car (their paint and livery) in a pit garage or on the grid, lit in the game's cel-shaded style. The camera moves to a new angle for each page and settles within about 600 ms. Reuse the garage's stand and the race venues. It must hold 60 fps on High and stay cheap on Low.
- **A page system**: a stack with one way in and one way back (Esc / Ⓑ always goes back one page), a transition of 250 ms or less (a slanted wipe in the palette), focus remembered per page, input never blocked by an animation. Honour `prefers-reduced-motion`.
- **Input**: everything works with keyboard, gamepad and mouse, on every page. Focus is unmistakable (the focused item grows, moves or lights up, not only an outline). A key bar at the bottom shows the prompts for the device last used, never both at once.
- **Sound**: a move, a confirm and a back sound on every page, from the existing synthesised set.
- **Split `style.css`** by screen, with the shared shapes in one file.

**Commit and push** ("Prompt 22 part B: menu foundation").

## Part C: Title, main menu and the way into a race

- **Title**: the wordmark large over a moving shot of a race, "Press any key". It's skipped when coming back from a race.
- **Main menu**: the player's car is the picture, filling most of the screen. Five large items in a slanted column at one side: **Race, Championship, Time trial, Garage, Challenges**. Settings, How to play, About (and Quit in the PC app) are small, in a corner. The player card is in another corner. Focusing an item changes the camera and shows **one** line about it (for Championship: "Round 3 of 5 · you're 2nd").
- **Race** opens a short sequence, one decision per page, each with a big picture:
  1. **Series**: three cars side by side in 3D; the focused one drives forward, with its name and one line.
  2. **Car** (SRL GT only): the four makes in 3D, with four stat bars taken from the real numbers in `shared/`.
  3. **Track**: a full-screen look at the real venue with a slow camera, the track's name in very large type, its map drawn large, and three facts at most. Left and right change the track.
  4. **Race setup**: laps, opponents, difficulty and tyre wear as four large steppers, and one big **Start race**.
- **Fast path**: the choices are remembered, and the main menu's Race item offers **"Race again: SRL Stock · Proving Oval · 3 laps"**. From the main menu a returning player is on the grid with **two presses**. A test checks this.
- **Into the race**: the wipe opens on a short grid shot (track name, series and lap count, like a broadcast title), then the start lights. Any key skips it.
- **Pause**: the frozen race stays visible and bright; the menu is a slanted column at one side.

**Commit and push** ("Prompt 22 part C: title, main menu and race flow").

## Part D: Garage, championship, challenges, results and the small menus

- **Garage**: the car on its stand fills the screen. Categories (paint, livery, number, helmet, decals, driver) run along one edge; the chosen one opens a row of **large visual tiles** showing the actual colour, pattern or number, not words with arrows. Locked tiles show the level that unlocks them. The camera moves to the part being changed, and the car changes as the focus moves.
- **Championship**: the season is a row of five large round posters (the track's look, its map, the winner once raced), with the next round biggest. Standings show the top of the table and the drivers around the player, with the full table one press away.
- **Challenges**: six cards with a progress bar and the reward, and a clear "done" state.
- **Results**, in stages the player can skip: finishing position in huge type over their car, then the finishing order, then XP counting up with the bar filling, then a level-up with the unlocked item shown on the car.
- **Settings, How to play, About, unsupported device, loading**: the same full-page style. Settings is the only screen that may look like a list. How to play uses small pictures or short live demos rather than paragraphs where it can.
- Long content may scroll inside its own area, with a visible sign that there is more. "Everything fits without scrolling" is no longer a rule.

**Commit and push** ("Prompt 22 part D: garage, championship, results and menus").

## Part E: The race HUD

- **Hierarchy**: position and speed are the two largest things. Speed gets a proper dial or arc with the draft shown on it. Lap and times are second. Everything else is small, or appears only when it matters.
- **Quieter when nothing happens**: the tyre panel shrinks to a small icon until wear matters; the draft shows only in a draft; best and last lap appear for a few seconds after crossing the line.
- **Moments**: short, skippable callouts for gaining a place, a fastest lap, the last lap and a finish, never over the road ahead of the car.
- **Drivers have names** in the standings (from the championship drivers, or fitting names in a quick race) rather than "Car 4". Gaps don't flicker.
- Blocks keep to the corners with a safe margin. The middle of the screen stays clear.
- Everything the HUD tells the player today is still there.

**Commit and push** ("Prompt 22 part E: race HUD").

## What "looks like a game" means here

Check every page against this, with a screenshot, before you call it done:

1. Is there **one** clear picture that fills most of the screen, and is it the game's own 3D world?
2. Can you say in one second what the page is for and what is selected?
3. Are there at most about **seven** things to choose from?
4. Would it still be recognisable as CFT Academy with the logo covered?
5. Does it have no form rows, no table as the main thing (the full standings excepted), and no box inside a box?

Make a before and after picture of every screen at 1920 × 1080 and look at them side by side. If a page still reads as a settings form, redesign it instead of polishing it.

**Originality** (`CLAUDE.md`): racing games in general are the reference for how menus flow. Don't copy any specific game's screens, layouts, icons, wording or sounds.

## Must not change

- Physics, AI, tracks, race rules, XP and unlock rules. **All golden hashes stay unchanged.**
- The palette, the fonts, the logos and the cel-shaded look.
- Saved settings, profiles, championships, ghosts and key bindings still load.
- Everything a player can do today can still be done, and nothing new is locked.
- The web download stays within the budget in `platforms.md`, and Low stays within its draw-call and triangle budget in a race.

## Checks (after every part)

- `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm e2e` (with the layout test), `pnpm models:build --check` and `pnpm track check --all` pass, plus the desktop tests. Run independent suites side by side to save time, but not so many that timing-sensitive tests fail.
- When a test fails because the flow changed, update it to the new flow. Don't delete a check unless this prompt removes the rule it tests, and list those.
- Text contrast stays at or above 4.5 : 1 **over the live 3D scene**, measured at its brightest and darkest.
- Frame time of the menu stage and of a race, before and after, on Low and High.

## Docs to update in the same change

- `docs/art-and-audio/design-language.md`: rewrite "UI shapes" and "HUD layout" for the new pages (page anatomy, the 3D stage, the UI unit, motion, the five questions above) and **delete** the rules that no longer apply. New do and don't pictures.
- `docs/game-design/controls.md`, `game-modes.md`, `docs/technical/platforms.md`, `tests/README.md`, `client/README.md`.
- `docs/playtests/2026-12-22-playtest-06.md` (what was fixed), `roadmap/roadmap.md`, `roadmap/open-questions.md`, `roadmap/changelog.md` (under "Unreleased").
- `prompts/README.md`: mark 22 as Done (or which parts are done), and add a placeholder row for 23.
- New ideas go to `ideas/inbox.md`.

## Don't

- Don't add a UI framework, downloaded art, fonts, icons or sounds. A new dependency needs a reason in your report, and an ADR if it's a major one.
- Don't add online features, accounts, purchases or new game content.
- Don't hide a problem by shrinking text, clipping it, or loosening the layout test.

## When you are done

1. For each part: done or not, its commit, and anything left open.
2. What the layout test found before the fixes (by screen and size), and its result now.
3. Each screen: what it was, what it is now, and how it answers the five questions.
4. The number of presses from the title to a race, for a new player and a returning one.
5. The check results, the Node version, frame times, download size, and confirmation that all golden hashes are unchanged.
6. The before and after pictures, and what needs a human playtest.
