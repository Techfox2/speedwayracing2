# 0004 – Monorepo tooling: pnpm workspaces (no Turborepo yet)

- **Status:** Accepted
- **Date:** 2026-12-08
- **Deciders:** Project owner
- **Related:** [ADR 0001](0001-tech-stack.md), [conventions.md](../technical/conventions.md), [architecture.md](../technical/architecture.md)

## Context

The repository holds several packages (`client`, `server`, `shared`, `desktop`, tools under `tools/`) that depend on each other. Above all, `client` and `server` both import `shared`. We need a package manager with workspace support.

## Options considered

### Option A – npm workspaces
- Pros: comes with Node; nothing extra to install.
- Cons: weaker isolation between packages (a package can use dependencies it never declared); slower installs.

### Option B – pnpm workspaces
- Pros: strict dependency isolation (catches undeclared dependencies); fast installs and disk-efficient; good workspace commands (filter, recursive run); widely used for TypeScript monorepos.
- Cons: one extra tool to install (via Corepack).

### Option C – pnpm workspaces + Turborepo
- Pros: cached, parallel builds and tests.
- Cons: more setup and config than a project with no code needs yet.

## Decision

Use **pnpm workspaces** without Turborepo for now. Add Turborepo (or similar) later if builds or CI get slow; that would be a new ADR.

## Consequences

- When code starts, add a root `package.json`, a `pnpm-workspace.yaml` and a pinned pnpm version (the `packageManager` field, via Corepack), plus a pinned Node version.
- Workspace packages refer to each other with the `workspace:` protocol (e.g. client depends on shared).
- Commit the lockfile (`pnpm-lock.yaml`).
- Package names use a neutral scope, never the game's name (see the name rule in [CLAUDE.md](../../CLAUDE.md); the name, CFT Academy, became final in prompt 18 and package names stayed `@game/`).

## Implementation status (prompt 01)

Done: root `package.json` with `packageManager: pnpm@12.26.0`, `pnpm-workspace.yaml` (`client`, `shared`), `.nvmrc` and `engines` pinned to Node 26.14.0 (Active LTS on 2026-12-08), committed `pnpm-lock.yaml`.

## Open questions

- ~~Package name scope~~ → `@game/` (decided in prompt 01).
- ~~Node LTS version to pin~~ → Node 26 (Active LTS), `26.14.0`.
