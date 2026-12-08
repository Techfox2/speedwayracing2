# tools/

**Developer tools** that help make the game but don't ship in it: track editor, balancing spreadsheets (XP, credits, car stats), content import/export scripts, admin/report-review tools, build helpers.

**Empty for now.**

**Belongs here:** one subfolder per tool (`track-editor/`, `balancing/`, `scripts/`), each with its own README saying what it does and how to run it.
**Does not belong here:** game runtime code (→ [`client/`](../client/README.md), [`server/`](../server/README.md), [`shared/`](../shared/README.md)); exported game assets (→ [`assets/export/`](../assets/README.md)).

**Naming:** lowercase-hyphen folder names. Balancing numbers that become game rules must end up as constants in `shared/`, not be read from a spreadsheet at runtime.
