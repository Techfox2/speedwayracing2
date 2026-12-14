# 0012 – PC wrapper for the paid PC version

- **Status:** Proposed
- **Date:** 2026-12-14
- **Deciders:** Project owner (after the OS tests below)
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

## Decision (proposed, not taken)

**Recommendation: Electron**, because consistency with the web version matters more for this game than download size: the handling, the synthesised sound and gamepad play are tested in Chromium today and must feel the same on PC, and Steam (#20) is most mature on Electron. A 100 MB runtime is well inside the PC size goal (under 500 MB, platforms.md).

**Not decided:** the owner chooses after these tests, on real machines: (1) a minimal Electron build and a minimal Tauri build of the current client on Windows 10/11, macOS and Ubuntu; (2) 60 fps on the Proving Oval at High on a mid-range laptop (#32); (3) a gamepad (Xbox and PlayStation) on each OS; (4) the sound (Web Audio) on each OS; (5) the Steam overlay and Steam Input in a test app (needs a Steamworks account, #20).

## Consequences

If Electron is accepted:

- A `desktop/` package (`@game/desktop`) with the Electron main process, a desktop platform implementation (file saves in the user's app-data folder, fullscreen toggle on F11 and Alt+Enter, window size and render scale settings), and the packaging config; the client gets no PC-only code outside its platform layer.
- A new dependency (Electron and a packager) with its own ADR note on version pinning and update policy.
- Release pipeline: signed Windows installer first (M6), then macOS (notarised) and Linux (AppImage or Steam's runtime).
- The PC e2e smoke test runs the packaged app with Playwright's Electron support.

If Tauri is chosen instead: the same `desktop/` layout with a Rust core, plus per-OS testing and workarounds for the web-view differences above.

## Open questions

- #19 (this ADR): Electron or Tauri, after the tests above.
- #20: Steam, itch.io or both (decides how much Steam integration the wrapper needs).
- #69: the formal trademark check of the name before the paid release.
- #7: the PC price and whether the PC version adds content over the free web version.
- Save format: one JSON file per series and one for settings (mirroring the web storage keys), or a single file.
