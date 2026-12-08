# tests/

**Cross-package and end-to-end tests**: e.g. client + server racing together, guest → account upgrade, a ranked race from queue to rating change, replay re-simulation matching on client and server, web build smoke tests in a real browser.

**Empty for now.** Unit tests use Vitest ([ADR 0005](../docs/decisions/0005-build-test-lint-tooling.md)); the end-to-end runner (Vitest browser mode or Playwright) is decided with the first suite here.

**Belongs here:** tests that span more than one package, test fixtures shared by them (sample replays, sample race results).
**Does not belong here:** unit tests for a single package — those live next to the code (`*.test.ts`).

**Naming:** `<area>.<kind>.test.ts`, e.g. `ranked-flow.e2e.test.ts`. See [conventions.md](../docs/technical/conventions.md).
