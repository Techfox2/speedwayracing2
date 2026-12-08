# Game modes

> **Status: Draft.**

| Mode | Players | Affects level/XP | Affects ranked | Milestone (draft) |
|---|---|---|---|---|
| Quick race | 1 + AI | Yes | No | M1 |
| Time trial | 1 (ghosts) | Yes (small) | No; own leaderboards | M2 |
| Career / season | 1 + AI | Yes | No | M3 |
| Casual online | 2–12 online | Yes | No | M4 |
| Ranked | 2–12 online | Yes | **Yes** | M5 |
| Private lobby | Friends | Reduced or none (anti-farming) | No | M4 |

## Quick race
Pick car, track, laps, AI difficulty → race. Default mode for the first session.

## Time trial
Solo laps against the clock and optional ghost replays. Per-track leaderboards; weekly featured track (see ideas inbox). Lap times are validated on the server (see [anti-cheat.md](../systems/anti-cheat.md)).

## Career / season
A series of races against AI with points standings, ending in a championship. Gives a structured single-player path and unlocks.

## Casual online
Matchmade races without rating changes. Good for learning online racing.

## Ranked
Matchmade by rating, fixed rules, spec cars, server-validated results. Full rules in [ranked.md](../systems/ranked.md).

## Private lobby
Host picks track, car class, laps, rules; friends join by code/link. No ranked, limited XP to stop farming.

## Questions this doc must answer

- Maximum grid size online? (**Draft:** 12, AI fills empty slots in casual only.)
- Can AI fill ranked lobbies? (**Draft:** No.)
- Do private lobbies give XP?

## Open questions

- Grid size (8, 12, 16?) — depends on netcode and performance.
- Career length and structure.
- Split-screen local multiplayer on PC?
