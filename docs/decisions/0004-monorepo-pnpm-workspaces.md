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
- Package names use a neutral scope, never the working title (see the working-title rule in [CLAUDE.md](../../CLAUDE.md)).

## Open questions

- Package name scope (e.g. a neutral `@game/` placeholder)?
- Node LTS version to pin.
