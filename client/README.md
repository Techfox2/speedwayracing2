# client/ – `@game/client`

The **game client** for web and PC: rendering, input, audio, UI/HUD, camera, and (later) AI opponents for offline modes and local prediction for online races.

## What exists (M1)

A Vite + Three.js (0.187.0, WebGL 2) web app with a solo race on the placeholder oval:

- **Screens (plain HTML/CSS):** start screen (choose 3, 5 or 10 laps), 3-2-1 countdown, race HUD (lap X/N, current/last/best lap, speed, wrong-way warning), pause overlay, results screen (total, every lap with the best highlighted, race again / back to start).
- **Fixed-step game loop:** the race advances with `stepRace` from `@game/shared` at exactly 60 steps/s; rendering runs at the display rate and interpolates between the last two physics states. Long frame gaps are clamped (0.25 s) and the game pauses when the tab is hidden.
- **Scene:** low-poly, flat-shaded track built from the shared track data (banking visible in the turns, edge lines, start line, outer wall), infield and outfield, a grandstand and trees, a box-built car. Everything is made in code; no downloaded assets.
- **Chase camera** with light smoothing.
- **Input:** keyboard (speed-sensitive steering ramp) and gamepad (standard mapping; stick unsmoothed), combined so the stronger input wins. Pauses if the active pad disconnects. Bindings: [controls.md](../docs/game-design/controls.md).
- **Debug overlay (F3 / pad Back):** speed, slide, steps/s, FPS, surface, next checkpoint gate.
- **E2E hooks** (`src/e2e/`): a scripted driver and time scale for Playwright, compiled only by `pnpm --filter @game/client build:e2e` (`vite build --mode e2e`), never into the production build.

The client never decides results: physics and rules come from `@game/shared`, and later the server re-checks them.

## Commands

Run from the repo root:

```bash
pnpm dev
```

Opens the Vite dev server (default http://localhost:5173). Edits to `shared/` hot-reload too.

```bash
pnpm --filter @game/client test
```

```bash
pnpm --filter @game/client build
```

```bash
pnpm --filter @game/client preview
```

## Layout

```
client/
├── index.html            # entry; the title is set at runtime from GAME_NAME
├── vite.config.ts        # resolves @game/shared to source; Vitest config
└── src/
    ├── main.ts           # wires platform, input, session, renderer and HUD; runs the loop
    ├── platform/         # the ONLY place touching window/document/performance
    ├── input/            # keyboard, gamepad, combined input, steering smoothing (+ tests)
    ├── game/             # fixed-step clock, interpolation, race session, rate meter (+ tests)
    ├── render/           # Three.js scene, track mesh, car mesh, scenery, chase camera, palette
    ├── hud/              # race HUD, debug overlay and formatting (+ tests)
    ├── ui/               # start, results and pause screens
    ├── e2e/              # test-only hooks (e2e build only)
    └── style.css
```

## Rules

- Physics, constants and rules that affect results live in [`shared/`](../shared/README.md), never here.
- Browser globals only in `src/platform/`, so the PC wrapper ([`desktop/`](../desktop/README.md)) can supply its own platform later.
- No PC packaging here (→ `desktop/`), no source art files (→ [`assets/source/`](../assets/README.md)), no secrets.
- Never hard-code the game's name; use `GAME_NAME` from `@game/shared`.
- Art direction: stylised low-poly ([style-guide.md](../docs/art-and-audio/style-guide.md)); colours live in `src/render/palette.ts`.
