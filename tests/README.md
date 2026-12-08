# tests/

**Cross-package and end-to-end tests**: e.g. client + server racing together, guest → account upgrade, a ranked race from queue to rating change, replay re-simulation matching on client and server, web build smoke tests in a real browser.

Unit tests use Vitest ([ADR 0005](../docs/decisions/0005-build-test-lint-tooling.md)). End-to-end tests use Playwright ([ADR 0006](../docs/decisions/0006-e2e-tests-playwright.md), Proposed).

## End-to-end (`e2e/`)

- `e2e/race-flow.e2e.mjs`: builds the client with `vite build --mode e2e` (production build plus the test hooks in `client/src/e2e/`), serves it, and drives a 3-lap race in Chromium with the scripted driver. It checks the countdown (3, 2, 1), the HUD lap counter, the results (3 valid laps, best lap highlighted), "race again" and that there are no console errors. Screenshots go to `e2e/output/` (git-ignored).
- Run from the repo root: `pnpm e2e`. It needs the Playwright library and its Chromium installed on the machine; it is not a workspace dependency yet (see the ADR). Plain `.mjs` scripts, not Vitest files, until `@playwright/test` is adopted.

**Belongs here:** tests that span more than one package, test fixtures shared by them (sample replays, sample race results).
**Does not belong here:** unit tests for a single package — those live next to the code (`*.test.ts`).

**Naming:** `<area>.<kind>.test.ts`, e.g. `ranked-flow.e2e.test.ts`. See [conventions.md](../docs/technical/conventions.md).
