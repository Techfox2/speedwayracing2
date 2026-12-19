# Prompt 21: Leveling, the garage, challenges and time trial

Copy everything below the line into a new Claude Code session opened on this repository.

---

You are continuing **CFT Academy**, an original arcade racing game (web 0.1.0 released; a PC app in Electron built since prompt 20). The owner's original goals include **a leveling system** and **a ranked system**. This session builds the leveling side (milestone M3), offline and local for now, in a way that can move to a server later. It also adds the **time trial** that M2 still lists. Ranked stays for later: it needs accounts and online racing.

This session has **five parts**, in this order. **Commit and push after each part** with all checks passing. A target that isn't met in one part must not block the next: commit what works, record the gap as an open question, mark affected tests `todo` with the reason, and carry on. It runs **without stopping to ask the owner**: where something is unclear, pick what best fits the docs, write down why, and list it in your report.

- **Part A: XP and levels** (rules in `shared/`, a local profile).
- **Part B: the garage and cosmetic unlocks.**
- **Part C: daily and weekly challenges.**
- **Part D: time trial with a ghost.**
- **Part E: PC follow-up**: the macOS smoke test.

## Decisions (this prompt, for the owner; each can be changed later)

- **Level cap 50, with prestige** (up to 10 prestige ranks), as `leveling.md` recommends. Answers #11.
- **No purchasable XP boosts.** The game is free with no purchases, and the design pillars rule out pay-to-progress. Answers #10 for now.
- **Nothing that's playable today gets locked.** Every series, track, car, make, mode and difficulty stays available from level 1, so existing players lose nothing. Levels unlock **cosmetics and recognition** only: paints, liveries, number styles, helmet designs, decals, player-card titles and badges. This replaces the draft unlock table in `leveling.md`, which locked tracks and classes.
- **Level and rank stay separate** (`CLAUDE.md`): nothing about XP or levels may ever feed a future rating or matchmaking.
- **Rules live in `shared/`** as pure functions (XP per race, the curve, challenge checks), so a future server can recompute them from validated race results. The client only stores the result locally for now.
- **Leveling before the paid PC release**: the PC version gets leveling for free once this exists. Update #72 with this order: M2 web → M3 leveling (offline) → M6 PC → M7 iPhone, with accounts, online and ranked (M4, M5) after them.

## Read first

1. `CLAUDE.md`: follow every rule in it.
2. `docs/systems/leveling.md`, `docs/systems/progression.md`, `docs/game-design/economy.md`, `docs/game-design/game-modes.md`, `docs/systems/accounts-and-saves.md`, `docs/systems/anti-cheat.md`.
3. `shared/src/race/` (results, race state), `shared/src/championship/`, `shared/src/sim/` (simulate, hash: the simulation is deterministic, so a lap can be replayed from its inputs), `shared/src/car/` (classes and GT makes), `shared/src/league.ts`.
4. `client/src/platform/` (web storage and the PC app's file saves), `client/src/ui/` (start screen, results, championship, settings), `client/src/render/` (car liveries, decals, toon materials), `client/src/game/session.ts`, `docs/art-and-audio/design-language.md`.
5. `roadmap/roadmap.md` (M2 time trial, M3), `roadmap/open-questions.md` (#10, #11, #72), `ideas/inbox.md` (the macOS smoke-test note from 2026-12-19).

## Part A: XP and levels

- **XP rules in `shared/`** as pure functions with tests, following `leveling.md`'s sources, adapted to what exists today: finishing (scaled by minutes raced, so short races can't be farmed), finishing position, a clean race, overtakes and laps led (capped), a fastest lap, championship rounds (and a season-end bonus by final position), personal bests in time trial (Part D), first win of the day, and challenges (Part C). **No XP** for a DNF or a retired race. Difficulty may give a modest multiplier (state it); state every number in one table of constants.
- **The curve**: the recommended rising-then-flat curve (1000 XP for level 1→2, +150 per level up to 5000, then flat), level cap 50, prestige up to 10. Write the hours-to-cap estimate from the real race lengths into `leveling.md`.
- **Local profile**: level, XP, prestige, unlocked items, equipped cosmetics, challenge progress, personal bests, stats (races, wins, podiums, laps, distance, per series). Saved through the platform layer (local storage on the web, files in the PC app), **with a version number and migrations**, and safe against damaged data (falls back without losing everything).
- **After every race**: an XP breakdown on the results screen (each source as a line, totals, the bar filling), a **level-up** moment when it happens (in the design language, short, skippable), and what was unlocked.
- **Start screen**: a small player card (level, bar, prestige badge, title).
- **Anti-abuse rules** stay in `shared/` even though they're local today: per-minute scaling, caps per source, no XP if the car barely moved, a daily soft cap on XP from very short races (state it).
- **Tests**: every source, the caps, the curve and cap, prestige, profile save/load/migration and a damaged save.

**Commit and push** ("Prompt 21 part A: XP and levels").

## Part B: The garage and cosmetic unlocks

- A **Garage** screen (from the start screen) per series and, in SRL GT, per make: choose your **paint** (from palette-led sets), **livery pattern** (stripes, blocks, fades in the design language), **number style**, **helmet design** and **decals** (made-up sponsors from the decal atlas). A live 3D preview of your car turning on a stand.
- **Unlock plan**: something at every level (even small), all cosmetic, all original and in the design language; prestige and level 50 get exclusive items. Write the full table in `leveling.md`, replacing the old draft table.
- **Your car stays easy to spot**: whatever the player picks, the player's car keeps its "this is you" marker (the design language's player highlight, for example the yellow roof marker or number plate), and AI cars never use the player's chosen scheme.
- **Player card**: name (defaults to "You", editable, validated and kept local), title and badge chosen from unlocked ones, shown on the results and championship standings.
- **Tests**: unlock rules, equip/unequip, the player highlight with every paint, names (length, characters), and an e2e that changes the paint and sees it in a race.

