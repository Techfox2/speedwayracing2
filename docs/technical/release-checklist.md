# Release checklist (web and PC)

> **Status: Living document** (prompt 18 part D). Run it for every web release, from 0.1.0 on. Sections 1–6 are the web release; [section 7](#7-pc-build) is the PC build (prompt 20 part C). The iPhone version gets its own list when it exists ([platforms.md](platforms.md)).

The web version is a static site: `pnpm build` makes `client/dist/`, and `pnpm deploy:web` uploads it to the owner's own server over SSH as an atomic release ([tools/deploy/deploy-web.mjs](../../tools/deploy/deploy-web.mjs)). Nothing in the game talks to a server: no accounts, analytics, ads or cookies; settings and championships stay in the player's browser.

## 1. Before the release

- [ ] The version: `GAME_VERSION` in [`shared/src/game-info.ts`](../../shared/src/game-info.ts) is the one place it is written (the about screen, the page's `<meta name="version">` and the release folder name read it). Raise it: patch for fixes (0.1.1), minor for new content (0.2.0).
- [ ] [`roadmap/changelog.md`](../../roadmap/changelog.md): a section for the version, in player-facing words, with the date.
- [ ] Shipped ideas moved to `ideas/shipped/`, the roadmap ticked (CLAUDE.md).
- [ ] Every third-party file has a row in [`assets/CREDITS.md`](../../assets/CREDITS.md), and the about screen's credits (`client/src/ui/about-screen.ts`) match it.
- [ ] All checks pass on the commit to release, with Node 26:
  `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm e2e`, `pnpm models:build --check`, `pnpm logo:build --check`, `pnpm track check --all`.
- [ ] The golden hashes in `shared/` are unchanged unless the release changes physics on purpose (then the changelog says so).
- [ ] The working tree is clean and the commit is pushed (the deploy refuses uncommitted changes; the release folder carries the commit).

## 2. Look at the build

- [ ] `pnpm build` reports no errors; `client/dist/` has `index.html`, the icons, `assets/` with hashed names, and a `.br` and `.gz` copy beside each text file and model.
- [ ] Download size: 0.1.0 is 3.7 MB as built, 0.6 MB with Brotli ([platforms.md](platforms.md#web-release-prompt-18-part-d) has the latest numbers). A big jump needs a reason.
- [ ] `pnpm --filter @game/client preview` and play a race in a desktop browser: title, how to play, settings (sound, graphics), a quick race, a championship round, about.
- [ ] A human listen with headphones (the audio guide's review list) when the sound changed.

## 3. Pre-release playtest (about 20 minutes)

On a desktop computer with a real GPU, in Chrome or Edge and in Firefox (Safari too if you have a Mac), from a fresh private window, once with the keyboard and once with a gamepad:

- [ ] The title screen: the logo, the framing line, the browser tab's name and icon. The first key starts the menu music; M mutes and unmutes.
- [ ] How to play, Settings and About open, read well and close (Esc, B). Change a volume and the graphics, reload: they are remembered.
- [ ] A quick race in each series on a different track each: the first-race hints show once; the engines, tyres, kerbs and crowd sound right; the HUD is readable; the race reaches the results.
- [ ] A pit stop on an oval (the limiter beep, the air guns, the timer).
- [ ] A championship round: pause, How to play and Settings from the pause menu, then Retire: the round is a DNF and the season carries on.
- [ ] Graphics High holds a smooth frame rate on the machine; if not, the "Running slowly?" tip appears within about 10 s and Low helps.
- [ ] Switch to another browser tab during a race: the race pauses and the sound stops; back again, it resumes from the pause menu.
- [ ] Note anything odd in a playtest file ([docs/playtests/](../playtests/README.md)) and fix it before the release, or write it down as known.

## 4. Deploy

First time on a server: see [platforms.md](platforms.md#web-hosting-prompt-18-part-d) (the folder, the SSH key, the web server example and HTTPS).

```sh
cp deploy.env.example deploy.env        # once; fill in your own server details (git-ignored)
pnpm deploy:web --dry-run               # shows the release name and every command; connects to nothing
pnpm deploy:web                         # build, upload releases/<version>-<commit>/, switch `current`
```

- [ ] The dry run shows the right host, folder and release name.
- [ ] The deploy prints `live: <version>-<commit>`.

## 5. After the deploy

- [ ] The smoke test against the live site (a browser run: title, version, headers, audio, About, a race; it fails on any console error or Content-Security-Policy violation):
  `node tests/e2e/deploy-smoke.mjs https://your-domain/`
- [ ] Open the site in a fresh private window: the title shows the game's name and the about screen the new version.
- [ ] The browser's developer tools show no console errors and no Content-Security-Policy reports.
- [ ] Response headers: `Content-Encoding: br` (or gzip) on the JavaScript, `Cache-Control: no-cache` on `index.html`, a year and `immutable` on `assets/`, the security headers on every response.
- [ ] A phone or tablet shows the "desktop browsers only" message.
- [ ] Play one quick race to the flag.

## 6. If something is wrong

```sh
pnpm deploy:web --rollback              # `current` back to the release before; instant
```

Then fix, raise the patch version and release again. The server keeps the newest `DEPLOY_KEEP` releases (default 5).

## 7. PC build

The PC app ([ADR 0012](../decisions/0012-pc-wrapper.md), [desktop/README.md](../../desktop/README.md)) is the same game in an Electron window. Its packages are built by electron-builder from [`desktop/electron-builder.config.cjs`](../../desktop/electron-builder.config.cjs); the version is `GAME_VERSION`. **Nothing is signed yet**: Windows and macOS warn before the first start (below). Signing and notarisation come before a paid release ([platforms.md](platforms.md#before-a-paid-release)). Packages land in `desktop/release/`, which is git-ignored: never commit one.

| Package | File (0.1.0) | Built where |
| --- | --- | --- |
| Windows installer, x64 and arm64 | `CFT-Academy-0.1.0-windows-x64-setup.exe`, `…-windows-arm64-setup.exe` | a Windows PC or the Windows runner (on Linux and macOS the installer step needs Wine) |
| Windows portable .exe, x64 and arm64 (no install; saves still go to `%APPDATA%`) | `…-windows-x64-portable.exe`, `…-windows-arm64-portable.exe` | as above |
| Linux AppImage, x64 | `CFT-Academy-0.1.0-linux-x86_64.AppImage` (119 MB) | Linux (built and smoke-tested in the dev container, prompt 20) |
| macOS dmg, x64 and arm64 | `…-macos-x64.dmg`, `…-macos-arm64.dmg` | a Mac only (the macOS runner) |

(File names come from `GAME_NAME`; they change with the name.)

### Build it yourself

On the machine whose package you want (Node 26 and pnpm as in the [README](../../README.md)):

```sh
pnpm install
pnpm desktop:package        # builds the game, the app and this OS's packages into desktop/release/
pnpm desktop:smoke          # starts the package and plays the smoke test (needs Playwright, tests/README.md)
```

`pnpm --filter @game/desktop package:win` (or `package:mac`, `package:linux`) picks the target OS by hand; a Mac can build all three, Linux builds Linux and, with Wine, Windows.

### Get the Windows build from GitHub

The workflow [`.github/workflows/pc-build.yml`](../../.github/workflows/pc-build.yml) (**PC build**) builds the Windows, macOS and Linux packages on GitHub's own machines, starts each one with the smoke test, and keeps them for 30 days. It runs:

- **by hand:** on GitHub, the repository's **Actions** tab → **PC build** (left) → **Run workflow** → pick the branch → **Run workflow**. (GitHub shows the button only once the workflow file is on the default branch, `main`; until then use a tag.)
- **on a version tag:** `git tag v0.1.0 && git push origin v0.1.0` (the tag should match `GAME_VERSION`).

A run takes about 15–30 minutes. When it is green, open the run and scroll to **Artifacts**: `pc-build-win` is a zip with the four Windows files, `pc-build-mac` and `pc-build-linux` the others. Downloading needs a GitHub sign-in. If a job is red, its log names the failing step; the smoke test prints `ok:` for each check it passed.

**The smoke test's diagnostics (prompt 21 part E).** Each job also keeps `smoke-test-win`, `smoke-test-mac` or `smoke-test-linux` (30 days), pass or fail: `first-screen-*.png` (what the window showed first), `console-*.log` (the page's console), `main-*.log` (the app's own output) and `diagnostics.json` (the screens on show, the GPU feature status, whether WebGL2 was there and its renderer). The log line `… graphics: first screen …` names the screen without downloading anything. The test starts the app with software graphics (SwiftShader); if that gives the "WebGL2 needed" screen it starts it once more with the machine's own graphics.

**macOS on CI.** Run 50457038921 timed out waiting for the start screen on the macOS job. The cause: on GitHub's Apple-silicon runner, SwiftShader (the software graphics the test asks for) gives the app no WebGL2, so the game showed its "WebGL2 needed" screen, which the old test did not look for. With the runner's own graphics (ANGLE on Metal, an "Apple Paravirtual device") WebGL2 works, and in run 50572808321 the full smoke test passed there that way (start screen, settings, a race, Quit, no console errors). Should a macOS runner ever have no WebGL2 at all, then, and only on the macOS job (`SMOKE_ALLOW_NO_WEBGL=1` in the workflow), a "WebGL2 needed" screen still passes: the test checks the app itself (it opens, its title, `app://`, the bridge, no Node, no unexpected console errors, a clean close) and writes a warning to the run's summary that the start screen, settings, a race and Quit were **not** tested. The players' app is the same either way; only the test's switches differ. **Before a Mac release, a real Mac must still run** the full smoke test (`pnpm --filter @game/desktop package:mac`, then `node tests/e2e/desktop-smoke.mjs` with no `SMOKE_ALLOW_NO_WEBGL`) and the PC playtest below on both an Apple-silicon and an Intel Mac (CI tests only the arm64 app, on a virtual GPU, so it says nothing about the frame rate or about the x64 build), and check that the first start (Gatekeeper) and the saves folder (`~/Library/Application Support/CFT Academy/saves/`) behave.

### Install and run it on Windows

1. Which file: **Settings → System → About → System type**. "x64-based processor" → the `x64` files; "ARM-based processor" (Surface Pro X, Surface Pro 9 5G, Surface Pro 11 / Laptop 7 with Snapdragon) → the `arm64` files. (The x64 build also runs on an ARM PC through emulation, slower.)
2. Unzip `pc-build-win.zip` (right-click → Extract All).
3. **Installer:** double-click `…-setup.exe`. It installs for your user only (no administrator prompt), lets you choose the folder, and adds a Start menu entry and a desktop shortcut. **Portable:** double-click `…-portable.exe`; it unpacks itself to a temporary folder at each start (a few seconds) and installs nothing.
4. **The unsigned-app warning.** Because the files are not signed and come from the internet, **Microsoft Defender SmartScreen** shows a blue window: *"Windows protected your PC – Microsoft Defender SmartScreen prevented an unrecognised app from starting. Running this app might put your PC at risk."* with only a **Don't run** button. Click **More info**: it shows *App: …setup.exe* and *Publisher: Unknown publisher*, and a **Run anyway** button. Click it (once per file; Windows remembers). Alternative before starting: right-click the file → **Properties** → tick **Unblock** at the bottom → OK, and SmartScreen does not ask. If **Smart App Control** is on (Windows 11: Windows Security → App & browser control → Smart App Control), it blocks unsigned apps with no Run anyway button; for testing you would have to switch it off, which on some Windows 11 versions cannot be undone without resetting Windows, so decide that for yourself or test on another PC. Signing (before a paid release) removes all of this.
5. The game starts in a window on the title; any key opens the main menu. F11 or Alt+Enter switches fullscreen; **Quit** on the main menu closes it.
6. **Saves** live in `%APPDATA%\CFT Academy\saves\` (one JSON file per save; window size in `%APPDATA%\CFT Academy\window\`). Uninstalling (Settings → Apps → Installed apps) keeps them; delete that folder by hand for a clean start.

### Linux and macOS, briefly

- **Linux AppImage:** `chmod +x CFT-Academy-*.AppImage` (a zip from GitHub drops the flag) and start it. It needs FUSE 2 (`libfuse2`, or `libfuse2t64` on Ubuntu 24.04); without it, `APPIMAGE_EXTRACT_AND_RUN=1 ./CFT-Academy-….AppImage`. **Ubuntu 23.10 and later** block the user namespaces Chromium's sandbox needs, so an Electron AppImage can stop at once with a "SUID sandbox helper" error; the safe fix is the distribution's own (an AppArmor profile, which a .deb or Flatpak can bring, in `ideas/inbox.md`); for a quick test only, start it with `--no-sandbox`. Not checked on a real Ubuntu desktop yet (the dev container runs as root); open question #73.
- **macOS dmg:** open it and drag the app to Applications. Unsigned and not notarised, so the first start says it "cannot be opened because Apple cannot check it": **System Settings → Privacy & Security → Open Anyway** (or right-click the app → Open), once.

### PC playtest (about 20 minutes, on the real machine)

- [ ] **Fullscreen:** F11 and Alt+Enter switch both ways; Settings → Display → Window shows the same; a restart opens it the way it was left.
- [ ] **Render scale:** Settings → Display → Render scale 50 %, 100 %, 150 %, 200 % in a race: the picture gets visibly softer or sharper and the frame rate follows.
- [ ] **Frame cap:** 30, 60 and Match display hold that rate (the Windows Game Bar's performance overlay, Win+G, shows fps); Unlimited goes above the display's rate with vsync off.
- [ ] **Vsync** off and on (it applies after a restart, as the setting says).
- [ ] **Graphics presets:** Low, High and Ultra; Ultra at 60 fps on the Proving Oval is the question for minimum specs (#32).
- [ ] **A gamepad** (Xbox, and PlayStation if you have one): the menus, a race, the Controls tab. **Vibration:** a wall hit, contact with a car, the kerbs and the gravel rumble; Settings → Vibration off stops it.
- [ ] **Rebinding:** Settings → Controls: rebind steer left to another key and a pad button, race with them, check How to play and the first-race hints show the new keys; Reset to defaults.
- [ ] **Saves survive a restart:** change a volume, a binding and the graphics, play a championship round, Quit, start again: all of it is still there.
- [ ] **Audio:** the menu music starts without a click, the engines, tyres, kerbs and crowd sound right, M mutes; unplugging headphones does not break the sound.
- [ ] **Switching away:** minimising the window in a race (Win+D or the minimise button) pauses it and stops the sound. Alt+Tab to another window lets go of the controls but does not pause (as a browser window losing focus); note whether it should. The PC going to sleep and waking keeps the game alive.
- [ ] Note anything odd in a playtest file ([docs/playtests/](../playtests/README.md)) with the PC model, Windows version and the build's file name.

