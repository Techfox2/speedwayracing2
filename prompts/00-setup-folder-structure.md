# Prompt: Set up the project folder structure

Copy everything below the line into a new Claude Code session opened on this repository.

---

You are setting up the folder structure and planning documents for a new game project. **Do not write any game code, engine code, or server code in this session.** Create only folders, Markdown documents, templates, and basic repo config files (`.gitignore`, `.editorconfig`). Later sessions will write the code and will rely on this structure, so make it clear and consistent.

## The project

An arcade **oval/speedway racing game** that runs in the web browser and on PC (Windows first, then macOS and Linux), with ongoing content updates, a **ranked system**, and a **player leveling system**.

The game is inspired by simple browser speedway racers, but it is an **original game**. Do not copy any existing game's name, logo, car designs, track layouts, art, audio, or UI. Use the working title **"Project Speedway"** (placeholder) everywhere and keep the name in one place so it is easy to change later. Add a "Pick a final name" entry to the open questions.

## Planned tech direction (record it as a proposal, not a final decision)

- One codebase for web and PC: TypeScript with a web 3D renderer (Three.js or Babylon.js; not decided yet), packaged for PC with Tauri or Electron (not decided yet).
- A backend for accounts, ranked matchmaking, leaderboards, XP and progression (Node/TypeScript plus PostgreSQL, or a hosted service such as Supabase; not decided yet).
- A shared package for types and game rules used by both client and server (XP curves, rank tiers, physics constants), so the server can check results.

Write this up as an Architecture Decision Record (ADR) with status **Proposed** and list the open choices. Do not install packages or create `package.json` files: the stack is not locked.

## Folder structure to create

Create this tree. Put a short `README.md` in every folder that explains what belongs there, what does not, and the naming rules. Use a `.gitkeep` only where a README doesn't fit (for example asset subfolders).

```
/
├── README.md                  # Project overview, working title, how the repo is organised, where to start
├── CLAUDE.md                  # Rules for future AI coding sessions (see below)
├── .gitignore                 # Node, build output, OS files, editor files, .env*, packaged PC builds
├── .editorconfig
│
├── docs/
│   ├── README.md              # Index of all docs with one-line descriptions
│   ├── vision.md              # Elevator pitch, target players, platforms, what makes it fun, design pillars
│   ├── game-design/
│   │   ├── core-loop.md       # Race → rewards → upgrade/level → race again
│   │   ├── controls.md        # Keyboard, gamepad, touch (web/mobile), rebinding
│   │   ├── cars.md            # Car classes, stats, upgrades, unlocks
│   │   ├── tracks.md          # Track types (oval, tri-oval, short track, night, weather), environment themes
│   │   ├── game-modes.md      # Quick race, career/season, time trial, ranked, private lobby
│   │   ├── ai-opponents.md    # AI difficulty, drafting, overtaking behaviour
│   │   └── economy.md         # Currencies, earn rates, what can and cannot be bought
│   ├── systems/
│   │   ├── ranked.md          # Rating model (Elo/Glicko-2/TrueSkill), tiers and divisions, placement matches, seasons and resets, decay, matchmaking ranges, anti-smurf and anti-cheat, rewards
│   │   ├── leveling.md        # XP sources, XP curve, level cap, prestige, unlocks per level, XP boosts, separation from ranked rating
│   │   ├── progression.md     # How leveling, cars, cosmetics and ranked rewards fit together
│   │   ├── multiplayer.md     # Online racing: lobbies, netcode approach, server authority, region handling
│   │   ├── accounts-and-saves.md  # Guest vs account, cloud saves, cross-play between web and PC
│   │   └── anti-cheat.md      # Server-side validation of race results, replay checks, reporting
│   ├── technical/
│   │   ├── architecture.md    # High-level diagram in text/Mermaid: client, server, shared, data flow
│   │   ├── platforms.md       # Web build vs PC build, performance targets, minimum specs, Steam/itch.io notes
│   │   ├── data-model.md      # Planned entities (player, profile, car, race result, season, rating) – prose and tables only, no SQL
│   │   └── conventions.md     # Naming, branching, commit messages, code style to follow once code starts
│   ├── decisions/
│   │   ├── README.md          # How ADRs work, numbering, statuses (Proposed, Accepted, Superseded)
│   │   ├── _template.md
│   │   └── 0001-tech-stack.md # The proposal described above
│   └── art-and-audio/
│       ├── style-guide.md     # Visual direction (original), colour palette ideas, UI tone
│       └── audio-guide.md     # Engine sounds, music direction, SFX list
│
├── ideas/
│   ├── README.md              # How to capture and move ideas (workflow below)
│   ├── _template.md           # Idea template
│   ├── inbox.md               # Quick one-line ideas, unsorted; anyone can append
│   ├── backlog/               # One file per idea that has been thought through
│   ├── planned/               # Ideas accepted onto the roadmap
│   ├── shipped/               # Ideas that are in the game (with version shipped)
│   └── rejected/              # Ideas decided against, with the reason (keep them, don't delete)
│
├── roadmap/
│   ├── README.md
│   ├── roadmap.md             # Milestones: M0 setup, M1 playable prototype (one car, one oval, AI), M2 web release, M3 leveling, M4 accounts and online, M5 ranked season 1, M6 PC release
│   ├── open-questions.md      # Undecided questions, each with options and who/what decides
│   └── changelog.md           # Player-facing changelog, Keep a Changelog format, starts empty
│
├── prompts/
│   ├── README.md              # Saved prompts for future AI sessions, numbered in the order they should run
│   └── 00-setup-folder-structure.md   # This prompt (already exists – keep it)
│
├── client/                    # Game client (web + PC) – empty for now, README only
├── server/                    # Backend: accounts, ranked, leaderboards, progression – README only
├── shared/                    # Types and rules shared by client and server – README only
├── desktop/                   # PC packaging wrapper (Tauri/Electron) – README only
├── tools/                     # Dev tools: track editor, balancing spreadsheets, scripts – README only
├── tests/                     # Cross-package and end-to-end tests – README only
│
└── assets/
    ├── README.md              # Rules: original or properly licensed only; record source and license for every third-party file
    ├── CREDITS.md             # Table: file, author, source, license
    ├── source/                # Editable source files (Blender, PSD, Aseprite, project audio files)
    │   ├── models/
    │   ├── textures/
    │   ├── ui/
    │   └── audio/
    └── export/                # Game-ready exported files used by the client
        ├── models/
        ├── textures/
        ├── ui/
        ├── audio/
        └── fonts/
```

