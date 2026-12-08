# 0006 – End-to-end browser tests with Playwright

- **Status:** Proposed
- **Date:** 2026-12-08
- **Deciders:** Project owner
- **Related:** [ADR 0005](0005-build-test-lint-tooling.md), [tests/README.md](../../tests/README.md), [prompt 02](../../prompts/02-handling-race-gamepad.md)

## Context

Prompt 02 needs a real-browser check of the production build: start screen, countdown, a 3-lap race driven by a script, the results screen, and no console errors. [tests/README.md](../../tests/README.md) left the runner open (Vitest browser mode or Playwright) until the first suite.

## Options considered

### Option A – Playwright
- Pros: drives a real Chromium (and later Firefox/WebKit), takes screenshots, reads console errors, works with any static server; well known; already installed in the cloud development container.
- Cons: browsers are a large download (~150 MB+) for local machines and CI; one more tool next to Vitest.

### Option B – Vitest browser mode
- Pros: same runner as the unit tests.
- Cons: built for component tests rather than driving a full built app through screens; still needs Playwright or WebDriver underneath as the browser provider.

## Decision

Proposed: use Playwright for end-to-end tests in `tests/e2e/`. For now the single suite is a plain Node script, `tests/e2e/race-flow.e2e.mjs` (`pnpm e2e`). It uses the Playwright library already on the machine; it is **not** a workspace dependency yet. When accepted, add `@playwright/test` (pinned) as a root dev dependency, move the script to its test runner, and run it in CI.

## Consequences

- The client gets a test-only hook (`client/src/e2e/`: scripted driver, time scale, state view). It is compiled only by `vite build --mode e2e`; the normal production build does not contain it.
- On a machine without Playwright, `pnpm e2e` exits with a message instead of running.
- Next: pin the dependency and set up browsers in CI (after the hosting/CI decision).

## Open questions

- Which browsers to run in CI (Chromium only, or all three)?
- Run e2e on every push or only before releases?
