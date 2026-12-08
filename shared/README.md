# shared/

**Types and pure game rules** used by both client and server, so both compute the same answer and the server can check results.

**Empty for now.** Planned contents (once ADR 0001 is accepted):
- The game's name constant (the only place the name appears in code).
- Types: player profile, car, track, race result, rating, season.
- Constants: physics, car class stats, max speeds, grid sizes.
- Pure functions: XP per race and XP curve ([leveling.md](../docs/systems/leveling.md)), rank tiers and rating update ([ranked.md](../docs/systems/ranked.md)), lap/checkpoint validation ([anti-cheat.md](../docs/systems/anti-cheat.md)), physics step.

**Belongs here:** code with **no I/O, no rendering, no network, no global randomness** (pass seeds in). Unit tests next to the code.
**Does not belong here:** UI, rendering, database access, HTTP/WebSocket code, secrets.

**Naming:** see [conventions.md](../docs/technical/conventions.md). Rule changes here must update the matching doc in the same change.
