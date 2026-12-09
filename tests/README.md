# tests/

**Cross-package and end-to-end tests**: e.g. client + server racing together, guest → account upgrade, a ranked race from queue to rating change, replay re-simulation matching on client and server, web build smoke tests in a real browser.

Unit tests use Vitest ([ADR 0005](../docs/decisions/0005-build-test-lint-tooling.md)). End-to-end tests use Playwright ([ADR 0006](../docs/decisions/0006-e2e-tests-playwright.md), Proposed).

## End-to-end (`e2e/`)

- `e2e/race-flow.e2e.mjs`: builds the client with `vite build --mode e2e` (production build plus the test hooks in `client/src/e2e/`), serves it, and drives a 3-lap race against 7 Medium AI opponents in Chromium with the scripted driver. It checks that the loading screen goes away, that the Low and High graphics presets both draw (Low with fewer draw calls and triangles), the countdown (3, 2, 1), the HUD position ("P x / 8") and standings list, the lap counter, the results (8 cars classified, every car's laps valid, the player's row and best lap highlighted), "race again" (same settings, new seed), the browser step time with 8 and 12 cars, that there are no console errors, and that a missing model file shows an error message with a reload button. Screenshots (`race-pack.png`, `results.png`, `missing-model.png`) go to `e2e/output/` (git-ignored).
- `e2e/screenshots.mjs`: takes the review screenshots at device scale factor 2: the start screen, the 3D scene (car front and rear 3/4, 12-car grid, chase view in a turn, start/finish with grandstands, wide venue), the race HUD in the turn and the results (skip them with `--no-results`), with the draw calls and triangles of each view in `stats.json`. Run after `pnpm --filter @game/client build:e2e`: `node tests/e2e/screenshots.mjs --quality high` (or `low`); output in `e2e/output/shots/<quality>/` (git-ignored).
- `e2e/frame-time.mjs`: mean and 95th-percentile frame time in the chase view with 12 cars, on Low and High (1280×720, pixel ratio 1), for comparing art passes on one machine. Same build step; `node tests/e2e/frame-time.mjs` (`--root <checkout>` measures another checkout's e2e build).
- Run from the repo root: `pnpm e2e`. It needs the Playwright library and its Chromium installed on the machine; it is not a workspace dependency yet (see the ADR). Plain `.mjs` scripts, not Vitest files, until `@playwright/test` is adopted.

**Belongs here:** tests that span more than one package, test fixtures shared by them (sample replays, sample race results).
**Does not belong here:** unit tests for a single package — those live next to the code (`*.test.ts`).

**Naming:** `<area>.<kind>.test.ts`, e.g. `ranked-flow.e2e.test.ts`. See [conventions.md](../docs/technical/conventions.md).
