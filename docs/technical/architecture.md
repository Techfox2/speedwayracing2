# Architecture

> **Status: Draft.** Based on [ADR 0001](../decisions/0001-tech-stack.md) (Proposed) and the Accepted ADRs [0002](../decisions/0002-renderer-threejs.md) (Three.js), [0003](../decisions/0003-custom-physics-in-shared.md) (own physics in `shared/`) and [0004](../decisions/0004-monorepo-pnpm-workspaces.md) (pnpm workspaces). Nothing here is built yet.

## Overview

```mermaid
flowchart LR
    subgraph Players
        WEB["Web client (browser)"]
        PC["PC client (desktop wrapper around the same client)"]
    end
    subgraph Shared["shared/ (types + pure rules)"]
        RULES["Physics constants, XP curve, rank tiers, rating maths, lap validation"]
    end
    subgraph Backend["server/"]
        API["API: accounts, profiles, progression, leaderboards"]
        MM["Matchmaking + lobbies"]
        GS["Race server: simulation / validation"]
        DB[("PostgreSQL")]
    end
    WEB <--> API
    PC <--> API
    WEB <-->|"real-time (WebSocket)"| GS
    PC <-->|"real-time (WebSocket)"| GS
    MM --> GS
    API --> DB
    GS --> API
    RULES -.used by.-> WEB
    RULES -.used by.-> PC
    RULES -.used by.-> GS
    RULES -.used by.-> API
```

## Parts

| Part | Folder | Responsibility | Does NOT do |
|---|---|---|---|
| Client | `client/` | Rendering (Three.js), input, audio, UI, local prediction, offline modes vs AI | Decide ranked/XP results; own the physics |
| Desktop wrapper | `desktop/` | Package the client for Windows/macOS/Linux; native features (Steam, files, window) | Contain game logic |
| Shared | `shared/` | Types, constants, pure functions (XP curve, rating update, tier lookup, physics step, lap validation) | Network, rendering, storage |
| API | `server/` | Accounts, profiles, inventory, XP, leaderboards, seasons | Real-time race simulation |
| Matchmaking | `server/` | Queues, lobby creation, region selection | Racing |
| Race server | `server/` | Runs/validates online races; reports results to API | Long-term storage |
| Database | (hosted) | Persistent data (see [data-model.md](data-model.md)) | — |

## Data flow: a ranked race

```mermaid
sequenceDiagram
    participant C as Client
    participant M as Matchmaking
    participant G as Race server
    participant A as API
    C->>M: Join ranked queue (token, region, class)
    M->>G: Create race with matched players
    G-->>C: Connect, load track
    loop Every tick
        C->>G: Inputs
        G-->>C: Authoritative state
    end
    G->>G: Validate laps with shared rules
    G->>A: Final result (signed)
    A->>A: Update rating, XP, credits (shared formulas)
    A-->>C: Rewards and new rank
```

## Offline / single-player

Quick race, career and time trial vs AI run fully in the client. Rewards from these are reported to the API, which applies caps and plausibility checks (see [anti-cheat.md](../systems/anti-cheat.md)). Time-trial leaderboard entries need replay validation.

## Open questions

- Is the race server a separate service from the API, or one process at first?
- Hosted backend (Supabase) vs self-managed Node + Postgres — affects how the race server is hosted.
