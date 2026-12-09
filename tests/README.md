# tests/

**Cross-package and end-to-end tests**: e.g. client + server racing together, guest → account upgrade, a ranked race from queue to rating change, replay re-simulation matching on client and server, web build smoke tests in a real browser.

Unit tests use Vitest ([ADR 0005](../docs/decisions/0005-build-test-lint-tooling.md)). End-to-end tests use Playwright ([ADR 0006](../docs/decisions/0006-e2e-tests-playwright.md), Proposed).

## End-to-end (`e2e/`)

- `e2e/race-flow.e2e.mjs`: builds the client with `vite build --mode e2e` (production build plus the test hooks in `client/src/e2e/`), serves it, and drives a 3-lap race against 7 Medium AI opponents in Chromium with the scripted driver. It checks that the loading screen goes away, that the Low and High graphics presets both draw (Low with fewer draw calls and triangles), the countdown (3, 2, 1), the HUD position ("P x / 8") and standings list, the lap counter, the results (8 cars classified, every car's laps valid, the player's row and best lap highlighted), "race again" (same settings, new seed), the browser step time with 8 and 12 cars, the track select (← on the track row picks the next oval, and the choice survives a reload), a short race on each SRL Stock oval (its own lap choices, 8 cars, the autopilot to the flag, every car classified with valid laps, `results-<track>.png`), that there are no console errors, and that a missing model file shows an error message with a reload button. Screenshots (`race-pack.png`, `results.png`, `missing-model.png`) go to `e2e/output/` (git-ignored).
- `e2e/screenshots.mjs`: takes the review screenshots at device scale factor 2: the start screen, the 3D scene (car front and rear 3/4, 12-car grid, chase view in a turn, start/finish with grandstands, wide venue), the race HUD in the turn and the results (skip them with `--no-results`), with the draw calls and triangles of each view in `stats.json`. Run after `pnpm --filter @game/client build:e2e`: `node tests/e2e/screenshots.mjs --track dustvale-bowl --quality high` (or `low`; the track defaults to the Proving Oval). The cameras are placed from the track's size, so every track gets the same set of views. Output in `e2e/output/shots/<track>/<quality>/` (git-ignored).
- `e2e/frame-time.mjs`: mean and 95th-percentile frame time in the chase view with 12 cars, on Low and High (1280×720, pixel ratio 1), for comparing art passes on one machine, on every track by default (`--track <id>` for one). Same build step; `node tests/e2e/frame-time.mjs` (`--root <checkout>` measures another checkout's e2e build). Run it on a quiet machine: other work on the CPU changes software-rendering times a lot.
- Run from the repo root: `pnpm e2e`. It needs the Playwright library and its Chromium installed on the machine; it is not a workspace dependency yet (see the ADR). Plain `.mjs` scripts, not Vitest files, until `@playwright/test` is adopted.

**Belongs here:** tests that span more than one package, test fixtures shared by them (sample replays, sample race results).
**Does not belong here:** unit tests for a single package — those live next to the code (`*.test.ts`).

**Naming:** `<area>.<kind>.test.ts`, e.g. `ranked-flow.e2e.test.ts`. See [conventions.md](../docs/technical/conventions.md).
