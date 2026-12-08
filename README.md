# Project Speedway

> **Working title.** "Project Speedway" is a placeholder. This file is the **one place** where the name is defined. Every other document says "the game". When a final name is picked (see [roadmap/open-questions.md](roadmap/open-questions.md)), change it here — and later in the single name constant in `shared/` once code exists.

An original arcade **oval / speedway racing game** for the **web browser** and **PC** (Windows first, then macOS and Linux). Short, readable races on ovals and short tracks, with ongoing content updates, a **player leveling system** (rewards time played) and a separate **ranked system** (measures skill).

The game is inspired by the feel of simple browser speedway racers but is an original game: no names, logos, car designs, track layouts, art, audio or UI from any existing game.

## Status

**Milestone M0 – setup.** The repository holds planning documents and an empty folder structure. No game, engine or server code has been written yet. The tech stack is a proposal ([ADR 0001](docs/decisions/0001-tech-stack.md)), not a decision.

## How the repository is organised

| Folder | What it holds |
|---|---|
| [`docs/`](docs/README.md) | Vision, game design, systems (ranked, leveling…), technical plans, ADRs, art and audio guides |
| [`ideas/`](ideas/README.md) | Idea pipeline: inbox → backlog → planned → shipped / rejected |
| [`roadmap/`](roadmap/README.md) | Milestones, open questions, player-facing changelog |
| [`prompts/`](prompts/README.md) | Saved, numbered prompts for future AI coding sessions |
| [`client/`](client/README.md) | Game client for web and PC (empty for now) |
| [`server/`](server/README.md) | Backend: accounts, ranked, leaderboards, progression (empty for now) |
| [`shared/`](shared/README.md) | Types and game rules shared by client and server (empty for now) |
| [`desktop/`](desktop/README.md) | PC packaging wrapper, Tauri or Electron (empty for now) |
| [`tools/`](tools/README.md) | Dev tools: track editor, balancing sheets, scripts (empty for now) |
| [`tests/`](tests/README.md) | Cross-package and end-to-end tests (empty for now) |
| [`assets/`](assets/README.md) | Source and exported art/audio, plus [`CREDITS.md`](assets/CREDITS.md) |

AI coding sessions should read [`CLAUDE.md`](CLAUDE.md) first.

## Where to start

1. Read [docs/vision.md](docs/vision.md) — what the game is and its design pillars.
2. Read [roadmap/roadmap.md](roadmap/roadmap.md) — what is being built, in what order.
3. Answer the items in [roadmap/open-questions.md](roadmap/open-questions.md), starting with the tech stack ([ADR 0001](docs/decisions/0001-tech-stack.md)).
4. Drop new ideas into [ideas/inbox.md](ideas/inbox.md).
5. When ready to code, run the next prompt in [prompts/](prompts/README.md).
