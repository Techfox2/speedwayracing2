# Prompt 20: The PC version, part 1: Electron app, PC settings, key rebinding and builds

Copy everything below the line into a new Claude Code session opened on this repository.

---

You are continuing **CFT Academy**, an original arcade racing game. Version 0.1.0 runs free in desktop browsers. The owner's order is: the free web version first, **then a proper PC version**, then an iPhone version. This session starts the PC version (milestone M6): the game as a desktop app for **Windows first** (the owner plays on a Microsoft Surface), then Linux and macOS, with the settings PC players expect and **key rebinding** (which the web version gets too).

This session has **four parts**, in this order. **Commit and push after each part** with all checks passing. A target that isn't met in one part must not block the next: commit what works, record the gap as an open question, mark affected tests `todo` with the reason, and carry on. It runs **without stopping to ask the owner**: where something is unclear, pick what best fits the docs, write down why, and list it in your report.

- **Part A: the Electron app** (`desktop/`) and the desktop platform layer.
- **Part B: PC settings and key rebinding.**
- **Part C: builds**: Windows installer and portable build, Linux AppImage, macOS configuration, and automated builds on GitHub.
- **Part D: store preparation** (docs only).

## Decision (this prompt, for the owner)

- **The PC wrapper is Electron.** ADR 0012 recommends it over Tauri: the same Chromium on every OS, which is the engine every test already runs in, so the handling, the synthesised audio, WebGL2 and gamepads behave the same on PC as on the web; and the most mature Steam tooling. Set ADR 0012 to **Accepted** with this reason, noting that the real-hardware checks it lists (60 fps on a mid-range laptop, gamepads, audio on each OS, the Steam overlay) are still to be done by the owner and could reopen it. Close #19.
- **No Steam integration yet** (#20 is still open, and Steamworks needs an app ID): this session builds a stand-alone app.

## Read first

1. `CLAUDE.md`: follow every rule in it.
2. `docs/decisions/0012-pc-wrapper.md`, `docs/technical/platforms.md` (the PC version plan), `desktop/README.md`, `roadmap/roadmap.md` (M6), `roadmap/open-questions.md` (#19, #20, #32, #69, #72).
3. `client/src/platform/platform.ts` (the platform layer: storage, viewport, device check, audio, reload), `client/src/main.ts`, `client/vite.config.ts`, `client/src/bundle/`.
4. `client/src/input/` (keyboard, gamepad, input source, snap steering), `client/src/ui/settings-screen.ts` and `settings.ts`, `client/src/render/quality.ts`, `docs/game-design/controls.md`, `docs/art-and-audio/design-language.md`.
5. `tools/deploy/` and `docs/technical/release-checklist.md` (how the web release is built), `tests/e2e/` (how the e2e tests drive the game).

## Part A: The Electron app

- A new workspace package **`@game/desktop`** in `desktop/` with the Electron main process and a preload script. Pin exact versions of Electron and the packager (record the version-pinning and update policy in ADR 0012: a Chromium security update means a new app release).
- **Load the built client** from inside the app (no web server, works offline), through Electron's own protocol handler (Chromium refuses ES modules from `file://`, as ADR 0012 notes).
- **Security**: context isolation on, Node integration off, sandboxed renderer, the same strict Content-Security-Policy as the web build, no remote content, no `eval`, navigation and new windows blocked, and a minimal preload API (only what the desktop platform needs).
- **A desktop platform layer** in the client, chosen at runtime when the preload API is present, so the client has no PC-only code outside `client/src/platform/`:
  - **Saves as files**: settings and championships stored as JSON files in the app's user-data folder (the same formats as the web storage), written safely (write to a temporary file, then rename), with a fallback if a file is damaged.
  - **Audio** may start without a first click (a desktop app has no autoplay rule).
  - **Window**: remembers its size, position and fullscreen state; **F11** and **Alt+Enter** toggle fullscreen.
  - **Device check**: never shows the unsupported-device page (a desktop app is a desktop).
  - **Quit** from the start screen (a "Quit" button in the app only).
- The app name, window title and icons come from `GAME_NAME` and the app icons in `assets/export/icons/app/`.
- Root scripts: `pnpm desktop:dev` (runs the app on the dev client) and `pnpm desktop:start` (runs it on the built client).
- **Tests**: unit tests for the desktop storage (round trip, damaged file, missing folder); an e2e test that launches the Electron app with Playwright's Electron support, reaches the start screen, starts a race, changes a setting, **quits and relaunches** and finds the setting kept, toggles fullscreen, and shows no console errors.

**Commit and push** ("Prompt 20 part A: Electron app").

## Part B: PC settings and key rebinding

Settings players expect on PC, in the existing settings screen and design language (readable at 1280×720 and 800×600; keyboard and gamepad navigation):

- **Display** (desktop app only): fullscreen or windowed; **render scale** (for example 50–200% of the window's resolution); **frame rate cap** (30, 60, 120, 144, unlimited, and "match display"); vsync where Electron allows it.
- **Graphics**: add an **Ultra** preset above High for capable PCs (for example a larger shadow map, the full crowd and tree counts, more anti-aliasing), with the same performance safety as High (the "running slowly" tip). Keep Low and High exactly as they are.
- **Controller vibration** (web and PC): rumble on contact, wall hits, kerbs and gravel, through the Gamepad API's vibration where the browser and pad support it; an on/off setting.
- **Key rebinding** (web and PC): every keyboard action and every gamepad button can be rebound in a new **Controls** tab of the settings screen: press the action, press the new key or button; conflicts are shown and swapped or refused (state which); **Reset to defaults**; saved with the other settings. Snap steering, the pause key and menu navigation must keep working with any binding; Escape always opens pause (so a player can't lock themselves out). Update the How to play screen and the in-race hints to show the player's own bindings.
- **Tests**: unit tests for the binding store (rebind, conflict, reset, save and load) and for the frame cap; e2e: rebind steer-left to another key and drive with it; Ultra preset starts a race; vibration calls go out on a wall hit when enabled (spy on the API) and not when disabled.

**Commit and push** ("Prompt 20 part B: PC settings and key rebinding").

## Part C: Builds

- **Packaging** with electron-builder (or Electron Forge; state which and why in ADR 0012), version from the game's one version constant:
  - **Windows**: an NSIS installer and a portable `.exe`, x64 and arm64 if practical (a Surface may be ARM), unsigned for now (code signing is a later step; note what Windows SmartScreen will show and how to get past it for testing).
  - **Linux**: an AppImage, built and smoke-tested in this container (launch it under a virtual display and run the e2e smoke test against it).
  - **macOS**: the configuration for a `.dmg` (x64 and arm64), built only on a Mac (unsigned, not notarised; notarisation is a later step).
- **Automated builds on GitHub**: a GitHub Actions workflow that builds the Windows, macOS and Linux packages on their own runners when a version tag is pushed (and by hand), runs the Electron smoke test on each, and uploads the packages as build artifacts, so the owner can download the Windows build. If pushing a workflow file is refused in this session (it can need extra GitHub permission), commit it under `desktop/ci/` with instructions to move it to `.github/workflows/`, and say so in your report.
- Built packages are never committed (git-ignored).
- **Docs**: a "PC build" section in `docs/technical/release-checklist.md`: how to build locally, how to get the Windows build from GitHub, how to install and run it on Windows (including the unsigned-app warning), and a short PC playtest list (fullscreen, render scale, frame cap, a gamepad with vibration, rebinding, saves surviving a restart, audio).

**Commit and push** ("Prompt 20 part C: PC builds").

## Part D: Store preparation (docs only, no code)

In `docs/technical/platforms.md` and the roadmap, prepare what the paid PC release still needs, without deciding it:

- **Stores (#20)**: what Steam (Steamworks fee, app ID, store page, the overlay with Electron, Steam Input, cloud saves, achievements) and itch.io each need, and a recommendation.
- **A draft achievements list** (about 15–25, all from things the game already tracks: first win, a championship title per series, a clean race, a pit stop under a set time, every track raced, and so on), marked as a draft.
- **A draft store-page text** (short and long description, features list) in the game's voice, marked as a draft, with no claims the game doesn't meet.
- **Before a paid release**: code signing (Windows) and notarisation (macOS) steps and costs; the trademark check (#69); the price (#7); minimum specs measured on real hardware (#32); the leveling question (#72).

**Commit and push** ("Prompt 20 part D: PC store preparation").

## Must not change

- Physics, AI, tracks, race rules and the web version's behaviour (apart from rebinding, vibration and the new settings, which the web version gets too). **All golden hashes stay unchanged.**
- The web build and `pnpm deploy:web` keep working exactly as before.

## Checks (after every part)

- `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm e2e`, `pnpm models:build --check` and `pnpm track check --all` pass, plus the new Electron e2e test. If Node 26 can be installed, run them on it; if not, say so.
- Screenshots at `deviceScaleFactor: 2` (or the Electron window at 2×): the desktop app's start screen with Quit, the Display settings, the Controls tab mid-rebind, and an Ultra race. Describe them.

## Docs to update in the same change

- ADR 0012 (Accepted, versions and update policy, the packager), the ADR index, `desktop/README.md`, `client/README.md` (the desktop platform), `docs/technical/platforms.md`, `docs/game-design/controls.md` (rebinding, vibration, F11 / Alt+Enter), `design-language.md` (new settings screens), `docs/technical/release-checklist.md`, `tests/README.md`.
- `roadmap/roadmap.md` (M6 items done or in progress; rebinding ticked in M2), `roadmap/open-questions.md` (#19 closed; anything new), `roadmap/changelog.md` (rebinding, vibration and the Ultra preset under "Unreleased" for the web; the PC app as a separate entry once it's released).
- `prompts/README.md`: save this prompt as `prompts/20-pc-version-electron.md` if it isn't there already, mark 20 as Done (or which parts are done), and add a placeholder row for 21.
- New ideas go to `ideas/inbox.md`.

## Don't

- Don't add Steam, accounts, online play, auto-update servers, telemetry or anything that sends data off the player's computer.
- Don't commit signing certificates, keys or passwords, or built packages.
- Don't give the renderer process Node access or load remote content in the app.
- Don't change physics, AI, tracks or race rules.
- Don't add dependencies beyond Electron, its packager and what they need without explaining why in your report.
- Don't decide open questions in code beyond what this prompt decides. If you hit one, leave a `TODO(open-question #N)` comment and list it in your report.

## When you are done

1. For each part: done or not, its commit, and anything left open.
2. List every file you created or changed, grouped by part.
3. The app: how it loads the game, its security settings, where saves live on each OS, and the package sizes.
4. Builds: what was built and tested here, what the GitHub workflow builds, and the exact steps for the owner to get and install the Windows build.
5. Report the check results, the Node version, and confirm all golden hashes are unchanged.
6. Describe the screenshots and say what the owner should test on their Surface.