## What goes in the documents

- Fill `vision.md`, the `game-design/` files and the `systems/` files with **structured starting drafts**: headings, the questions each section must answer, sensible default proposals clearly marked as **Draft**, and a "Open questions" section at the end of each. Keep them useful but short. The owner will expand them.
- `systems/ranked.md` and `systems/leveling.md` matter most. In them, compare at least two options where there's a real choice (for example Elo vs Glicko-2, linear vs curved XP), recommend one, and explain why. Keep **level (time played)** and **rank (skill)** as separate systems, and explain why.
- Use tables and Mermaid diagrams where they help. No code blocks with real code; formulas written as plain maths are fine.

## Ideas workflow (`ideas/README.md`)

Describe this workflow:

1. Any new idea goes into `inbox.md` as one line: date, idea, optional tag (`#cars`, `#tracks`, `#ranked`, `#leveling`, `#ui`, `#pc`, `#monetisation`, `#social`, `#tech`).
2. When an idea is worth thinking through, it gets its own file in `backlog/` named `YYYY-MM-DD-short-slug.md`, made from `_template.md`.
3. Accepted ideas move to `planned/` and are linked from `roadmap/roadmap.md`.
4. Built ideas move to `shipped/` with the version number. Declined ideas move to `rejected/` with the reason.

`ideas/_template.md` fields: Title, Date, Status, Tags, Problem or opportunity, The idea, How it fits the design pillars, Effect on ranked/leveling/economy, Effort guess (S/M/L/XL), Risks, Open questions, Related ideas/docs.

Seed `inbox.md` with about ten example ideas that fit the project (for example: car livery editor, weekly time-trial leaderboard, drafting/slipstream mechanic, pit stops, weather, ranked seasons with exclusive cosmetics, daily challenges, replay ghosts, controller vibration on PC, Steam achievements). Mark them as examples.

## CLAUDE.md (rules for future sessions)

Include:
- Short project summary and the working-title rule.
- Where things live (one line per top-level folder).
- Read `docs/README.md`, `roadmap/roadmap.md` and the relevant `docs/systems/` file before working on a feature.
- Any big technical choice gets an ADR in `docs/decisions/`.
- New ideas from a session go to `ideas/inbox.md`, not into code.
- When a feature ships, update `roadmap/changelog.md` and move the idea file to `ideas/shipped/`.
- Originality rule: no copied names, art, audio, tracks or UI from other games; every third-party asset goes in `assets/CREDITS.md`.
- Game rules that affect ranked or XP live in `shared/` and are checked on the server; never trust the client for results.

## When you are done

1. Print the final folder tree.
2. List every file you created with a one-line summary.
3. List the top open questions the owner should answer before coding starts.
4. Commit everything with a clear message and push to the current branch.
