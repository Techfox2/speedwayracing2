# 0002 – Client renderer: Three.js

- **Status:** Accepted
- **Date:** 2026-12-08
- **Deciders:** Project owner
- **Related:** [ADR 0001](0001-tech-stack.md) (narrows its renderer choice), [ADR 0003](0003-custom-physics-in-shared.md), [platforms.md](../technical/platforms.md), [style-guide.md](../art-and-audio/style-guide.md)

## Context

ADR 0001 left the client renderer open between Three.js and Babylon.js. The game is an arcade oval racer with stylised low-poly art. It must load fast in a browser and run on modest laptops. Physics will be custom code in `shared/` ([ADR 0003](0003-custom-physics-in-shared.md)), so an engine's built-in physics is not needed.

## Options considered

### Option A – Three.js
- Pros: lighter core, smaller download; the largest set of tutorials, examples and community answers; enough for an arcade oval racer; MIT license; WebGL2 and WebGPU renderers.
- Cons: only a rendering library, so we pick or write our own audio, UI, asset pipeline and scene structure; frequent releases with occasional breaking changes.

### Option B – Babylon.js
- Pros: full engine with physics plugins, GUI, audio, inspector and editor tools.
- Cons: larger bundle. Its main extra, built-in physics, is something we won't use because physics lives in `shared/`.

## Decision

Use **Three.js** as the client renderer. Babylon.js would only pay off if we wanted its built-in physics and editor tools, and we don't.

## Consequences

- Rendering code lives in `client/` and stays separate from game rules: the renderer **draws** the simulation state from `shared/` and never owns it.
- We choose our own UI approach (HTML/CSS overlay or a light library), audio (Web Audio) and asset format (glTF/`.glb`, matching `assets/export/models/`).
- Pin an exact Three.js version and upgrade on purpose, reading the release notes, because releases sometimes break things.
- Start with the WebGL2 renderer. Whether to add WebGPU is still an open question in [platforms.md](../technical/platforms.md).

## Open questions

- UI layer: plain HTML/CSS overlay or a UI library?
- WebGPU renderer with WebGL2 fallback, or WebGL2 only at first?
