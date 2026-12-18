# 0012 – PC wrapper for the paid PC version

- **Status:** Accepted (2026-12-18, prompt 20): Electron. The real-hardware checks listed under "Still to check" are the owner's to do and could reopen it.
- **Date:** 2026-12-14 (proposed), 2026-12-18 (accepted)
- **Deciders:** Project owner (prompt 20)
- **Related:** [ADR 0001](0001-tech-stack.md) (this ADR takes over its "PC packaging" choice), [platforms.md](../technical/platforms.md#pc-version-plan-prompt-18-part-e), open questions #19 (PC wrapper), #20 (stores), #69 (trademark check), [roadmap](../../roadmap/roadmap.md) M6

## Context

The owner's plan (2026-12-14): **free on the web first** (0.1.0, M2), then a **proper paid PC version** (Windows first, then macOS and Linux), then an iPhone version. The PC version wraps the same client code: no second engine, no rewrite. It must:

- Run the Three.js renderer (WebGL2 today, WebGPU later), the Web Audio synthesis (prompt 18) and the Gamepad API exactly as the web version does: the game's look, sound and handling must not change between web and PC.
- Work **offline**: the game needs no server (no accounts or online play before M4), so every file ships inside the app.
- Save settings and championships as **files** in the user's profile, so Steam Cloud (or a manual backup) can carry them; the web version keeps them in the browser.
- Offer **fullscreen and windowed** play, resolution following the window, a render scale for slower machines, and the graphics presets.
- Integrate with **Steam** if the game ships there (#20): achievements later, cloud saves, overlay, Steam Input.
- Be signed (Windows code signing, macOS notarisation) for smooth installs.

The client is ready for a wrapper: browser globals live behind `client/src/platform/platform.ts` (a desktop platform can replace storage with files, and audio start no longer needs a user gesture in a wrapper), and since prompt 18 the build uses **relative paths** (`base: "./"`), so the built folder runs from any location. Note: Chromium refuses ES module scripts from `file://`, so a wrapper serves the folder through its own protocol (Electron `protocol.handle`, Tauri's asset protocol) rather than opening `index.html` as a file.

## Options considered

### Option A – Electron (Chromium + Node.js)

- Pros: **the same Chromium on every OS**, the engine all our e2e tests run in, so WebGL2, Web Audio, the Gamepad API (with vibration) and the CSS behave identically on Windows, macOS and Linux; mature Steamworks bindings for Node (for example `steamworks.js`) including the overlay; large ecosystem for auto-update, signing and installers (electron-builder / Electron Forge); WebGPU arrives with Chromium.
- Cons: big download (about 100 MB for the runtime; the game itself is about 3 MB) and more memory; a Chromium security update means a new app release; the Steam overlay needs Electron-specific flags.

### Option B – Tauri (system web view + Rust)

- Pros: small app (a few MB, uses the OS web view), lower memory, Rust core with a good permission model, built-in updater.
- Cons: **three different web engines**: WebView2 (Chromium) on Windows, WebKit (WKWebView) on macOS and WebKitGTK on Linux. WebGL performance, Web Audio details and especially **Gamepad API support differ** (WebKitGTK's gamepad support is limited and depends on the distribution); every OS needs its own testing and workarounds. Steam integration through Rust crates is younger, and the Steam overlay generally does not draw over system web views.

### Option C – NW.js or another Chromium shell

- Pros: Chromium everywhere like Electron, slightly simpler packaging.
- Cons: smaller community and fewer tools for Steam, updates and signing; no advantage over Electron for this game.

### Option D – A native port (e.g. a game engine)

- Pros: best performance and store integration.
- Cons: a second codebase; breaks the "one TypeScript codebase" rule of ADR 0001 and the shared physics. Rejected for this game.

## Decision

**Electron** (owner, prompt 20, 2026-12-18; closes open question #19).

Reason: the same Chromium on every OS, which is the engine every test already runs in, so the handling, the synthesised audio, WebGL2 and gamepads behave the same on PC as on the web; and the most mature Steam tooling. A stand-alone app first: no Steam integration until #20 is decided (Steamworks needs an app ID).

**Still to check, by the owner on real machines** (any of these failing could reopen the decision): 60 fps on the Proving Oval at High on a mid-range laptop (#32); gamepads (Xbox and PlayStation) on each OS, with vibration; the sound on each OS; the Steam overlay and Steam Input in a test app (#20). The minimal Tauri build was not made: the owner chose Electron on the reasons above.

### What was recommended (2026-12-14)

**Recommendation: Electron**, because consistency with the web version matters more for this game than download size: the handling, the synthesised sound and gamepad play are tested in Chromium today and must feel the same on PC, and Steam (#20) is most mature on Electron. A 100 MB runtime is well inside the PC size goal (under 500 MB, platforms.md).

*(Before prompt 20)* **Not decided:** the owner chooses after these tests, on real machines: (1) a minimal Electron build and a minimal Tauri build of the current client on Windows 10/11, macOS and Ubuntu; (2) 60 fps on the Proving Oval at High on a mid-range laptop (#32); (3) a gamepad (Xbox and PlayStation) on each OS; (4) the sound (Web Audio) on each OS; (5) the Steam overlay and Steam Input in a test app (needs a Steamworks account, #20).

## Versions and update policy (prompt 20)

- **Pinned exactly** in `desktop/package.json` (no `^` or `~`): Electron **45.8.1** (Chromium 156.0.8078.157, Node 24.24.0 inside). The packager, **electron-builder 26.18.0**, is pinned the same way (part C, below).
- **Which version:** the newest stable Electron release that is older than pnpm's minimum release age (a supply-chain rule: pnpm refuses packages published in the last day without an explicit exception). On 2026-12-18 45.8.2 was a few hours old, so 45.8.1.
- **Updates:** a Chromium or Electron security release means **a new app release**: the app has no auto-updater (nothing leaves the PC), so players get the fix only with a new version. Check the Electron releases page at least before every app release and once a month; take every patch release of the pinned major; move to a new major when the current one leaves Electron's support window (the three newest majors). After any Electron update, run `pnpm e2e` (with the Electron test) and the PC playtest list in [release-checklist.md](../technical/release-checklist.md).
- Electron downloads its runtime on first use (since Electron 45 it has no install script), so `pnpm install` needs no permission to run build scripts.

## How the app is built (prompt 20 part A)

- **Package:** `@game/desktop` in `desktop/`: the main process (`src/main.ts`), the preload script (`src/preload.ts`), the file saves (`src/storage.ts`), the window memory (`src/window-state.ts`) and the protocol (`src/protocol.ts`), bundled with Vite (already the client's bundler) into `desktop/dist/` with the client's production build copied in as `dist/renderer/`. The packaged app needs no `node_modules`.
- **Loading the game:** the built client is served through Electron's `protocol.handle` as `app://game/…` (a privileged, secure, fetch-capable scheme), never `file://`, with the web release's Content-Security-Policy on every response (a unit test checks it is word for word the one in `deploy/`).
- **Security:** context isolation on, Node integration off, the renderer sandboxed, web security on; DevTools off in a packaged app; no application menu on Windows and Linux (no reload or DevTools shortcuts); navigation away and new windows refused; webviews refused; every permission request refused; every request that is not the app's own scheme (or `data:`/`blob:`) cancelled, so nothing loads from or goes to the internet (Chromium's spelling-dictionary download is switched off for the same reason); one copy of the app at a time. The preload exposes a **minimal bridge** (`window.desktopBridge`: load and save, fullscreen, vsync, the display's refresh rate, quit), and the main process checks the sender and every argument of each message.
- **Saves (the open point above, decided):** **one JSON file per storage key**, mirroring the web storage keys and formats exactly (`settings.v1.json`, `championship.stock.v1.json`, …), in `saves/` in the app's user-data folder; written safely (a temporary file, the previous good file kept as `.bak`, then an atomic rename); a damaged file is moved aside and its backup used. Window size, position, fullscreen and vsync live apart in `window/window.v1.json`. The user-data folder is named after `GAME_NAME` (`%APPDATA%\CFT Academy` on Windows, `~/Library/Application Support/CFT Academy` on macOS, `~/.config/CFT Academy` on Linux); a rename after the trademark check (#69) would need a one-time move of the old folder.
- **Desktop platform in the client:** `client/src/platform/desktop.ts`, chosen at runtime when the bridge is present (`platform/create.ts`); the rest of the client only sees optional capabilities (`platform.desktop`, `platform.audioNeedsGesture`).
- **Fuses and ASAR:** see "Packaging" below (part C).

## Packaging (prompt 20 part C)

- **Packager: electron-builder** (26.18.0, pinned; a devDependency of `@game/desktop` only, nothing of it ships in the app). One config file, `desktop/electron-builder.config.cjs`, builds every package the owner asked for: a Windows **NSIS installer** and a **portable .exe** (x64 and arm64, one file per architecture), a Linux **AppImage** (x64) and a macOS **dmg** (x64 and arm64). The name, file names and version come from `GAME_NAME` and `GAME_VERSION` in `shared/src/game-info.ts`, not from `desktop/package.json`.
- **Why not Electron Forge** (the other maintained option): Forge's Windows installers are Squirrel (installs silently per user and is built around its own auto-updater, which this app does not have) or an MSI through the WiX toolset (Windows only); it has no portable .exe, and its AppImage maker is a community plugin. electron-builder does all four package types from one config, builds and edits Windows executables from Linux or macOS, sets the fuses, and can be told never to publish (`publish: null`). The price: about 260 extra dev packages in the lockfile (none in the app), and on Linux or macOS the NSIS step needs Wine (the Windows packages are built on a Windows runner in CI, below; in the dev container the unpacked Windows apps for x64 and arm64 built, but Wine 9 crashed on the NSIS step, so the installers themselves were first built by the workflow). Its one build-script dependency (`electron-winstaller`, for the Squirrel target we do not use) is denied in `pnpm-workspace.yaml` (`allowBuilds`).
- **Fuses** (switches baked into the Electron binary, set at packaging): **off**: running the app as plain Node (`ELECTRON_RUN_AS_NODE`), the `NODE_OPTIONS` variable, the `file://` extra privileges; **on**: cookie encryption, **loading the app only from its `app.asar`**. **Kept on:** the Node inspector switches, because Playwright drives the packaged app through them in the smoke test; turning them off (and ASAR integrity validation, Windows and macOS only) belongs to a store build and is in `ideas/inbox.md`. Checked on the Linux build (prompt 20): `ELECTRON_RUN_AS_NODE=1` does not run the binary as Node.
- **Unsigned** until a paid release (Windows code signing and macOS notarisation: costs and steps in [platforms.md](../technical/platforms.md#before-a-paid-release)). Windows SmartScreen and macOS Gatekeeper warn before the first start; how to get past them for testing is in the [release checklist](../technical/release-checklist.md#7-pc-build). The mac build is signed ad hoc (`identity: "-"`), which Apple-silicon Macs need to run an app at all.
- **No auto-update, nothing published:** a new version is a new download.
- **CI:** `.github/workflows/pc-build.yml` builds on a Windows, a macOS and a Linux runner on a version tag (`v*`) and by hand, smoke-tests each package (`tests/e2e/desktop-smoke.mjs`, Playwright's Electron support) and keeps the packages as workflow artifacts for 30 days.
- **Sizes (0.1.0, measured 2026-12-18):** AppImage 119 MB; unpacked Windows app 314 MB (x64) / 312 MB (arm64); the Windows installers wrap a compressed app of 108 MB (x64) / 102 MB (arm64) and come out a little larger (the archives were built here; the installers themselves on the Windows runner). The game itself is about 4 MB of that (`app.asar`); the rest is Electron.

## Consequences

Now that Electron is accepted (prompt 20):

- A `desktop/` package (`@game/desktop`) with the Electron main process, a desktop platform implementation (file saves in the user's app-data folder, fullscreen toggle on F11 and Alt+Enter, window size and render scale settings), and the packaging config; the client gets no PC-only code outside its platform layer.
- A new dependency (Electron and a packager) with its own ADR note on version pinning and update policy.
- Release pipeline (part C): unsigned Windows installer and portable .exe, macOS dmg and Linux AppImage from one electron-builder config and a CI workflow; signing (Windows) and notarisation (macOS) before a paid release.
- The PC e2e smoke test (`tests/e2e/desktop-smoke.mjs`) runs the packaged app with Playwright's Electron support, here and in CI.

If Tauri is chosen instead: the same `desktop/` layout with a Rust core, plus per-OS testing and workarounds for the web-view differences above.

## Open questions

- ~~#19 (this ADR): Electron or Tauri~~: Electron (2026-12-18).
- #20: Steam, itch.io or both (decides how much Steam integration the wrapper needs).
- #69: the formal trademark check of the name before the paid release.
- #7: the PC price and whether the PC version adds content over the free web version.
- ~~Save format~~: one JSON file per storage key (prompt 20 part A, above).
