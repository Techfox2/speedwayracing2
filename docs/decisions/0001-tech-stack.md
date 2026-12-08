# 0001 – Tech stack for client, PC packaging and backend

- **Status:** Proposed
- **Date:** 2026-12-08
- **Deciders:** Project owner
- **Related:** [architecture.md](../technical/architecture.md), [platforms.md](../technical/platforms.md), [multiplayer.md](../systems/multiplayer.md), [anti-cheat.md](../systems/anti-cheat.md)

## Context

The game must run in the **web browser** and on **PC** (Windows first, then macOS and Linux), receive ongoing content updates, and support **accounts, ranked matchmaking, leaderboards, XP and progression**. Ranked and XP results must be checked on the server, so game rules must be shareable between client and server. The team wants **one codebase** for web and PC.

No packages are installed and no `package.json` exists yet: this ADR is a proposal to discuss, not a locked stack.

## Proposal

| Layer | Proposal | Status of the choice |
|---|---|---|
| Language | **TypeScript** everywhere (client, server, shared) | Proposed |
| Client renderer | **Three.js** or **Babylon.js** | **Open** |
| PC packaging | **Tauri** or **Electron** wrapping the web client | **Open** |
| Backend | **Node.js/TypeScript + PostgreSQL**, or a hosted service such as **Supabase** | **Open** |
| Shared package | `shared/`: types and pure game rules (XP curve, rank tiers, rating maths, physics constants, lap validation) used by client and server | Proposed |
| Real-time transport | WebSocket first | Proposed (detailed in a later netcode ADR) |

## Options for the open choices

### Renderer: Three.js vs Babylon.js

| | Three.js | Babylon.js |
|---|---|---|
| Type | Rendering library | Full game engine (rendering, physics plugins, GUI, audio, inspector) |
| Bundle size | Smaller core | Larger |
| Ecosystem | Very large community, many examples | Strong docs, Microsoft-backed, built-in tooling |
| Game features | Pick your own physics, audio, UI | More included out of the box |
| WebGPU | Supported (WebGPU renderer) | Supported |

Note: physics for an arcade oval racer is simple enough that a custom, deterministic-friendly physics step in `shared/` may be better than an engine physics plugin, because the server must run the same rules.

### PC packaging: Tauri vs Electron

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
- Follow-up ADRs needed: renderer, PC wrapper, backend/hosting, netcode model, rating algorithm, monorepo/tooling.

## Open questions

1. Three.js or Babylon.js? (decide before M1)
2. Custom physics in `shared/` or an engine/physics library? Does replay re-simulation require determinism?
3. Tauri or Electron? (decide before M6; test WebGL and gamepad on all three OSes)
4. Node + Postgres or Supabase (or both: Supabase for auth/data, Node for race servers)? (decide before M4)
5. Package manager and monorepo tool (npm/pnpm workspaces, Turborepo?).
6. Hosting for web client and game servers.
