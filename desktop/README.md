# desktop/

The **PC app** (`@game/desktop`): the same game as the web version in an [Electron](https://www.electronjs.org/) window, for Windows (first), Linux and macOS. Decided in [ADR 0012](../docs/decisions/0012-pc-wrapper.md) (Accepted, prompt 20); the plan and what the PC version still needs are in [platforms.md](../docs/technical/platforms.md#pc-version-plan-prompt-18-part-e).

## Run it

From the repository root:

| Command | What it does |
|---|---|
| `pnpm desktop:start` | Builds the client and the app, then runs the app on the built client (as players get it, without the installer). |
| `pnpm desktop:dev` | Runs the app on the client's Vite dev server (client changes reload in the app). Extra arguments go to Electron. |
| `pnpm --filter @game/desktop build` | Builds `desktop/dist/` (needs `client/dist`: `pnpm build` at the root builds both in order). |
| `node tests/e2e/desktop.e2e.mjs` | The app's end-to-end test ([tests/README.md](../tests/README.md)). |
| `pnpm desktop:package` | Builds the client, the app and **this OS's packages** into `desktop/release/` (git-ignored). |
| `pnpm --filter @game/desktop package:win` / `package:mac` / `package:linux` | One OS's packages by hand (a Mac only for `mac`; Windows from Linux needs Wine). |
| `pnpm desktop:smoke [path] [--shots]` | Starts the packaged app and checks it like a player (`tests/e2e/desktop-smoke.mjs`). |

Electron downloads its runtime (about 110 MB) the first time it runs. In a Linux container running as root add `--no-sandbox` (`pnpm --filter @game/desktop start -- --no-sandbox`); on a machine without a GPU, `--use-angle=swiftshader --enable-unsafe-swiftshader` gives software WebGL2.

## How it works

- **`src/main.ts`** – the main process: one window, the game served from inside the app as `app://game/…` (`src/protocol.ts`; no web server, works offline, the web release's Content-Security-Policy on every response), the security rules, the window memory and the bridge's messages.
- **`src/preload.ts`** – puts the minimal bridge on `window.desktopBridge` (load and save, fullscreen, vsync, the display's refresh rate, quit). The page never gets Node. The client's side is `client/src/platform/desktop.ts`, chosen at runtime when the bridge is there.
- **`src/storage.ts`** – saves as files: one JSON file per storage key (the web storage's keys and formats), written safely (temporary file, backup, atomic rename), with the backup used if a file is damaged.
- **`src/window-state.ts`** – the window's size, position, maximised and fullscreen state and the vsync choice, remembered between launches.
- **`scripts/build.mjs`** – bundles the main process and the preload with Vite (no other dependency) into `dist/`, with the client's production build copied to `dist/renderer/` (without the `.gz`/`.br` copies).

**Where saves live:** the app's user-data folder, named after the game: `%APPDATA%\CFT Academy\saves\` on Windows, `~/Library/Application Support/CFT Academy/saves/` on macOS, `~/.config/CFT Academy/saves/` on Linux (the window state in `window\` beside it). Copy the `saves` folder to back up settings and championships.

**Keys:** F11 and Alt+Enter toggle fullscreen (also ⌃⌘F on macOS); the start screen has **Quit**.

**Display settings (prompt 20 part B):** Settings → Display, in the app only: Window (fullscreen or windowed), Render scale (50–200%), Frame rate (30, 60, 120, 144, Display, No cap) and Vsync. Vsync is a Chromium switch set at launch (`--disable-gpu-vsync` and `--disable-frame-rate-limit` when off), so a change applies at the next start; the choice is kept with the window state. The rest are game settings, saved with the others ([controls.md](../docs/game-design/controls.md#pc-app-prompt-20)).

## Packages (prompt 20 part C)

[electron-builder](https://www.electron.build/) (pinned, a devDependency only) packs `dist/` into the app with the config in **`electron-builder.config.cjs`**: Windows NSIS installer and portable .exe (x64, arm64), macOS dmg (x64, arm64, built on a Mac), Linux AppImage (x64). The product name, file names and version come from `GAME_NAME` and `GAME_VERSION` in `shared/src/game-info.ts`. The Electron fuses are set at packaging (no running as Node, no `NODE_OPTIONS`, the app only from its `app.asar`; ADR 0012 has the list). Nothing is signed or published, and there is no auto-update. The CI workflow `.github/workflows/pc-build.yml` builds all three OSes on a version tag or by hand; getting, installing and playtesting the builds: [release-checklist.md](../docs/technical/release-checklist.md#7-pc-build).

**Switches** (development and tests; ignored by a packaged app except the last): `--client-dir=<folder>` serves another client build (the e2e build), `--dev-server=http://localhost:<port>/` loads a dev server on this computer, `--game-user-data=<folder>` keeps saves and the window state elsewhere.

**Belongs here:** the Electron main process and preload, the packaging config (`electron-builder.config.cjs`), packaging scripts (no signing keys!).
**Does not belong here:** game logic or UI (→ [`client/`](../client/README.md); the desktop platform lives in `client/src/platform/`); built packages (git-ignored); certificates or secrets.

**Naming:** see [conventions.md](../docs/technical/conventions.md). Store preparation (Steam, itch.io, drafts): [platforms.md](../docs/technical/platforms.md#pc-store-preparation-prompt-20-part-d).
