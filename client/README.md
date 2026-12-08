# client/

The **game client** for web and PC: rendering, input, audio, UI/HUD, camera, AI opponents for offline modes, local prediction for online races, and offline modes (quick race, career, time trial).

**Empty for now.** Renderer: **Three.js** ([ADR 0002](../docs/decisions/0002-renderer-threejs.md)). Physics is not here: the client runs the shared physics from [`shared/`](../shared/README.md) ([ADR 0003](../docs/decisions/0003-custom-physics-in-shared.md)) and draws its state. Art style: stylised low-poly ([style-guide.md](../docs/art-and-audio/style-guide.md)). A pnpm workspace package ([ADR 0004](../docs/decisions/0004-monorepo-pnpm-workspaces.md)) once scaffolded.

**Belongs here:** client source, client-only config, unit tests next to the code.
**Does not belong here:** rules that decide ranked/XP/currency (→ [`shared/`](../shared/README.md), checked on [`server/`](../server/README.md)); PC packaging (→ [`desktop/`](../desktop/README.md)); source art files (→ [`assets/source/`](../assets/README.md)); secrets.

**Naming:** see [conventions.md](../docs/technical/conventions.md) — kebab-case files, PascalCase types. Never hard-code the game's name; use the constant from `shared/`.

The client must run in a plain browser and inside the desktop wrapper: keep platform-specific code behind a small platform layer.
