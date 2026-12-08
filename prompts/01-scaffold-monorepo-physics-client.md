# Prompt 01: Scaffold the monorepo, the `shared/` physics core and a drivable Three.js client

Copy everything below the line into a new Claude Code session opened on this repository.

---

You are starting the code for an original arcade oval-racing game. The repository already holds the planning docs (prompt 00). This session sets up the **pnpm monorepo**, the **`shared/` package** with the first car physics, and a **minimal Three.js client** in which you can drive one placeholder car around one placeholder oval with the keyboard. That's all. Don't build anything beyond the scope below.

## Read first

1. `CLAUDE.md`: follow every rule in it, especially the working-title rule, the originality rule and "never trust the client".
2. `docs/decisions/0001-tech-stack.md`, `0002-renderer-threejs.md`, `0003-custom-physics-in-shared.md`, `0004-monorepo-pnpm-workspaces.md`.
3. `docs/technical/conventions.md`, `docs/technical/architecture.md`.
4. `docs/game-design/controls.md`, `docs/game-design/cars.md`, `docs/game-design/tracks.md` (driving feel and oval with banking).
5. `roadmap/roadmap.md` (M0 and M1) and `roadmap/open-questions.md`.

If a doc disagrees with this prompt, follow this prompt and update the doc in the same change.

## Decisions this prompt makes (the owner has approved them by running this prompt)

- **TypeScript is confirmed.** In ADR 0001, mark the language as decided. If TypeScript was the last open part needed, set ADR 0001 to Accepted; otherwise keep it Proposed and list what is still open (PC wrapper, backend). Tick "TypeScript confirmed" in the M0 checklist.
- **Package scope:** `@game/` (neutral, never the working title). Packages: `@game/shared`, `@game/client`.
- **Node:** pin the current Active LTS version in `.nvmrc` and the root `package.json` `engines` field. **pnpm:** pin it with the `packageManager` field (Corepack).
- **Client build tool:** Vite. **Test runner:** Vitest. **Formatter and linter:** Biome. Record these three in a new **ADR 0005 – Build, test and lint tooling**, status Accepted, with the options considered (for example Vite vs webpack/esbuild, Vitest vs Jest, Biome vs Prettier + ESLint). Update the formatter/linter open question in `conventions.md`.
- **Floating-point strategy for M1:** plain JavaScript maths plus a test harness, as ADR 0003 allows. Put **every** call to `Math.sin`, `Math.cos`, `Math.atan2`, `Math.exp`, `Math.pow`, `Math.sqrt` and similar used by the physics behind one small module in `shared/` (for example `shared/src/math/`). The physics step must not call `Math.*` directly. That way, picking strategy 1, 2 or 3 later means changing one file. Add a lint rule or a test that fails if physics files call these functions directly, if that's simple to do; otherwise note it in the module's header comment.
- **Server, desktop and tools stay empty.** Don't scaffold them. They come in later prompts.

## What to build

### 1. Workspace (repo root)

- Root `package.json` (private, no runtime dependencies), `pnpm-workspace.yaml` listing `client` and `shared` only, `.nvmrc`, Biome config, a shared base `tsconfig` with **strict** mode.
- Root scripts: `dev` (runs the client), `build`, `test`, `lint`, `format`, `typecheck`. Each runs across the workspace with `pnpm -r` or `--filter`.
- Commit `pnpm-lock.yaml`.
- Update `.gitignore` if anything new needs ignoring (for example Vite cache, coverage).

### 2. `@game/shared`

Pure TypeScript: no DOM, no Three.js, no Node APIs, no I/O, no clock reads, no global randomness. It must build and test in Node, and import cleanly in the browser.

- **Game name constant**: the only place in code where "Project Speedway" appears.
- **Fixed timestep constant**: 60 steps per second.
- **Types**: `CarInput` (steer −1..1, throttle 0..1, brake 0..1), `CarState` (position, heading, speed, velocity and whatever else the model needs), `CarParams` (car class stats), `TrackDef` (oval geometry and banking).
- **Constants**: one placeholder car class (`stock`) with tunable stats as named constants (top speed, acceleration, braking, grip, steering rate, drag). No magic numbers in the step function.
- **Track**: a function that describes one **original** oval: two straights, two banked turns, with a centreline and width, plus helpers for "distance along the track" and "is this point on the track". Keep it simple and data-driven so more tracks can be added later.
- **Physics step**: `stepCar(state, input, params, track) → newState`, a pure function. Arcade handling, not a simulation: throttle and brake change speed, steering turns the car, grip limits how fast it can turn at speed, banking in the turns helps grip, leaving the track surface slows the car, and the car can't drive through the outer wall (a simple push back and speed loss is enough). No car-to-car contact, drafting or AI yet.
- **Simulation runner**: `simulate(initialState, inputs[], params, track) → states[]` for replays and tests.
- **State hash**: a function that turns a `CarState` into a stable string or number, so tests can compare runs exactly.
- **Unit tests** (Vitest, next to the code):
  - same inputs from the same start give identical hashes on every run (determinism);
  - a recorded input sequence produces a stored "golden" final hash (catches accidental physics changes; the test must say how to update the golden value on purpose);
  - basic handling: full throttle accelerates and stays under top speed; brake slows down; leaving the track slows the car; the wall stops the car going through.

