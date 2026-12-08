# client/

The **game client** for web and PC: rendering, input, audio, UI/HUD, camera, AI opponents for offline modes, local prediction for online races, and offline modes (quick race, career, time trial).

**Empty for now.** The stack is proposed in [ADR 0001](../docs/decisions/0001-tech-stack.md) (TypeScript + Three.js or Babylon.js). Do not scaffold until the renderer choice is accepted.

**Belongs here:** client source, client-only config, unit tests next to the code.
**Does not belong here:** rules that decide ranked/XP/currency (→ [`shared/`](../shared/README.md), checked on [`server/`](../server/README.md)); PC packaging (→ [`desktop/`](../desktop/README.md)); source art files (→ [`assets/source/`](../assets/README.md)); secrets.

**Naming:** see [conventions.md](../docs/technical/conventions.md) — kebab-case files, PascalCase types. Never hard-code the game's name; use the constant from `shared/`.

The client must run in a plain browser and inside the desktop wrapper: keep platform-specific code behind a small platform layer.
