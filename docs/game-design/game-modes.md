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

**Implemented (M1, prompt 02), solo:** a start screen with a lap choice of **3, 5 or 10** (a placeholder until open question #6 is decided; per track since prompt 08, below). Then a race on the Proving Oval with the stock car, then a results screen.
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

**Added in prompt 08: track select and per-track lap choices.**
- The start screen opens with a **track row under "SRL Stock"**: a card per track with its name, type, length, banking and a small map drawn from the track data (`client/src/ui/track-info.ts`). The SRL Stock ovals come first (Dustvale Bowl, Brinecliff Speedway, Larkmoor Superspeedway), the Proving Oval last as the practice track. Mouse, keyboard (↑/↓ row, ←/→ value) and gamepad (D-pad) all move the focus and the choice.
- **Lap choices follow the track** (`TrackData.laps`, read by `lapChoices(trackId)` and `defaultLapCount(trackId)`), aimed at about 1.5, 3 and 5 minutes of racing; the default is the shortest. Proving Oval 3 / 5 / 10 (default 3, unchanged), Dustvale 6 / 12 / 20, Brinecliff 3 / 6 / 10, Larkmoor 2 / 3 / 6. Picking another track resets the lap count to that track's default. `resolveRaceConfig` rejects a lap count the track doesn't offer. TODO(open-question #6): race length is still a placeholder.
- **The choices are remembered** (track, laps, opponents, difficulty, graphics) in local storage under `race-choices.v1` (`client/src/ui/race-choices.ts`). Every saved value is checked, and anything unknown or invalid falls back to its default on its own. If storage is missing or throws (private mode, a desktop build without it), the game keeps the choices in memory for the session and carries on.
- Changing the track rebuilds the venue and puts a new grid on it behind the start screen.
**Added in prompt 10: series choice.**
- The start screen's first row is the **series**: SRL Stock or SRL Open, each a compact card with its badge and short name (from `SERIES` in `shared/src/league.ts`; the full name is its accessible label and heads the track row). The series picks the car class (same id) and the track row below shows only the tracks that host it, under "SRL Stock Series · track" or "SRL Open-Wheel Series · track". The lap row offers that series' laps for the track ([tracks.md](tracks.md#which-series-each-track-hosts-prompt-10)).
- Switching series keeps the track if it hosts the new series (with that series' default laps), otherwise it moves to the series' first track. The series is remembered with the other choices (`race-choices.v1` gained a `series` field; old saves without it read as SRL Stock).
- The race HUD and the results screen show the series badge, and the timing tower shows it beside the league wordmark.
- **Timing tower:** the tower in the venue shows the live running order (car numbers, the player as 00 in yellow) under "GRID", "LAP n/N" or "FINISH", updated twice a second.

**Added in prompt 14 (part 2): track limits on road courses.**
- On road courses and street circuits, a **corner cut** (the whole car past the kerb on the inside of a turn for at least 5 m of lap distance) is a warning when the car comes back. Every **third warning adds 3 s** to its race time. The finishing order counts the penalty, the results show the total time with the penalty ("1:42.300 (+3 s)") and the player's warnings and penalty above their laps. Rules and constants: [tracks.md](tracks.md#road-courses-prompt-14), `shared/src/race/track-limits.ts`. Ovals have no track-limit rules (open question #54); ranked rules are open question #53. Since part 4 the HUD shows each warning as a yellow banner for 3 s ("⚠ TRACK LIMITS · WARNING 1/3", or "⚠ TRACK LIMITS · +3 S PENALTY" when the third adds the penalty) and a "Penalty" row in the timing panel once a penalty is added.

**Added in prompt 15 (part A): pit stops and the tyre-wear choice.**
- Every track has a **real pit lane** (track data, [tracks.md](tracks.md#pit-lanes-prompt-15)): a paved lane beside the front stretch, behind a pit wall cars collide with, with a speed limit and **12 boxes**, one per car (grid slot 0, pole, gets the box nearest the exit). Laps driven through the lane count like any other (the lane runs over the start/finish line).
- **Rules** (`shared/src/race/pit.ts`, pure and deterministic like the lap rules, so the server can re-run them; TODO(open-question #57): the numbers for ranked):
  - **Limiter:** from the pit-in line (where the pit wall starts) to the pit-out line just past the last box, the speed limiter holds the car at the lane's limit, whoever drives it (it cuts the throttle and brakes if the car is too fast; a car that crosses the line a little fast is down to the limit within a second). It switches off at the pit-out line.
  - **Assist into the box:** near its box (sooner the faster the car is, `assistDistance`) the car brakes in the fast lane and turns into its box in a short S, stopping straight in the box row. A car that goes past its box without stopping just drives on through the lane.
  - **Service:** stopped in the box, the service runs: **four tyres, 10 s** (`PIT_SERVICE_SECONDS.four`), or on an oval the **right-side tyres only, 6 s** (`.right`; the right side wears fastest on a left-turning oval). The player picks with **R** (gamepad right bumper; [controls.md](controls.md)); four if nothing is chosen. The tyres are changed when the time is up (`fitFreshTyres`, `fitFreshRightTyres` in `shared/src/car/tyres.ts`; the tyres not changed keep their wear).
  - The player then drives out (no assist); the stop is over when the car is back on the track at the end of the exit.
- **What a stop costs** (lane, braking, service and getting back up to speed, measured with the test driver, P2): about **22 s** for four tyres and **18 s** for the right side on the ovals, **23–24 s** on the road courses. At **High** wear a well-timed stop pays on the ovals that work the tyres (Proving Oval, Brinecliff); at **Normal** wear no stop ever pays in today's race lengths. Numbers per track: [tracks.md](tracks.md#pit-lanes-prompt-15).
- **Tyre-wear choice** (closes open question #49): the start screen has a **Tyre wear** row, **Normal (1×)** or **High (3×)** (`TYRE_WEAR_CHOICES` in `shared/src/race/config.ts`; it sets `RaceConfig.tyreWear`; the buttons read "Normal 1×" and "High 3×"). It is remembered with the other choices (`race-choices.v1` gained `tyreWear`; old saves read as Normal). Normal keeps the races as before; High makes the tyres the race: the cliff arrives mid-race on the longer races and a stop is a real choice.
- **AI pit strategy:** [ai-opponents.md](ai-opponents.md#pit-strategy-prompt-15).
- **HUD** ([design-language.md](../art-and-audio/design-language.md#pit-panel-prompt-15)): in the lane a **PIT** panel shows the limiter ("LIMITER"), the chosen service ("4 tyres · R" or "Right side · R" on an oval) and, during the service, a timer bar with the seconds left. The tyre panel refreshes when the tyres are changed. Within 600 m of the pit entry, when the most worn tyre is within 8 points of its cliff (or past it) and at least 2 laps remain, a gentle hint asks **"Box this lap?"** with the service it would get. Nothing else nags.
- **Results:** the classification has a **Stops** column (stops per car).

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