### 3. `@game/client`

A Vite + Three.js web app that depends on `@game/shared` through `workspace:`. Pin an exact Three.js version (ADR 0002). WebGL2 renderer.

- **Game loop**: fixed-timestep accumulator. Physics steps at 60 Hz using `stepCar` from `shared`; rendering runs at the display's frame rate and **interpolates** between the last two physics states. Clamp large frame gaps (for example after a tab switch) so the game doesn't run hundreds of steps at once.
- **Scene**: the oval from `shared` built as a simple low-poly mesh (flat-shaded track surface, banking visible in the turns, inner grass, outer wall), a placeholder car (a simple low-poly block shape made in code, no downloaded models), basic lighting and sky colour. Follow the stylised low-poly direction in `docs/art-and-audio/style-guide.md`. Original shapes and colours only.
- **Camera**: chase camera behind the car with light smoothing.
- **Input**: keyboard per the default bindings in `controls.md` (W/S/A/D and arrow keys, Esc/P to pause). Steering smoothing for digital keys. Keep input reading behind a small input module that outputs a `CarInput`, so gamepad support can slot in next.
- **Debug HUD**: plain HTML overlay showing speed, steps per second, frames per second and a lap timer that starts when you cross the start line. Read the game's name from the `shared` constant for the page title.
- **Platform layer**: a small module where browser-specific code (window size, visibility change, storage later) lives, so the PC wrapper can reuse the client later (see `client/README.md`).
- Window resize and pause on tab hide.

### 4. Tests and checks

- `pnpm install`, `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build` must all pass from a clean clone.
- Run the client in a headless browser (Playwright is available) and confirm: the page loads with no console errors, a canvas renders, and holding W for two seconds changes the speed shown on the HUD. Take one screenshot and describe it in your final report.

### 5. Docs to update in the same change

- `shared/README.md` and `client/README.md`: what now exists, how to run it, folder layout.
- Root `README.md`: a "Getting started" section with the exact commands (Node/pnpm setup through Corepack, install, dev, test).
- `docs/technical/architecture.md`: reflect the real package layout and the game loop (fixed step + interpolation).
- `docs/decisions/0001` (TypeScript), new `0005`, and the ADR index in `docs/decisions/README.md`.
- `docs/decisions/0003`: note that M1 uses plain maths behind the single maths module, and that the final strategy is still open.
- `roadmap/roadmap.md`: tick the M0 items now done, and tick "Client project scaffold (web), `shared/` package scaffold" in M1. Leave the other M1 items unticked.
- `roadmap/open-questions.md`: move answered questions (package scope, Node version, formatter/linter) to Answered.
- `prompts/README.md`: mark 01 as Done and add a placeholder row for 02.
- Don't add a changelog entry: nothing player-facing has shipped.

## Don't

- Don't add AI opponents, laps/positions/results screens, gamepad, audio, menus, multiplayer, server code, accounts, XP or ranked. Those are later prompts.
- Don't download models, textures, fonts or sounds. Everything visual is made in code. If you add any third-party file anyway, it needs a row in `assets/CREDITS.md` first.
- Don't add dependencies beyond pnpm, TypeScript, Vite, Vitest, Biome, Three.js and their type packages without writing down why in your final report. A major new dependency needs an ADR.
- Don't hard-code the working title anywhere except the `shared` name constant (and the root README, where it already lives).
- Don't decide open questions from `roadmap/open-questions.md` in code beyond the ones this prompt decides. If you hit one, leave a `TODO(open-question #N)` comment and list it in your report.

## When you are done

1. Print the final folder tree, excluding `node_modules` and build output.
2. List every file you created or changed with a one-line summary.
3. Report the results of lint, typecheck, test and build, and the headless browser check with the screenshot description.
4. List what feels wrong or untuned about the driving, and the physics constants most worth tuning first.
5. Suggest the scope of prompt 02 (likely: laps, positions and results; gamepad; first AI opponents with drafting).
6. Commit with a clear message and push to the current branch.
