# server/

The **backend**: accounts and auth, profiles and cloud saves, XP/level and currency (server-side transactions), leaderboards, matchmaking and lobbies, ranked ratings and seasons, race servers (simulation/validation), reports and sanctions.

**Empty for now.** Options (Node/TypeScript + PostgreSQL, or a hosted service such as Supabase) are in [ADR 0001](../docs/decisions/0001-tech-stack.md). Do not scaffold until accepted.

**Belongs here:** API and race-server code, database migrations (once a backend is chosen), server config templates (`.env.example`), server tests.
**Does not belong here:** rules that the client also needs (→ [`shared/`](../shared/README.md) — import them, don't duplicate them); secrets (use `.env`, which is git-ignored).

**Core rule:** the server never trusts results sent by the client. See [anti-cheat.md](../docs/systems/anti-cheat.md).

**Naming:** see [conventions.md](../docs/technical/conventions.md). Planned entities: [data-model.md](../docs/technical/data-model.md).
