# Architecture Decision Records (ADRs)

An ADR records one significant decision: the context, the options, the choice and its consequences. ADRs are how the project remembers *why* something is the way it is.

## When to write one

Any big or hard-to-reverse technical choice, for example: renderer/engine, PC packaging, backend and database, netcode model, rating algorithm, monorepo tooling, a major new dependency, a change to a convention.

**Not here:** game-design ideas (→ [`ideas/`](../../ideas/README.md)), feature specs (→ `docs/game-design/`, `docs/systems/`).

## Numbering and naming

- File name: `NNNN-short-slug.md`, four digits, next free number: `0002-renderer.md`.
- Numbers are never reused. Start from [`_template.md`](_template.md).

## Statuses

| Status | Meaning |
|---|---|
| **Proposed** | Written for discussion; not yet agreed. Code should not depend on it heavily. |
| **Accepted** | Agreed; code follows it. |
| **Superseded** | Replaced by a later ADR. Add "Superseded by NNNN" at the top; never delete the old ADR. |
| **Rejected** (optional) | Considered and declined; kept for the record. |

Accepted ADRs are not edited for substance; a change of mind is a new ADR that supersedes the old one.

## Index

| ADR | Title | Status |
|---|---|---|
| [0001](0001-tech-stack.md) | Tech stack for client, PC packaging and backend | Proposed (TypeScript accepted; the backend open; the PC wrapper moved to 0012) |
| [0002](0002-renderer-threejs.md) | Client renderer: Three.js | Accepted |
| [0003](0003-custom-physics-in-shared.md) | Custom arcade car physics in `shared/` | Accepted |
| [0004](0004-monorepo-pnpm-workspaces.md) | Monorepo tooling: pnpm workspaces (no Turborepo yet) | Accepted |
| [0005](0005-build-test-lint-tooling.md) | Build, test and lint tooling: Vite, Vitest, Biome | Accepted |
| [0006](0006-e2e-tests-playwright.md) | End-to-end browser tests with Playwright | Proposed |
| [0007](0007-ai-in-shared.md) | AI opponents as pure seeded code in `shared/` | Accepted |
| [0008](0008-script-generated-gltf-models.md) | 3D asset pipeline: script-generated glTF models | Accepted |
| [0009](0009-cel-shaded-rendering-and-outlines.md) | Cel-shaded rendering and outlines | Accepted |
| [0010](0010-two-axle-tyre-model.md) | Two-axle tyre model with oversteer | Accepted |
| [0011](0011-track-specs-builder-track-check.md) | Track specs, builder and `track check` | Accepted |
| [0012](0012-pc-wrapper.md) | PC wrapper for the PC version: Electron | Accepted (2026-12-18; real-hardware checks still to do) |
