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

**Implemented (M1, prompt 02), solo:** a start screen with a lap choice of **3, 5 or 10** (`LAP_COUNT_CHOICES`; default `DEFAULT_LAP_COUNT` = 3, a placeholder until open question #6 is decided). Then a race on the Proving Oval with the stock car, then a results screen.
- **Race config** (`RaceConfig` in `shared/src/race/config.ts`): track id, lap count and car class. It is plain data, so a server can re-run the race from it.
- **Race flow** (`shared/src/race/race.ts`), counted in physics steps: a 3-2-1 countdown during which inputs are ignored, then racing with the clock running from "go", then finished once every car has finished. Each car has its own `finished` flag and coasts to a stop after its last lap. The grid is 3 m past the line, so lap 1 is a full standing-start lap and the lap times add up exactly to the total time.
- **Positions** for any number of cars (rule updated in prompt 03, below). Distance into the lap counts only up to the next gate the car still has to pass.
- **Results:** position, total time, every lap time with its validity, and the best valid lap.
- `simulateRace(config, inputs)` re-runs a whole race deterministically.
- **HUD:** lap X/N, current, last and best lap, speed, countdown, and a wrong-way warning. The results screen lists every lap with the best one highlighted, and offers "Race again" and "Back to start".

**Added in prompt 03: AI opponents, drafting and contact.**
- The start screen also picks **opponents: 5, 7 or 11** (`OPPONENT_COUNT_CHOICES`; default `DEFAULT_OPPONENT_COUNT` = 7) and **difficulty: Easy or Medium** (`DEFAULT_AI_DIFFICULTY` = Easy). The player starts at the **back of the grid** (`DEFAULT_PLAYER_GRID_SLOT` = −1, counted from the back). The grid is rows of two, 10 m apart, from 3 m past the line.
- `RaceConfig` gained `opponents`, `aiDifficulty`, `seed` (uint32) and `playerGridSlot`. The client picks a new random seed for every race (also for "Race again", which keeps the other settings) and shows it in the debug overlay (F3). With the same config and the same human inputs, a race is identical: `simulateRace(config, humanInputs)` takes **human inputs only** and regenerates the AI from the seed.
- **Finish rule:** the first car to complete the distance wins and the flag is out; every other car finishes the next time it crosses the line, so lapped cars finish "+1 lap" (or more). A car still running 60 s after the winner (`FINISH_GRACE_SECONDS`) is classified DNF. The race is over when every car has finished.
- **Positions:** by laps completed; on the same lap a car that has taken the flag is ahead of one still running; finished cars by finishing time; running cars by distance into the lap; DNFs last.
- **HUD:** position "P4 / 8", a compact standings list (position, car, gap to the car ahead; L or gamepad Y hides it), and a draft meter. AI cars are labelled by number ("Car 4", their grid slot) and carry that number on the roof and tail; the player's car is the yellow one, number 00.
- **Results:** the full classification (position, car, total time or "+N laps" or DNF, best lap) with the player's row highlighted, plus the player's own lap list. If the player finishes before the others, the remaining cars race on behind the results screen ("Running") until they take the flag.
- AI behaviour and difficulty: [ai-opponents.md](ai-opponents.md). Drafting and contact: [cars.md](cars.md).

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
