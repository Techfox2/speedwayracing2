# CFT Academy

![The CFT Academy wordmark](assets/source/ui/game-wordmark.svg)

> **The game's name is CFT Academy** (the owner's decision, 2026-12-14). In code the name is written in **one place only**, the constant `GAME_NAME` in [`shared/src/game-info.ts`](shared/src/game-info.ts); the page title, the start screen, the about screen and the logo all read it from there. Package names (`@game/…`), storage keys and file names stay neutral. A formal trademark check before the paid PC and iPhone versions is still to do ([open question #69](roadmap/open-questions.md)).

An original arcade **oval / speedway racing game** for the **web browser** and **PC** (Windows first, then macOS and Linux). Short, readable races on ovals and short tracks, with ongoing content updates, a **player leveling system** (rewards time played) and a separate **ranked system** (measures skill).

You are a driver from the **CFT Academy**, racing in the made-up **SRL** (Simulated Racing League) and its three series: SRL Stock, SRL Open and SRL GT.

The game is inspired by the feel of simple browser speedway racers but is an original game: no names, logos, car designs, track layouts, art, audio or UI from any existing game.

## Status

**Version 0.1.0, the first web release (milestone M2).** Three series (SRL Stock, SRL Open and SRL GT with four makes), seven original tracks (ovals, road courses and a street circuit), AI fields of up to 12 cars, quick races and five-round championships, tyre wear and pit stops, synthesised sound, in desktop browsers with keyboard or gamepad. Free, with no ads, purchases, accounts or analytics: the game keeps your settings and seasons in your browser and sends nothing anywhere. Server, leveling, ranked, the PC version and an iPhone version come later ([roadmap](roadmap/roadmap.md)); what changed for players is in the [changelog](roadmap/changelog.md). Decisions so far: [ADRs](docs/decisions/README.md).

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

   Or as the PC app (Electron; it downloads its runtime the first time; [`desktop/README.md`](desktop/README.md)):

```bash
pnpm desktop:start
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

`pnpm format` fixes formatting. The end-to-end tests (`pnpm e2e`, Playwright with Chromium) and the asset checks are in [`tests/README.md`](tests/README.md). Package details: [`shared/README.md`](shared/README.md), [`client/README.md`](client/README.md), [`desktop/README.md`](desktop/README.md).

## Deploying the web version

The web version is a static site on your own server, reached over SSH (open question #9). `pnpm deploy:web` builds the game, uploads it with `rsync` into a new release folder and switches the live site to it in one step, keeping the last few releases for a rollback. Follow the [release checklist](docs/technical/release-checklist.md) for a release; how it works and what was tested is in [platforms.md](docs/technical/platforms.md#web-hosting-prompt-18-part-d).

It needs `ssh` and `rsync` on your computer, and on the server an SSH login (with a key) that can write to the deploy folder, `rsync`, and a web server serving `<DEPLOY_PATH>/current` (examples: [`deploy/nginx.conf.example`](deploy/nginx.conf.example), [`deploy/apache.htaccess.example`](deploy/apache.htaccess.example)).

Settings come from environment variables, or from a file `deploy.env` at the repo root (copy [`deploy.env.example`](deploy.env.example); `deploy.env` is git-ignored). **Never commit your server's address, user name or keys.**

| Variable | Required | What it is |
|---|---|---|
| `DEPLOY_HOST` | yes | Server name or IP address |
| `DEPLOY_USER` | yes | SSH user that owns `DEPLOY_PATH` |
| `DEPLOY_PATH` | yes | Absolute folder on the server, e.g. `/var/www/game`; the web server serves `DEPLOY_PATH/current` |
| `DEPLOY_PORT` | no (22) | SSH port |
| `DEPLOY_KEEP` | no (5) | Releases to keep for rollback (at least 2) |
| `DEPLOY_SSH_KEY` | no | Private key file for `ssh -i`; otherwise your SSH config and agent are used |

```bash
pnpm deploy:web --dry-run
```

```bash
pnpm deploy:web
```

```bash
pnpm deploy:web --rollback
```

`--dry-run` prints every command and connects to nothing; `--rollback` points the site back at the release before the live one. A deploy refuses uncommitted changes (`--allow-dirty` overrides). After a deploy, `node tests/e2e/deploy-smoke.mjs https://your-domain/` checks the live site in a browser.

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
| [`desktop/`](desktop/README.md) | The PC app: the client in an Electron window (ADR 0012) |
| [`tools/`](tools/README.md) | Dev tools: track editor and checks, model and logo builders, the web deploy script |
| [`tests/`](tests/README.md) | Cross-package and end-to-end tests (Playwright) |
| `deploy/` | Example web server configs for the web version (nginx, Apache) |
| [`assets/`](assets/README.md) | Source and exported art/audio, plus [`CREDITS.md`](assets/CREDITS.md) |

AI coding sessions should read [`CLAUDE.md`](CLAUDE.md) first.

## Where to start

1. Read [docs/vision.md](docs/vision.md) — what the game is and its design pillars.
2. Read [roadmap/roadmap.md](roadmap/roadmap.md) — what is being built, in what order.
3. Check the remaining items in [roadmap/open-questions.md](roadmap/open-questions.md).
4. Drop new ideas into [ideas/inbox.md](ideas/inbox.md).
5. To continue building, run the next prompt in [prompts/](prompts/README.md).
