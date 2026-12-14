# 0001 – Tech stack for client, PC packaging and backend

- **Status:** Proposed
- **Date:** 2026-12-08
- **Deciders:** Project owner
- **Update 2026-12-08:** renderer, physics and monorepo tooling are decided in [ADR 0002](0002-renderer-threejs.md), [ADR 0003](0003-custom-physics-in-shared.md) and [ADR 0004](0004-monorepo-pnpm-workspaces.md) (all Accepted). TypeScript was confirmed on 2026-12-08 (prompt 01) and tooling is in [ADR 0005](0005-build-test-lint-tooling.md). This ADR stays **Proposed** only for the remaining choices: the **PC wrapper** and the **backend**.
- **Update 2026-12-14 (prompt 18):** the **PC wrapper** choice moved to its own ADR, [0012](0012-pc-wrapper.md) (Proposed: Electron recommended, the owner decides after OS tests). Web hosting is answered: the owner's own server over SSH (#9, [platforms.md](../technical/platforms.md#web-hosting-prompt-18-part-d)). The owner's order is web, then PC, then iPhone (#7); the iPhone version's approach is open (#71). What the PC version needs and what 0.1.0 already provides: [platforms.md](../technical/platforms.md#pc-version-plan-prompt-18-part-e). This ADR stays Proposed for the **backend** only.
- **Related:** [architecture.md](../technical/architecture.md), [platforms.md](../technical/platforms.md), [multiplayer.md](../systems/multiplayer.md), [anti-cheat.md](../systems/anti-cheat.md)

## Context

The game must run in the **web browser** and on **PC** (Windows first, then macOS and Linux), receive ongoing content updates, and support **accounts, ranked matchmaking, leaderboards, XP and progression**. Ranked and XP results must be checked on the server, so game rules must be shareable between client and server. The team wants **one codebase** for web and PC.

When this ADR was written no packages were installed. Since prompt 01 the repo has a pnpm workspace with `@game/shared` and `@game/client`; the PC wrapper and backend are still undecided.

## Proposal

| Layer | Proposal | Status of the choice |
|---|---|---|
| Language | **TypeScript** everywhere (client, server, shared) | **Accepted** (2026-12-08, prompt 01) |
| Client renderer | **Three.js** | **Accepted** – [ADR 0002](0002-renderer-threejs.md) |
| PC packaging | **Tauri** or **Electron** wrapping the web client | **Proposed in [ADR 0012](0012-pc-wrapper.md)**: Electron recommended, not decided (#19) |
| Backend | **Node.js/TypeScript + PostgreSQL**, or a hosted service such as **Supabase** | **Open** |
| Shared package | `shared/` (`@game/shared`): types and pure game rules (XP curve, rank tiers, rating maths, physics constants, lap validation) used by client and server | **Accepted** – exists since prompt 01 |
| Build / test / lint | Vite, Vitest, Biome | **Accepted** – [ADR 0005](0005-build-test-lint-tooling.md) |
| Physics | Custom arcade car physics in `shared/`, no physics engine | **Accepted** – [ADR 0003](0003-custom-physics-in-shared.md) |
| Monorepo tooling | pnpm workspaces, no Turborepo for now | **Accepted** – [ADR 0004](0004-monorepo-pnpm-workspaces.md) |
| Real-time transport | WebSocket first | Proposed (detailed in a later netcode ADR) |

## Options for the open choices

### Renderer: Three.js vs Babylon.js *(decided: Three.js, ADR 0002)*

| | Three.js | Babylon.js |
|---|---|---|
| Type | Rendering library | Full game engine (rendering, physics plugins, GUI, audio, inspector) |
| Bundle size | Smaller core | Larger |
| Ecosystem | Very large community, many examples | Strong docs, Microsoft-backed, built-in tooling |
| Game features | Pick your own physics, audio, UI | More included out of the box |
| WebGPU | Supported (WebGPU renderer) | Supported |

Note: physics for an arcade oval racer is simple enough that a custom, deterministic-friendly physics step in `shared/` may be better than an engine physics plugin, because the server must run the same rules.

### PC packaging: Tauri vs Electron *(continued in [ADR 0012](0012-pc-wrapper.md), 2026-12-14)*

| | Tauri | Electron |
|---|---|---|
| App size | Small (uses system web view) | Large (bundles Chromium) |
| Rendering consistency | Differs per OS web view (WebView2, WebKit, WebKitGTK) — a risk for WebGL/WebGPU and gamepad on macOS/Linux | Same Chromium on every OS |
| Native code | Rust | Node.js |
| Steam integration | Possible via Rust crates | Mature Node bindings exist |
| Memory use | Lower | Higher |

### Backend: Node + PostgreSQL vs hosted (Supabase)

| | Node/TS + PostgreSQL | Supabase (hosted Postgres + auth + APIs) |
|---|---|---|
| Speed to start | Slower (build auth, APIs) | Fast (auth, DB, storage ready) |
| Control | Full | Less; real-time race servers still need separate hosting |
| Cost | Hosting + ops time | Free tier, then usage-based |
| Lock-in | Low | Medium (Postgres underneath eases migration) |
| Shared TypeScript rules | Native | Via edge functions or a separate Node service |

Either way, the **real-time race server** is likely a separate Node/TypeScript service using `shared/`.

## Consequences (if accepted)

- One language lets `shared/` rules run identically on client and server — key for anti-cheat.
- Web-first delivery means PC wrapper choice can wait until M6, but the client must avoid browser-only assumptions that break in a wrapper.
- A monorepo with workspaces (`client`, `server`, `shared`, `desktop`, `tools`) becomes the natural layout.
- Follow-up ADRs: renderer (0002, done), physics (0003, done), monorepo tooling (0004, done); still needed: PC wrapper, backend/hosting, netcode model, rating algorithm.

## Open questions

1. ~~Three.js or Babylon.js?~~ → Three.js ([ADR 0002](0002-renderer-threejs.md)).
2. ~~Custom physics in `shared/` or an engine/physics library?~~ → custom physics ([ADR 0003](0003-custom-physics-in-shared.md)); the floating-point approach for replays is still open there.
3. Tauri or Electron? (decide before M6; test WebGL and gamepad on all three OSes) → [ADR 0012](0012-pc-wrapper.md), Proposed: Electron recommended after the OS tests it lists.
4. Node + Postgres or Supabase (or both: Supabase for auth/data, Node for race servers)? (decide before M4)
5. ~~Package manager and monorepo tool?~~ → pnpm workspaces, no Turborepo yet ([ADR 0004](0004-monorepo-pnpm-workspaces.md)).
7. ~~Confirm TypeScript~~ → confirmed 2026-12-08. Remaining before this ADR can be Accepted: question 4 (backend); question 3 (PC wrapper) is ADR 0012's.
6. Hosting for web client and game servers. → Web client: the owner's own server over SSH, a static site (#9, prompt 18). Game servers: still open (with the backend, M4).
