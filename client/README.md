# client/ – `@game/client`

The **game client** for web and PC: rendering, input, audio, UI/HUD, camera, and (later) AI opponents for offline modes and local prediction for online races.

## What exists (M1)

A Vite + Three.js (0.187.0, WebGL 2) web app where you drive one placeholder car around the placeholder oval:

- **Fixed-step game loop:** physics runs `stepCar` from `@game/shared` at exactly 60 steps/s; rendering runs at the display rate and interpolates between the last two physics states. Long frame gaps are clamped (0.25 s) and the game pauses when the tab is hidden.
- **Scene:** low-poly, flat-shaded track built from the shared track data (banking visible in the turns, edge lines, start line, outer wall), infield and outfield, a grandstand and trees, a box-built car. Everything is made in code; no downloaded assets.
- **Chase camera** with light smoothing.
- **Keyboard input** (W/S/A/D or arrows; Esc/P pause) with steering smoothing, behind an `InputSource` interface so gamepad can slot in next.
- **Debug HUD:** speed, lap timer (starts at the start line) and last lap, steps/s, FPS, surface.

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
    ├── input/            # keyboard → CarInput, steering smoothing (+ tests)
    ├── game/             # fixed-step clock, interpolation, driving session, rate meter (+ tests)
    ├── render/           # Three.js scene, track mesh, car mesh, scenery, chase camera, palette
    ├── hud/              # debug HUD and formatting (+ tests)
    └── style.css
```

## Rules

- Physics, constants and rules that affect results live in [`shared/`](../shared/README.md), never here.
- Browser globals only in `src/platform/`, so the PC wrapper ([`desktop/`](../desktop/README.md)) can supply its own platform later.
- No PC packaging here (→ `desktop/`), no source art files (→ [`assets/source/`](../assets/README.md)), no secrets.
- Never hard-code the game's name; use `GAME_NAME` from `@game/shared`.
- Art direction: stylised low-poly ([style-guide.md](../docs/art-and-audio/style-guide.md)); colours live in `src/render/palette.ts`.
