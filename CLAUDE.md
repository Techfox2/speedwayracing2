# CLAUDE.md – rules for AI coding sessions

## Project summary

**CFT Academy**: an original arcade oval/speedway racing game for the web browser and PC (Windows first, then macOS and Linux), with an iPhone version planned after the PC one. It has ongoing content updates, a **player leveling system** (time played) and a separate **ranked system** (skill). One TypeScript codebase for web and PC (pnpm workspace: `@game/shared`, `@game/client`; Three.js, Vite, Vitest, Biome), with a backend still to be chosen — see [ADR 0001](docs/decisions/0001-tech-stack.md) and ADRs 0002–0005.

**Name rule:** the game is called **CFT Academy** (final, 2026-12-14; a formal trademark check before the paid releases is open question #69). In documents, write "CFT Academy" or "the game". In code, read the name from the one constant `GAME_NAME` in `shared/src/game-info.ts` — never hard-code it in UI strings, file names, package names, storage keys or URLs (packages stay `@game/…`; `client/src/ui/logo.test.ts` fails if the name turns up anywhere else in code). The player is a driver from the CFT Academy; the SRL stays the league, and CFT Racing stays one of the SRL GT makes.

## Where things live

- `docs/` – vision, game design, systems, technical plans, ADRs, art and audio guides. Index: `docs/README.md`.
- `ideas/` – idea pipeline (inbox → backlog → planned → shipped / rejected).
- `roadmap/` – milestones, open questions, player-facing changelog.
- `prompts/` – numbered prompts for future AI sessions, run in order.
- `client/` – game client (rendering, input, UI, audio) for web and PC.
- `server/` – backend: accounts, matchmaking, ranked, leaderboards, XP, result validation.
- `shared/` – types, constants and pure game rules used by both client and server.
- `desktop/` – the PC app: the client in an Electron window (ADR 0012; `pnpm desktop:start`, `pnpm desktop:dev`).
- `tools/` – dev tools: track editor, balancing sheets, scripts (`tools/deploy/`: `pnpm deploy:web`).
- `deploy/` – example web-server configs for the web release (nginx, Apache); the owner's steps are in `docs/technical/release-checklist.md`.
- `tests/` – cross-package and end-to-end tests (unit tests live next to their code).
- `assets/` – `source/` editable files, `export/` game-ready files, `CREDITS.md`.

## Before working on a feature

1. Read `docs/README.md` and `roadmap/roadmap.md`.
2. Read the relevant `docs/systems/` or `docs/game-design/` file. If the doc and the request disagree, ask — don't silently pick one.
3. Check `roadmap/open-questions.md`. Don't decide an open question in code; raise it.
4. Follow `docs/technical/conventions.md`.
5. Before committing, run `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build` from the repo root; all must pass. If you changed physics on purpose, update the golden hash in `shared/src/sim/simulate.test.ts` as its comment explains.

## Rules

- **Big technical choices get an ADR** in `docs/decisions/` (copy `_template.md`, next number, status Proposed). Examples: engine/renderer, packaging, backend, database, netcode model, rating algorithm, a new major dependency.
- **New ideas go to `ideas/inbox.md`** as one line, not into code. Don't build features that are not on the roadmap.
- **When a feature ships:** add an entry to `roadmap/changelog.md` (player-facing wording), move the idea file to `ideas/shipped/` with the version, and tick it off in `roadmap/roadmap.md`.
- **Originality:** no names, logos, car designs, track layouts, art, audio or UI copied from other games. Every third-party asset (model, texture, font, sound, music) gets a row in `assets/CREDITS.md` with author, source and license before it is committed. If the license is unclear, don't add it.
- **Never trust the client for results.** Game rules that affect ranked rating, XP, currency or leaderboards (XP curves, rank tiers, physics constants, lap validation) live in `shared/` and are re-checked on the server. The client only *submits* inputs/results; the server *decides*.
- **Keep level and rank separate.** Level = time/effort, rank = skill. Never let one feed the other (see `docs/systems/leveling.md`).
- No secrets in the repo. `.env*` files are git-ignored; document required variables in a README instead.
- Keep docs in sync: if code changes a rule, update the doc that describes it in the same change.
