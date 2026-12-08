# tools/

**Developer tools** that help make the game but don't ship in it: track editor, balancing spreadsheets (XP, credits, car stats), content import/export scripts, admin/report-review tools, build helpers.

| Tool | What it does | Run |
|---|---|---|
| [`models/build-models.mjs`](models/build-models.mjs) | Generates the `.glb` models in `assets/export/models/` from the scripts in `assets/source/models/` with Blender's Python API, using sizes from `@game/shared`. `--check` fails if the committed files differ. See [`assets/README.md`](../assets/README.md). | `pnpm models:build` |

**Belongs here:** one subfolder per tool (`track-editor/`, `balancing/`, `scripts/`, `models/`), each documented here or in its own README saying what it does and how to run it.
**Does not belong here:** game runtime code (→ [`client/`](../client/README.md), [`server/`](../server/README.md), [`shared/`](../shared/README.md)); exported game assets (→ [`assets/export/`](../assets/README.md)).

**Naming:** lowercase-hyphen folder names. Balancing numbers that become game rules must end up as constants in `shared/`, not be read from a spreadsheet at runtime.
