# 0005 – Build, test and lint tooling: Vite, Vitest, Biome

- **Status:** Accepted
- **Date:** 2026-12-08
- **Deciders:** Project owner (approved via [prompt 01](../../prompts/01-scaffold-monorepo-physics-client.md))
- **Related:** [ADR 0001](0001-tech-stack.md), [ADR 0004](0004-monorepo-pnpm-workspaces.md), [conventions.md](../technical/conventions.md)

## Context

With TypeScript, Three.js and pnpm workspaces decided, the client needs a dev server and bundler, both packages need a test runner, and the repo needs a formatter and linter enforced the same way for every package (later in CI too). The tools should be fast, need little configuration, and handle TypeScript and ES modules natively.

## Options considered

### Build tool for the client
| | **Vite** | webpack | esbuild (direct) |
|---|---|---|---|
| Dev server | Instant start, hot module reload | Slower start, more config | None built in |
| TypeScript / ESM | Native, no config | Needs loaders | Native |
| Production build | Optimised bundles (Rolldown) | Mature, very configurable | Fast but minimal (no HTML entry, fewer optimisations) |
| Config needed | Small | Large | Small, but we'd build our own dev setup |

### Test runner
| | **Vitest** | Jest |
|---|---|---|
| TypeScript / ESM | Native, shares the Vite config | Needs a transform (ts-jest/babel) and ESM workarounds |
| Speed | Fast, watch mode | Slower on TS/ESM projects |
| API | Jest-compatible (`describe`/`it`/`expect`) | The original |

### Formatter and linter
| | **Biome** | Prettier + ESLint |
|---|---|---|
| Tools to install | One | Two plus plugins (typescript-eslint, config packages) |
| Speed | Very fast (native) | Slower |
| Config | One file (`biome.json`) | Several files, plugin version juggling |
| Rule coverage | Large built-in set, incl. `noRestrictedGlobals` used for the physics `Math` ban | Largest ecosystem of plugins |

## Decision

- **Vite** builds and serves the client.
- **Vitest** runs unit tests in every package (tests sit next to the code as `*.test.ts`).
- **Biome** formats and lints the whole repo from the root (`pnpm lint`, `pnpm format`). Markdown docs are excluded so Biome never rewrites them.

## Consequences

- Workspace packages are resolved to their TypeScript source through a custom `source` export condition (configured in `client/vite.config.ts` and `client/tsconfig.json`), so the client hot-reloads shared code with no build step. `@game/shared` still builds to `dist/` with `tsc` for consumers that need JavaScript (the future server).
- Biome enforces the ADR 0003 rule that simulation code in `shared/src` (except `shared/src/math/`) must not use `Math` directly.
- Pinned versions (see the `package.json` files): Vite 8.4.1, Vitest 5.1.2, Biome 2.6.10, TypeScript 7.0.2.
- If Biome lacks a rule we need later, adding ESLint for that rule alone is possible but needs a new ADR.

## Open questions

- CI provider and when to add it (run `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`).
- End-to-end browser tests: Vitest browser mode or Playwright test runner (decide with the first `tests/` suite).
