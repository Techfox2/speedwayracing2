# Docs index

Planning documents for the game. Everything here is a **Draft** unless it says otherwise. Code does not live here.

**What belongs here:** design, systems, technical plans, decisions, style guides. **What does not:** unsorted ideas (→ [`../ideas/`](../ideas/README.md)), schedule and milestones (→ [`../roadmap/`](../roadmap/README.md)), code.

**Naming:** lowercase, hyphen-separated file names (`game-modes.md`). ADRs use `NNNN-short-slug.md`. Each doc ends with an **Open questions** section.

## Overview

| Doc | Summary |
|---|---|
| [vision.md](vision.md) | Elevator pitch, target players, platforms, what makes it fun, design pillars |

## Game design – [`game-design/`](game-design/)

| Doc | Summary |
|---|---|
| [core-loop.md](game-design/core-loop.md) | Race → rewards → upgrade/level → race again |
| [controls.md](game-design/controls.md) | Keyboard, gamepad, touch; rebinding and accessibility |
| [cars.md](game-design/cars.md) | Car classes, stats, upgrades, unlocks |
| [tracks.md](game-design/tracks.md) | Track types, lengths, banking, night and weather, environment themes |
| [game-modes.md](game-design/game-modes.md) | Quick race, career/season, time trial, ranked, private lobby |
| [ai-opponents.md](game-design/ai-opponents.md) | AI difficulty, drafting and overtaking behaviour |
| [economy.md](game-design/economy.md) | Currencies, earn rates, what can and cannot be bought |

## Systems – [`systems/`](systems/)

| Doc | Summary |
|---|---|
| [ranked.md](systems/ranked.md) | Rating model, tiers, placements, seasons, decay, matchmaking, anti-smurf, rewards |
| [leveling.md](systems/leveling.md) | XP sources, XP curve, level cap, prestige, unlocks, boosts; why level ≠ rank |
| [progression.md](systems/progression.md) | How leveling, cars, cosmetics and ranked rewards fit together |
| [multiplayer.md](systems/multiplayer.md) | Lobbies, netcode approach, server authority, regions |
| [accounts-and-saves.md](systems/accounts-and-saves.md) | Guest vs account, cloud saves, cross-play web ↔ PC |
| [anti-cheat.md](systems/anti-cheat.md) | Server-side result validation, replay checks, reporting |

## Technical – [`technical/`](technical/)

| Doc | Summary |
|---|---|
| [architecture.md](technical/architecture.md) | Client / server / shared, data flow (Mermaid) |
| [platforms.md](technical/platforms.md) | Web vs PC builds, performance targets, minimum specs, store notes |
| [data-model.md](technical/data-model.md) | Planned entities and fields (prose and tables, no SQL) |
| [conventions.md](technical/conventions.md) | Naming, branching, commits, code style for when code starts |

## Playtests – [`playtests/`](playtests/README.md)

| Doc | Summary |
|---|---|
| [README.md](playtests/README.md) | How to run a playtest and log it |
| [_template.md](playtests/_template.md) | Copy this to log a new playtest |
| [2026-12-08-playtest-01.md](playtests/2026-12-08-playtest-01.md) | First playtest (build `865130a`): questions on feel, AI, race length and looks |
| [2026-12-10-playtest-02.md](playtests/2026-12-10-playtest-02.md) | Owner playtest after prompts 09–11 (oversteer and spins, SRL Open, the slanted standings) |
| [2026-12-12-playtest-03.md](playtests/2026-12-12-playtest-03.md) | Owner playtest after prompt 15: wheels spinning backwards when braking in a slide, braking feel |
| [2026-12-15-playtest-04.md](playtests/2026-12-15-playtest-04.md) | Owner report on 0.1.0: seeing through the world at a kerb's edge (fixed in prompt 19) |

## Decisions – [`decisions/`](decisions/README.md)

| Doc | Summary |
|---|---|
| [README.md](decisions/README.md) | How ADRs work: numbering and statuses |
| [_template.md](decisions/_template.md) | Copy this to write a new ADR |
| [0001-tech-stack.md](decisions/0001-tech-stack.md) | **Proposed:** overall stack; TypeScript accepted; still open: Tauri/Electron, Node/Postgres or Supabase |
| [0002-renderer-threejs.md](decisions/0002-renderer-threejs.md) | **Accepted:** Three.js as the client renderer |
| [0003-custom-physics-in-shared.md](decisions/0003-custom-physics-in-shared.md) | **Accepted:** own predictable arcade physics in `shared/` |
| [0004-monorepo-pnpm-workspaces.md](decisions/0004-monorepo-pnpm-workspaces.md) | **Accepted:** pnpm workspaces, no Turborepo yet |
| [0005-build-test-lint-tooling.md](decisions/0005-build-test-lint-tooling.md) | **Accepted:** Vite, Vitest, Biome |
| [0006-e2e-tests-playwright.md](decisions/0006-e2e-tests-playwright.md) | **Proposed:** end-to-end browser tests with Playwright |
| [0007-ai-in-shared.md](decisions/0007-ai-in-shared.md) | **Accepted:** AI opponents as pure seeded code in `shared/` |
| [0008-script-generated-gltf-models.md](decisions/0008-script-generated-gltf-models.md) | **Accepted:** 3D asset pipeline: script-generated glTF models |
| [0009-cel-shaded-rendering-and-outlines.md](decisions/0009-cel-shaded-rendering-and-outlines.md) | **Accepted:** toon materials with 3 hard bands and ink outlines baked into the mesh (no extra draw calls) |
| [0010-two-axle-tyre-model.md](decisions/0010-two-axle-tyre-model.md) | **Accepted:** two-axle tyre model with a peaked grip curve, load transfer and caster, so the rear can step out and the car can spin (replaces the yaw-rate limit and 3° slip cap) |

## Art and audio – [`art-and-audio/`](art-and-audio/)

| Doc | Summary |
|---|---|
| [design-language.md](art-and-audio/design-language.md) | **Accepted:** the rulebook for the look: SRL league and series, palette and tokens, liveries, cel shading, outlines, shape rules, decals, signage, type, UI, HUD, accessibility |
| [style-guide.md](art-and-audio/style-guide.md) | Short overview of the visual direction, UI tone and asset rules; points to the design language |
| [audio-guide.md](art-and-audio/audio-guide.md) | Engine sounds, music direction, SFX list |
