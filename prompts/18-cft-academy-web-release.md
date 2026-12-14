# Prompt 18: CFT Academy: name, audio, how to play, and the first web release

Copy everything below the line into a new Claude Code session opened on this repository.

---

You are continuing an original arcade racing game set in a made-up league, the SRL, with three series (SRL Stock, SRL Open, SRL GT with four makes), four ovals, three road courses, tyre wear, pit stops, a championship mode, a track builder and a cel-shaded design language. This session gets it ready for its **first public release, free in the web browser**, on the owner's own server.

This session has **five parts**, in this order. **Commit and push after each part** with all checks passing. A target that isn't met in one part must not block the next: commit what works, record the gap as an open question, mark the affected tests `todo` with the reason, and carry on. It runs **without stopping to ask the owner**: where something is unclear, pick the option that best fits the docs, write down why, and list it in your report.

- **Part A: the name "CFT Academy"** and its title screen.
- **Part B: audio.**
- **Part C: how to play, settings and the about screen.**
- **Part D: release build and deployment to an SSH server.**
- **Part E: plans for the PC and iPhone versions** (docs only).

## Owner's decisions (2026-12-14)

1. **The game is called "CFT Academy".** This answers open question #1. A web search on 2026-12-14 found no game of that name. A formal trademark check before the paid PC and iPhone versions is still to do (record it as an open question).
2. **The make "CFT Racing" stays as it is.** Close #64 with that decision.
3. **Hosting: the owner's own server, reached over SSH.** The game is a static site; deployment copies the build to the server. Close #9.
4. **Business model: free on the web first; then a proper PC version and an iPhone version.** Update #7. The web release has no ads, purchases or accounts.

## Read first

