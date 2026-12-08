# Conventions

> **Status: Draft.** Applies once code starts. Change by ADR if a convention is contested.

## Naming

| Thing | Convention | Example |
|---|---|---|
| Folders and doc files | lowercase-hyphen | `game-modes.md`, `track-editor/` |
| TypeScript files | kebab-case | `xp-curve.ts` |
| Types / classes | PascalCase | `RaceResult` |
| Functions / variables | camelCase | `xpForLevel` |
| Constants | UPPER_SNAKE_CASE | `MAX_GRID_SIZE` |
| Asset files | lowercase_snake, type prefix optional | `car_stock_01.glb`, `sfx_engine_idle.ogg` |
| Idea files | `YYYY-MM-DD-short-slug.md` | `2026-12-08-pit-stops.md` |
| ADRs | `NNNN-short-slug.md` | `0002-renderer.md` |

The game's name is never hard-coded; read it from the name constant in `shared/` (see [CLAUDE.md](../../CLAUDE.md)).

## Package management

- **pnpm workspaces** ([ADR 0004](../decisions/0004-monorepo-pnpm-workspaces.md)); pnpm and Node versions pinned; lockfile committed.
- Internal packages depend on each other with `workspace:` and use a neutral package scope (never the working title).

## Branching

- `main` is always releasable.
- Work on short-lived branches: `feature/<slug>`, `fix/<slug>`, `docs/<slug>`, `chore/<slug>` (AI sessions may use their assigned branch names).
- Merge via pull request; squash merge by default.

## Commit messages

- Imperative mood, short subject (≤ 72 chars): "Add XP curve to shared rules".
- Optional prefix: `feat:`, `fix:`, `docs:`, `chore:`, `refactor:`, `test:`.
- Body explains *why*, links the idea/roadmap item or ADR.

## Code style (once code exists)

- TypeScript strict mode everywhere.
- Formatter and linter chosen in the tooling ADR (e.g. Prettier + ESLint, or Biome); enforced in CI.
- `shared/` code is pure: no I/O, no rendering, no randomness without a passed-in seed — so client and server compute the same answer.
- Unit tests sit next to the code (`*.test.ts`); cross-package tests in `tests/`.
- No magic numbers for game rules — use named constants in `shared/`.

## Docs

- Update the matching doc in the same change as the code that changes a rule.
- Every doc ends with "Open questions".

## Open questions

- Formatter/linter choice.
- Versioning scheme for releases (SemVer for client? date-based?).
