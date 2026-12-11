# tools/

**Developer tools** that help make the game but don't ship in it: track editor, balancing spreadsheets (XP, credits, car stats), content import/export scripts, admin/report-review tools, build helpers.

| Tool | What it does | Run |
|---|---|---|
| [`models/build-models.mjs`](models/build-models.mjs) | Generates the `.glb` models in `assets/export/models/` from the scripts in `assets/source/models/` with Blender's Python API, using sizes from `@game/shared`. `--check` fails if the committed files differ. See [`assets/README.md`](../assets/README.md). | `pnpm models:build` |
| [`track/track.mjs`](track/track.mjs) | **Track check** ([ADR 0011](../docs/decisions/0011-track-specs-builder-track-check.md)): builds each track spec and reports shape (closing, crossings, jumps), corners with predicted speeds per class, a bench lap per class, an AI race per class and the renderer's draw calls/triangles at Low against the budget, and writes `map.svg`, `grid.png`, `corner.png`, `wide.png`, `report.txt` and `report.json` to `tests/e2e/output/track-check/<id>/`. Options: `--no-render` (no browser: no pictures or performance), `--no-ai`, `--quality low\|high`, `--out <dir>`. Exits non-zero on a shape error, an over-budget venue or a page error. It rebuilds the client's e2e build first when that is missing or older than the client, shared or asset sources (prompt 14, part 4), so the pictures never show a stale venue. Road courses add a **Road** section; the AI race uses only the classes a track hosts. How to use it: [How to add a track](../docs/game-design/tracks.md#how-to-add-a-track-prompt-14). | `pnpm track check <id> [<id>…]` or `pnpm track check --all` |
| [`client/editor.html`](../client/editor.html) | **Track editor** (dev only, lives in the client because it uses the game's renderer and physics): open a track spec or a template, edit pieces in a top-down plan with drag handles and fields, auto close, see live track-check warnings and a 3D preview in the game look, drive it with either car or watch an AI race, and save the spec file through the dev server. Not in `pnpm build`. See [Track editor](../docs/game-design/tracks.md#track-editor-prompt-14). | `pnpm dev`, then open `/editor.html` |

**Belongs here:** one subfolder per tool (`track-editor/`, `balancing/`, `scripts/`, `models/`), each documented here or in its own README saying what it does and how to run it.
**Does not belong here:** game runtime code (→ [`client/`](../client/README.md), [`server/`](../server/README.md), [`shared/`](../shared/README.md)); exported game assets (→ [`assets/export/`](../assets/README.md)).

**Naming:** lowercase-hyphen folder names. Balancing numbers that become game rules must end up as constants in `shared/`, not be read from a spreadsheet at runtime.
