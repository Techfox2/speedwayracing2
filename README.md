# CFT Academy

![The CFT Academy wordmark](assets/source/ui/game-wordmark.svg)

> **The game's name is CFT Academy** (the owner's decision, 2026-12-14). In code the name is written in **one place only**, the constant `GAME_NAME` in [`shared/src/game-info.ts`](shared/src/game-info.ts); the page title, the start screen, the about screen and the logo all read it from there. Package names (`@game/…`), storage keys and file names stay neutral. A formal trademark check before the paid PC and iPhone versions is still to do ([open question #69](roadmap/open-questions.md)).

An original arcade **oval / speedway racing game** for the **web browser** and **PC** (Windows first, then macOS and Linux). Short, readable races on ovals and short tracks, with ongoing content updates, a **player leveling system** (rewards time played) and a separate **ranked system** (measures skill).

You are a driver from the **CFT Academy**, racing in the made-up **SRL** (Simulated Racing League) and its three series: SRL Stock, SRL Open and SRL GT.

The game is inspired by the feel of simple browser speedway racers but is an original game: no names, logos, car designs, track layouts, art, audio or UI from any existing game.

## Status

**Milestone M1 – playable prototype (in progress).** A pnpm workspace with `@game/shared` (pure car physics and track geometry) and `@game/client` (Three.js web client) lets you drive one placeholder car around one placeholder oval. Server, desktop wrapper and tools are not started. Decisions so far: [ADRs 0001–0005](docs/decisions/README.md).

## Getting started

You need **Node 26** (Active LTS; the exact version is in `.nvmrc`) and **pnpm**, which Corepack (bundled with Node) installs at the version pinned in `package.json`.

1. Install Node 26, for example with nvm:

```bash
nvm install && nvm use
```

2. Enable Corepack so the pinned pnpm version is used:

```bash
corepack enable
```

3. Install dependencies:

```bash
pnpm install
```

4. Start the game in a browser (drive with W/A/S/D, the arrow keys or a gamepad; Esc/P/Start to pause; M mutes; How to play on the start screen lists every control):

```bash
pnpm dev
```

5. Run the checks (all four must pass before committing):

```bash
pnpm lint
```

```bash
pnpm typecheck
```

```bash
pnpm test
```

```bash
pnpm build
```

`pnpm format` fixes formatting. Package details: [`shared/README.md`](shared/README.md), [`client/README.md`](client/README.md).

## How the repository is organised

| Folder | What it holds |
|---|---|
| [`docs/`](docs/README.md) | Vision, game design, systems (ranked, leveling…), technical plans, ADRs, art and audio guides |
| [`ideas/`](ideas/README.md) | Idea pipeline: inbox → backlog → planned → shipped / rejected |
| [`roadmap/`](roadmap/README.md) | Milestones, open questions, player-facing changelog |
| [`prompts/`](prompts/README.md) | Saved, numbered prompts for future AI coding sessions |
| [`client/`](client/README.md) | Game client for web and PC (`@game/client`: Vite + Three.js) |
| [`server/`](server/README.md) | Backend: accounts, ranked, leaderboards, progression (empty for now) |
| [`shared/`](shared/README.md) | Types and game rules shared by client and server (`@game/shared`: physics, tracks) |
| [`desktop/`](desktop/README.md) | PC packaging wrapper, Tauri or Electron (empty for now) |
| [`tools/`](tools/README.md) | Dev tools: track editor, balancing sheets, scripts (empty for now) |
| [`tests/`](tests/README.md) | Cross-package and end-to-end tests (empty for now) |
| [`assets/`](assets/README.md) | Source and exported art/audio, plus [`CREDITS.md`](assets/CREDITS.md) |

AI coding sessions should read [`CLAUDE.md`](CLAUDE.md) first.

## Where to start

1. Read [docs/vision.md](docs/vision.md) — what the game is and its design pillars.
2. Read [roadmap/roadmap.md](roadmap/roadmap.md) — what is being built, in what order.
3. Check the remaining items in [roadmap/open-questions.md](roadmap/open-questions.md).
4. Drop new ideas into [ideas/inbox.md](ideas/inbox.md).
5. To continue building, run the next prompt in [prompts/](prompts/README.md).