**Commit and push** ("Prompt 21 part B: garage and cosmetics").

## Part C: Daily and weekly challenges

- **Three daily** and **three weekly** challenges, chosen from a pool by the date (local calendar; deterministic from the date so everyone gets the same ones, ready for a server later). Examples: finish on a road course in the top 5; make 5 overtakes in one race; complete a clean race at Medium; do a two-tyre pit stop; set a time-trial personal best; win a championship round. Every challenge must be completable with what's in the game, at Easy.
- XP rewards as `leveling.md` suggests (state them); progress shown on a **Challenges** panel on the start screen and ticked off after the race that completes it; resets at local midnight (daily) and Monday (weekly).
- Rules and checks in `shared/` with tests (including the date boundaries and a changed system clock: never award the same challenge twice).

**Commit and push** ("Prompt 21 part C: challenges").

## Part D: Time trial with a ghost

- A **Time trial** mode (from the start screen, next to Quick race and Championship): you alone on any track, with any series and make, no AI, a running lap timer, sector or split times, and **track limits** enforced (a cut lap doesn't count).
- **Ghost**: your best lap is saved as its **inputs** (the simulation is deterministic, so replaying the inputs gives the same lap exactly). Your next attempts race against a translucent, outline-free ghost car of that lap. Store it compactly per track, series and make; a ghost from older physics (a golden-hash change) is marked outdated and not shown.
- **Personal bests** per track, series and make in the profile, shown on the track cards; XP for a new personal best (once per track per day).
- Rules (lap validity, best-lap selection, ghost replay check) in `shared/` with tests: a saved ghost replays to the same lap time and the same final hash.
- e2e: drive a time-trial lap with the autopilot, save it as the best, start again and see the ghost.

**Commit and push** ("Prompt 21 part D: time trial").

## Part E: PC follow-up: the macOS smoke test

The first PC build run (GitHub Actions run 50457038921, 2026-12-19) built every package, and Windows and Linux passed their smoke tests, but on macOS the app opened and the start screen never appeared within 90 s (`tests/e2e/desktop-smoke.mjs`). Likely cause: no WebGL2 on GitHub's macOS runner (no GPU), so the app showed its "WebGL2 needed" page.

- Make the smoke test **say what it saw** on failure: a screenshot and the console saved as workflow artifacts, and which screen is showing (start, unsupported with its reason, loading error).
- Find the real cause from that and fix the CI check sensibly (for example a software renderer flag for CI only, or a macOS check that the app starts and reports its GPU state without requiring 3D), **without** changing what players get. Record what a real Mac still needs to show before a Mac release.
- Re-run the workflow if this session may trigger it (`gh api -X POST repos/{owner}/{repo}/actions/workflows/pc-build.yml/dispatches -f ref=<branch>`); otherwise say how the owner can.

**Commit and push** ("Prompt 21 part E: macOS smoke test").

## Must not change

- Physics, AI, tracks and race rules. **All golden hashes stay unchanged.**
- Nothing becomes locked that's playable today.

## Checks (after every part)

- `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm e2e`, `pnpm models:build --check` and `pnpm track check --all` pass, plus the desktop tests. If Node 26 can be installed, run them on it; if not, say so.
- Screenshots at `deviceScaleFactor: 2`: the start screen with the player card and challenges, a results screen with the XP breakdown, a level-up, the garage with a custom paint, and a time-trial lap with the ghost. Describe them.

## Docs to update in the same change

- `docs/systems/leveling.md` (final XP table, curve, unlock table, prestige), `progression.md`, `economy.md` (no purchases; credits not built yet), `game-modes.md` (time trial, challenges), `accounts-and-saves.md` (the local profile and how it would move to an account), `anti-cheat.md` (what the server will recheck), `design-language.md` (player card, XP bar, level-up, garage, ghost).
- `roadmap/roadmap.md` (M3 items; time trial in M2), `roadmap/open-questions.md` (#10, #11, #72; anything new), `roadmap/changelog.md` (under "Unreleased": leveling, garage, challenges, time trial).
- `ideas/inbox.md`: mark the macOS smoke-test note as handled.
- `prompts/README.md`: save this prompt as `prompts/21-leveling-garage-challenges-time-trial.md` if it isn't there already, mark 21 as Done (or which parts are done), and add a placeholder row for 22.

## Don't

- Don't add purchases, currencies for real money, ads, loot boxes, accounts, online features, leaderboards or analytics.
- Don't lock any series, track, car, make, mode or difficulty behind a level.
- Don't let XP, level or prestige affect physics, AI, matchmaking or any future rating.
- Don't use real brands, sponsors or names in cosmetics.
- Don't add dependencies without explaining why in your report. A major new dependency needs an ADR.
- Don't decide open questions in code beyond what this prompt decides. If you hit one, leave a `TODO(open-question #N)` comment and list it in your report.

## When you are done

1. For each part: done or not, its commit, and anything left open.
2. List every file you created or changed, grouped by part.
3. Leveling: the XP table, the curve, hours to level 50 at typical play, and the unlock table.
4. Challenges: the pool and the rewards. Time trial: how ghosts are stored and their size.
5. The macOS smoke test: what it saw, the cause, the fix, and the workflow result.
6. Report the check results, the Node version, and confirm all golden hashes are unchanged.
7. Describe the screenshots and say what needs a human playtest.