1. `CLAUDE.md`: follow every rule in it. Its working-title rule changes in Part A.
2. `README.md`, `docs/vision.md`, `docs/art-and-audio/design-language.md` and `audio-guide.md`, `docs/technical/platforms.md`, `docs/game-design/controls.md`, `game-modes.md`.
3. `shared/src/game-info.ts` (`GAME_NAME`), `shared/src/league.ts`, `client/src/platform/`, `client/src/ui/`, `client/src/hud/`, `client/src/main.ts`, `client/vite.config.ts`.
4. `assets/README.md`, `assets/CREDITS.md`, `roadmap/roadmap.md` (M2 web release, M6 PC), `roadmap/open-questions.md` (#1, #7, #8, #9, #19, #20, #32, #64), `roadmap/changelog.md`.
5. ADR 0001 (stack; PC wrapper still open).

## Part A: The name "CFT Academy"

- Set `GAME_NAME` to **"CFT Academy"**. It stays the only place in code the name appears.
- Replace the working title "Project Speedway" everywhere it's used as the name (README, docs, page title, start screen), and rewrite `CLAUDE.md`'s working-title rule: the name is now final, still read from the one constant in code, and still never used in package names (`@game/` stays).
- **Logo and title screen**: design a **CFT Academy wordmark** as our own SVG in the design language (palette, Saira Condensed, slanted blocks, ink outline), plus a small icon version for the browser tab (favicon set and an app icon at the sizes a web page and later a PC/iPhone build need). Show it on the start screen.
- **In the game's world**: the player is a driver from the **CFT Academy**, racing in the SRL's series. Add this framing in one or two lines on the start screen and in `docs/vision.md`. The SRL stays the league; CFT Racing stays a GT make. Keep it light: no story mode.
- Close #1 (name) and #64 (CFT Racing kept); add an open question for the formal trademark check before paid releases.

**Commit and push** ("Prompt 18 part A: CFT Academy").

## Part B: Audio

All sounds are **made in code with the Web Audio API** (synthesised), or properly licensed (CC0 preferred, every file credited in `assets/CREDITS.md` before it's committed). Follow `audio-guide.md` and update it.

- **Engines**: a synthesised engine per class (stock V8 rumble, high-revving open-wheel, and a distinct note for each GT make: for example front-engine burble, rear-engine flat wail, mid-engine rasp), pitched by speed and throttle, with simple gear changes. The player's engine loud and clear; AI engines quieter, positioned in stereo and fading with distance, with a cap on how many play at once.
- **Tyres**: squeal driven by slip angle; a scrub sound on kerbs and a crunch on gravel.
- **Contact and walls**: bumps and wall hits scaled by impact speed.
- **Draft**: a wind sound that changes in a draft.
- **Pit lane**: limiter tone, air guns during the stop.
- **Race**: countdown beeps, a finish sound, crowd ambience that swells as the player passes the main grandstand.
- **UI**: short, crisp clicks and confirms in the design language's tone.
- **Music**: a short original menu loop is welcome if it can be made in code; otherwise no music for now (record an open question).
- **Rules**: audio starts only after the first key press or click (browser autoplay rules); pauses when the game is paused or the tab is hidden; a **mute key** (add it to `controls.md`); CPU cost small (report it).

**Commit and push** ("Prompt 18 part B: audio").

## Part C: How to play, settings and about

- **How to play**: a screen reachable from the start screen and the pause menu, showing the controls for keyboard and gamepad (tap steering, throttle, brake and reverse, pit service, tyre panel, standings, mute, pause), and short explanations of drafting, tyre wear, pit stops, track limits and championship points. In the design language, readable at 1280×720 and 800×600.
- **First-race hints**: during the player's first race, a few short hints at the right moments (for example "Tap to steer" at the start, "Tuck in behind a car to draft" on the first straight, "Tyres worn: box this lap?" near the cliff). Shown once, remembered in local storage, and switchable off.
- **Settings**: a small settings screen with master, engine and effects volume, mute, graphics Low/High (moved here from the start screen if that tidies it), and "show hints". Saved through the platform layer.
- **About**: the game's name and version, credits (fonts and any sound files from `CREDITS.md`, with licences), a one-line note that the SRL, its series, makes, drivers, sponsors and tracks are made up, and a short **privacy note**: the game stores settings and championship progress only in the player's own browser, and sends nothing anywhere.
- **Retire from a championship round** (#61): add a "Retire" option to the pause menu during championship rounds (a DNF for that round), so a stuck player isn't trapped.

**Commit and push** ("Prompt 18 part C: how to play, settings and about").

## Part D: Release build and deployment over SSH

The session cannot reach the owner's server, so it **prepares and tests** the deployment; the owner runs it.

- **Version**: start at **0.1.0** in one place (shown on the about screen and in the page). Write the **first player-facing changelog entry** in `roadmap/changelog.md` for 0.1.0 (this is the first release, so a changelog entry is now right), in plain player language.
- **Release build**: `pnpm build` makes the web build with relative paths (so it works in any folder of the server), hashed file names, and **pre-compressed** copies of the large files (gzip and Brotli) next to them.
- **Unsupported devices**: if WebGL2 isn't available, or the page is opened on a phone or tablet, show a friendly screen in the design language ("CFT Academy runs in a desktop browser for now; an iPhone version is planned"). This decides #8 for now: desktop browsers only at launch.
- **Performance safety**: if the frame rate stays low for a few seconds on High, suggest switching to Low (#32 can't be measured here; this protects real players).
- **Deploy script**: `pnpm deploy:web` uploads the build with `rsync` over SSH. Settings come from environment variables (`DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_PORT`, `DEPLOY_PATH`), documented in a README, **never committed** (add an example file `deploy.env.example`; `.env*` stays ignored). Deploys are **atomic with rollback**: upload to a new versioned folder (for example `releases/0.1.0-<commit>`), then switch a `current` symlink; keep the last few releases; `pnpm deploy:web --rollback` switches back. A `--dry-run` option shows what would happen.
- **Server config examples**: `deploy/nginx.conf.example` and `deploy/apache.htaccess.example` with: serving the `current` folder; HTTPS (with a Let's Encrypt note); correct MIME types (`.glb` as `model/gltf-binary`, fonts, `.wasm` if any); serving the pre-compressed files; long cache headers for hashed files and no-cache for `index.html`; security headers including a Content Security Policy that the game passes (no external scripts or fonts).
- **Test it**: run the deploy script against a **local test target** (for example an SSH server in a container, or rsync to a local folder through the same code path), then serve that folder with the example nginx config in the container if possible, and run the e2e smoke test against it. Report exactly what was and wasn't tested.
- **Release checklist**: `docs/technical/release-checklist.md`: the steps the owner follows (set the env vars, `pnpm build`, `pnpm deploy:web --dry-run`, deploy, open the site, quick play test, rollback if needed), plus a short pre-release playtest list.
- Update `docs/technical/platforms.md` and the M2 milestone in `roadmap/roadmap.md`.

**Commit and push** ("Prompt 18 part D: web release build and deployment").

## Part E: Plans for the PC and iPhone versions (docs only, no code)

- **PC version**: update ADR 0001 and `platforms.md` with what the PC version needs (wrapper choice #19, Steam #20, saves, gamepad, window and resolution options, offline play) and what this session's work already provides (audio, settings, local saves). Write a **Proposed** ADR for the PC wrapper with the options and a recommendation; don't decide it.
- **iPhone version**: add it to the roadmap and `platforms.md`, with an open question for the approach (for example wrapping the web game in a native shell, or a native rebuild), and what it needs: **touch controls** (a design to draft in `controls.md`), performance on phones, App Store rules, saves.
- Add both to `roadmap/roadmap.md` as milestones after M2, and record their open questions.

**Commit and push** ("Prompt 18 part E: PC and iPhone plans").

## Checks (after every part)

- `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm e2e`, `pnpm models:build --check` and `pnpm track check --all` pass. If Node 26 can be installed, run them on it; if not, say so.
- e2e: the title screen shows "CFT Academy"; audio starts only after the first input and stops when muted (check the audio graph state, not the sound); the how-to-play, settings and about screens open and close with keyboard and gamepad; first-race hints show once; retire works in a championship round; the unsupported-device screen shows when WebGL2 is unavailable; the deploy dry run succeeds. No console errors.
- Screenshots at `deviceScaleFactor: 2`: the title screen with the logo, how to play, settings, about, a first-race hint in a race, and the unsupported-device screen. Describe them.

## Docs to update in the same change

- `README.md`, `CLAUDE.md`, `docs/vision.md`, `design-language.md` (logo and title screen), `audio-guide.md`, `controls.md` (mute key, retire, hints), `game-modes.md` (retire), `platforms.md`, the new `release-checklist.md`, ADR 0001 and the new PC-wrapper ADR, `assets/README.md` and `assets/CREDITS.md`.
- `roadmap/roadmap.md` (M2 web release, PC and iPhone milestones), `roadmap/open-questions.md` (#1, #8, #9, #61 and #64 closed; #7 updated; trademark check, music, PC wrapper, iPhone approach added), `roadmap/changelog.md` (0.1.0).
- `prompts/README.md`: save this prompt as `prompts/18-cft-academy-web-release.md` if it isn't there already, mark 18 as Done (or which parts are done), and add a placeholder row for 19.
- New ideas go to `ideas/inbox.md`.

## Don't

- Don't add accounts, online play, ranked, XP, ads, purchases, analytics, cookies or anything that sends data off the player's computer.
- Don't download sound or music files unless they're CC0 (or similarly free for commercial use) and credited; never use sounds from other games or real car recordings with unclear rights.
- Don't commit server addresses, user names, keys or passwords. The session doesn't connect to the owner's server.
- Don't build the PC or iPhone versions or touch controls in this prompt (plans only).
- Don't change physics, AI, tracks or cars, and keep all golden hashes unchanged.
- Don't add dependencies beyond what earlier prompts allowed without explaining why in your report. A major new dependency needs an ADR.
- Don't decide open questions in code beyond what this prompt decides. If you hit one, leave a `TODO(open-question #N)` comment and list it in your report.

## When you are done

1. For each part: done or not, its commit, and anything left open.
2. List every file you created or changed, grouped by part.
3. Audio: what each sound is made of, the CPU cost, and what needs a listen by a human.
4. Deployment: what the script does, how it was tested, and the exact commands the owner runs (with placeholders, no real server details).
5. Report the check results, the Node version, and confirm all golden hashes are unchanged.
6. Describe the screenshots and say what needs a human playtest before the release.
