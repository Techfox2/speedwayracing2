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
| Client | `client/` | Rendering (Three.js), input, audio, UI, local prediction, running offline races | Decide ranked/XP results; own the physics or the AI |
| Desktop wrapper | `desktop/` | Package the client for Windows/macOS/Linux; native features (Steam, files, window) | Contain game logic |
| Shared | `shared/` | Types, constants, pure functions (XP curve, rating update, tier lookup, physics step, drafting, contact, lap validation, seeded AI drivers) | Network, rendering, storage |
| API | `server/` | Accounts, profiles, inventory, XP, leaderboards, seasons | Real-time race simulation |
| Matchmaking | `server/` | Queues, lobby creation, region selection | Racing |
| Race server | `server/` | Runs/validates online races; reports results to API | Long-term storage |
| Database | (hosted) | Persistent data (see [data-model.md](data-model.md)) | — |

## Package layout (as built)

```mermaid
flowchart LR
    subgraph shared["@game/shared (shared/src)"]
        MATH["math/ – the only Math.* access"]
        TRACK["track/ – TrackDef, buildTrack, projection, banking"]
        CAR["car/ – CarState, CarParams, stock class, stepCar"]
        SIM["sim/ – timestep, simulate, hashCarState"]
    end
    subgraph client["@game/client (client/src)"]
        PLAT["platform/ – browser globals"]
        INPUT["input/ – keyboard → CarInput"]
        GAME["game/ – fixed-step clock, session, interpolation"]
        REND["render/ – Three.js scene, track mesh, car, camera"]
        HUD["hud/ – debug overlay"]
    end
    TRACK --> MATH
    CAR --> TRACK
    CAR --> MATH
    SIM --> CAR
    GAME --> CAR
    GAME --> SIM
    INPUT --> GAME
    GAME --> REND
    REND --> TRACK
    GAME --> HUD
    PLAT --> INPUT
    PLAT --> REND
```

The client imports `@game/shared` as TypeScript source (custom `source` export condition); Node consumers use the compiled `shared/dist/` ([ADR 0005](../decisions/0005-build-test-lint-tooling.md)). `server/`, `desktop/` and `tools/` are still empty.

## Game loop: fixed step + interpolation

```mermaid
sequenceDiagram
    participant F as Display frame (any rate)
    participant C as Fixed-step clock
    participant P as stepCar (60 Hz)
    participant R as Renderer
    F->>C: frame time (clamped to 0.25 s)
    C->>P: run N whole steps of 1/60 s (input sampled per step)
    C-->>F: leftover time → alpha (0..1)
    F->>R: draw interpolate(previous state, current state, alpha)
```

- Physics always advances in whole steps of `FIXED_DT` (1/60 s, from `shared`), whatever the display rate, so a race replays identically from its inputs.
- The renderer draws between the last two physics states using `alpha`, so motion is smooth at 30, 60 or 144 fps.
- Frame gaps longer than 0.25 s (tab switch, debugger) are dropped rather than caught up; the game pauses when the tab is hidden.
- Input is sampled once per physics step, so keyboard steering smoothing is frame-rate independent.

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

Quick race, career and time trial vs AI run fully in the client, but the AI itself is pure seeded code in `shared/` ([ADR 0007](../decisions/0007-ai-in-shared.md)), so a race against AI can be re-run anywhere from its config and the player's inputs. Rewards from these are reported to the API, which applies caps and plausibility checks (see [anti-cheat.md](../systems/anti-cheat.md)). Time-trial leaderboard entries need replay validation.

## Open questions

- Is the race server a separate service from the API, or one process at first?
- Hosted backend (Supabase) vs self-managed Node + Postgres — affects how the race server is hosted.
