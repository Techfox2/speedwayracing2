# Game modes

> **Status: Draft.**

| Mode | Players | Affects level/XP | Affects ranked | Milestone (draft) |
|---|---|---|---|---|
| Quick race | 1 + AI | Yes (since prompt 21) | No | M1 |
| Time trial | 1 (ghosts) | Yes (small: personal bests, since prompt 21) | No; own leaderboards (later) | M2 (built offline, prompt 21) |
| Career / season | 1 + AI | Yes | No | M3 |
| Casual online | 2–12 online | Yes | No | M4 |
| Ranked | 2–12 online | Yes | **Yes** | M5 |
| Private lobby | Friends | Reduced or none (anti-farming) | No | M4 |

## Quick race
Pick the series, the car (SRL GT), the track and the rules → race. Default mode for the first session.

**The way into a race (prompt 22).** One decision per page, each with the 3D world as its picture (how the pages look: [design-language.md](../art-and-audio/design-language.md#pages-prompt-22)):

1. **Title**: the wordmark over a race of the computer drivers on the last track, "Press any key". It shows once per visit; coming back from a race opens the main menu.
2. **Main menu**: Race, Championship, Time trial, Garage and Challenges, with one line about the focused one ("Race again: SRL Stock · Proving Oval · 3 laps", "SRL Stock: round 3 of 5 · you're 2nd", "Your best at Proving Oval: 0:23.717", "2 of 6 done").
3. **Race → Race again or New race**: only for a player who has raced before. *Race again* starts the last race at once, so the grid is **two presses** from the main menu (`race-flow.e2e.mjs` checks it).
4. **Series**: the player's three cars side by side; the focused one drives forward.
5. **Car** (SRL GT only): the four makes with bars for top speed, acceleration, braking and cornering, from the car data in `shared/src/car/gt.ts`. The makes are close, so a bar runs from the weakest make (35%) to the strongest (100%), with the exact number beside it.
6. **Track**: the real venue, its name, its map and three facts; ←/→ change the track.
7. **Race setup**: laps, opponents, difficulty and tyre wear as four steppers, and **Start race**, which is focused first.
8. **On the grid**: the track, series and distance as a title over the grid for 3.2 s, any key skips it, then the start lights.

A new player is on the grid after 5 presses from the title (any key, Race, series, track, Start race), a returning one after 3. The **time trial** uses pages 4–6. The **championship** uses page 4 to pick its series. The venue follows the track page once the player has stopped on a track for 180 ms, so stepping through the tracks never waits.

**Implemented (M1, prompt 02), solo:** a start screen with a lap choice of **3, 5 or 10** (a placeholder until open question #6 is decided; per track since prompt 08, below). Then a race on the Proving Oval with the stock car, then the results.
- **Race config** (`RaceConfig` in `shared/src/race/config.ts`): track id, lap count and car class. It is plain data, so a server can re-run the race from it.
- **Race flow** (`shared/src/race/race.ts`), counted in physics steps: a 3-2-1 countdown during which inputs are ignored, then racing with the clock running from "go", then finished once every car has finished. Each car has its own `finished` flag and coasts to a stop after its last lap. The grid is 3 m past the line, so lap 1 is a full standing-start lap and the lap times add up exactly to the total time.
- **Positions** for any number of cars (rule updated in prompt 03, below). Distance into the lap counts only up to the next gate the car still has to pass.
- **Results:** position, total time, every lap time with its validity, and the best valid lap.
- `simulateRace(config, inputs)` re-runs a whole race deterministically.
- **HUD:** lap X/N and its time, last and best lap for a few seconds after the line, speed on a dial, countdown, and a wrong-way warning. The results list every lap with the best one highlighted, and offer "Race again" and "Main menu".

**Added in prompt 03: AI opponents, drafting and contact.**
- The race setup picks **opponents: 5, 7 or 11** (`OPPONENT_COUNT_CHOICES`; default `DEFAULT_OPPONENT_COUNT` = 7) and **difficulty: Easy or Medium** (`DEFAULT_AI_DIFFICULTY` = Easy). The player starts at the **back of the grid** (`DEFAULT_PLAYER_GRID_SLOT` = −1, counted from the back). The grid is rows of two, 10 m apart, from 3 m past the line.
- `RaceConfig` gained `opponents`, `aiDifficulty`, `seed` (uint32) and `playerGridSlot`. The client picks a new random seed for every race (also for "Race again", which keeps the other settings) and shows it in the debug overlay (F3). With the same config and the same human inputs, a race is identical: `simulateRace(config, humanInputs)` takes **human inputs only** and regenerates the AI from the seed.
- **Finish rule:** the first car to complete the distance wins and the flag is out; every other car finishes the next time it crosses the line, so lapped cars finish "+1 lap" (or more). A car still running 60 s after the winner (`FINISH_GRACE_SECONDS`) is classified DNF. The race is over when every car has finished.
- **Positions:** by laps completed; on the same lap a car that has taken the flag is ahead of one still running; finished cars by finishing time; running cars by distance into the lap; DNFs last.
- **HUD:** position "P4 / 8", a compact standings list (position, driver, gap to the car ahead; L or gamepad Y hides it), and the draft on the speed dial while there is one. The rivals are the series' championship drivers (since prompt 22 in quick races too: Halloway, Brackett, …), with their own number on the roof and tail; in SRL GT each drives their own make as long as the field has one for them. The player's car carries the yellow plate with number 00.
- **Callouts (prompt 22):** a gained place with the driver just passed, the race's fastest lap (from lap 2 on), the last lap and the finish, each for 2.4 s beside the road; Enter or Ⓐ skips one. None in a time trial.
- **Results in stages (prompt 22):** the finishing place over the player's car, then the finishing order with the player's laps, in a championship round the points and standings, then the XP counting up, then a level-up if there is one. Any press goes on; the last stage has "Race again" and "Main menu" (or on to the season). A player who wants to race again at once needs three or four presses of the same key.
- **Results:** the full classification (position, car, total time or "+N laps" or DNF, best lap) with the player's row highlighted, plus the player's own lap list. If the player finishes before the others, the remaining cars race on behind the results screen ("Running") until they take the flag.
- AI behaviour and difficulty: [ai-opponents.md](ai-opponents.md). Drafting and contact: [cars.md](cars.md).

**Added in prompt 08: track select and per-track lap choices.**
- **Every track of a series** can be chosen, with its name, type, length, banking and a map drawn from the track data (`client/src/ui/track-info.ts`; the track page since prompt 22). The SRL Stock ovals come first, the Proving Oval is the practice track.
- **Lap choices follow the track** (`TrackData.laps`, read by `lapChoices(trackId)` and `defaultLapCount(trackId)`), aimed at about 1.5, 3 and 5 minutes of racing; the default is the shortest. Proving Oval 3 / 5 / 10 (default 3, unchanged), Dustvale 6 / 12 / 20, Brinecliff 3 / 6 / 10, Larkmoor 2 / 3 / 6. Picking another track resets the lap count to that track's default. `resolveRaceConfig` rejects a lap count the track doesn't offer. TODO(open-question #6): race length is still a placeholder.
- **The choices are remembered once a race has started** (series, make, track, laps, opponents, difficulty, graphics) in local storage under `race-choices.v1` (`client/src/ui/race-choices.ts`). Every saved value is checked, and anything unknown or invalid falls back to its default on its own. If storage is missing or throws (private mode, a desktop build without it), the game keeps the choices in memory for the session and carries on.
**Added in prompt 10: series choice.**
- **The series comes first**: it picks the car class (same id), and only the tracks that host it can be chosen, with that series' laps for the track ([tracks.md](tracks.md#which-series-each-track-hosts-prompt-10)). Names and badges come from `SERIES` in `shared/src/league.ts`.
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
- **Tyre-wear choice** (closes open question #49): the race setup has **Tyre wear**, **Normal (1×)** or **High (3×)** (`TYRE_WEAR_CHOICES` in `shared/src/race/config.ts`; it sets `RaceConfig.tyreWear`; shown as "Normal 1×" and "High 3×"). It is remembered with the other choices (`race-choices.v1` gained `tyreWear`; old saves read as Normal). Normal keeps the races as before; High makes the tyres the race: the cliff arrives mid-race on the longer races and a stop is a real choice.
- **AI pit strategy:** [ai-opponents.md](ai-opponents.md#pit-strategy-prompt-15).
- **HUD** ([design-language.md](../art-and-audio/design-language.md#pit-panel-prompt-15)): in the lane a **PIT** panel shows the limiter ("LIMITER"), the chosen service ("4 tyres · R" or "Right side · R" on an oval) and, during the service, a timer bar with the seconds left. The tyre panel refreshes when the tyres are changed. Within 600 m of the pit entry, when the most worn tyre is within 8 points of its cliff (or past it) and at least 2 laps remain, a gentle hint asks **"Box this lap?"** with the service it would get. Nothing else nags.
- **Results:** the classification has a **Stops** column (stops per car).

**Added in prompt 17 (part C): SRL GT and the make choice.**
- The series row has a third card, **SRL GT** (`SERIES.gt` in `shared/src/league.ts`, badge `assets/export/ui/srl-gt-badge.svg`). Its car class is `gt` ([cars.md](cars.md#the-gt-class-srl-gt-prompt-17)); it races on the Proving Oval, Brinecliff Speedway, Fernhallow Park, Port Vellamy and Copperbeck Ridge (part D), with its own lap choices per track (`TrackData.gtLaps`, [tracks.md](tracks.md#which-series-each-track-hosts-prompt-10)).
- **Choosing a make:** the car page (prompt 22; a row on the start screen before) shows the four makes side by side with their mark, name and one line on their strengths (`GT_MAKES[make].strengths`: "Stable at speed", "Fast mid-corner", "Best traction", "Agile and quick"). The choice is remembered with the others (`race-choices.v1` has `make`; old saves and unknown makes read as CFT Racing, `DEFAULT_PLAYER_MAKE`) and kept while another series is chosen.
- **A GT grid is mixed** (`gtGridMakes` in `shared/src/race/config.ts`, `RaceConfig.makes`): the player's make in the player's slot, and the AI cars spread over all four makes, two cars of a make in a row (so Easy and Medium AI, which alternate, get the same makes), starting from a make the race seed picks. Every car drives its own make's parameters (`carParamsFor`): its own grip, power, brakes, size, draft and contact. In a quick race the first AI car of each make runs that make's works livery ([design-language.md](../art-and-audio/design-language.md#srl-gt-liveries-prompt-17)).
- **Make marks beside each driver:** in SRL GT the HUD standings, the results table, the championship standings and the venue's timing tower show each car's make mark next to its name or number (`StandingRow.make`, `ClassificationRow.make`, `TowerRows.makes`).
- Pit lanes work for the GT cars as for the others (P2–P6 for SRL GT in `shared/src/testing/pit-stops-gt.test.ts`): a four-tyre stop costs 22–24 s, the right side 4 s less on an oval. At High wear a stop pays in the Proving Oval's 14-lap race (by about 7 s after lap 6 or 7); the GT road-course races (5 laps at Fernhallow, 4 at Port Vellamy) are short enough to run on one set even at High wear, and at Normal wear no GT race needs a stop.

## Time trial
Solo laps against the clock and optional ghost replays. Per-track leaderboards; weekly featured track (see ideas inbox). Lap times are validated on the server (see [anti-cheat.md](../systems/anti-cheat.md)).

**Built offline (prompt 21 part D).** Leaderboards and the featured track need accounts and a server (M4, M5) and are not built; everything below is local.

- **The mode:** **Time trial** on the main menu, then the series, (in SRL GT) make and track pages. It remembers its own choices (`time-trial-choices.v1`), so "Race again" stays the last race; laps, opponents, difficulty and tyre wear do not apply. Every track, series and make is open, as in a quick race.
- **The race behind it** (`timeTrialConfig` in `shared/src/race/time-trial.ts`): an ordinary race with one car and no AI, no tyre wear, a fixed seed, and as many laps as the track's longest quick race in that series. The pit lane and every race rule work as in a quick race; the session ends at the flag, or at any time from the pause menu (**End time trial**), and shows the results: every lap (a cut lap marked not counted), the best, and the XP.
- **Lap timer and splits:** the HUD's position line reads "Time trial"; the lap line shows the lap being driven; the best line shows the personal best; a **Ghost** line shows the gap to the ghost at the latest checkpoint gate (green ahead, red behind). After each lap a short message: "New personal best", the gap to it ("+0.412 s") or "Lap not counted".
- **Track limits:** a lap counts only if every checkpoint was passed in order and no track-limit warning was given during it (`timeTrialLapValid`). There are no time penalties in a time trial: a cut lap simply does not count.
- **The ghost** of the best lap is drawn as a translucent car (`GHOST` in `client/src/theme/tokens.ts`; no outline, no shadow, no collisions) at the same time into its lap as the player. It is stored as **inputs, not positions**: the car's state at the line and each step's steering, throttle and brake, which the deterministic simulation replays. To make that exact, a time trial quantises the inputs to a byte each (steering in 1/127, pedals in 1/255 steps) before they reach the physics. The first counted lap from the grid starts at the green light, so its ghost starts on the grid too.
- **Outdated ghosts:** a saved ghost is replayed once when the time trial starts. If its replay no longer ends the lap on the same step with the same car state (hash), it was driven with other physics or on a changed track: it is marked **Outdated** on the HUD, not drawn, and the next counted lap replaces it. Its personal best stays.
- **Storage:** one ghost per track, series and (in SRL GT) make, under `ghost.<track>.<series>[.<make>]` (`ghostKey`), as JSON with the inputs run-length coded per channel and base64'd. Measured with the bench driver: Proving Oval stock 2.1 KB, Larkmoor open 2.8 KB, Copperbeck open 9.3 KB, Fernhallow GT 10.1 KB, Port Vellamy GT 11.5 KB (about 0.6 KB of each is the start state). All 60-odd combinations together stay well under the browser's 5 MB.
- **Personal bests** (`shared/src/progress/personal-bests.ts`) are kept in the profile (version 4), per track, series and make, with the day they were set. The track page shows "Your best 1:02.345" for the chosen series (and make) on the way into a time trial. A new personal best pays **+50 XP** once per track per day ([leveling.md](../systems/leveling.md)); that is the only XP a time trial gives besides its challenges (no finishing XP, so lapping alone is no XP farm).
- **Challenges:** "Set a time-trial personal best" (daily) and "Set 3 time-trial personal bests" (weekly) joined the pool.

## Career / season
A series of races against AI with points standings, ending in a championship. Gives a structured single-player path and unlocks. The first piece is the championship below (prompt 16); unlocks and XP come later (see [progression.md](../systems/progression.md#championship-and-progression-later)).

## Championship (prompt 16)

One season per series against the same eleven AI drivers, offline. **Championship** on the main menu asks for the series first (each with where its season stands). The rules are pure functions in `shared/src/championship/` with tests; the client only shows them and saves the season.

**Calendars** (data, `CALENDARS` in `shared/src/championship/season.ts`). Each round is about 6–10 minutes for the winner (open question #6), measured with the bench driver at Medium (CH2):

| Round | SRL Stock | Laps | Winner (min) | SRL Open | Laps | Winner (min) |
|---|---|---|---|---|---|---|
| 1 | Proving Oval | 20 | 8.4 | Brinecliff Speedway | 16 | 7.6 |
| 2 | Dustvale Bowl | 32 | 7.9 | Larkmoor Superspeedway | 10 | 7.8 |
| 3 | Brinecliff Speedway | 15 | 8.5 | Fernhallow Park | 6 | 6.2 |
| 4 | Larkmoor Superspeedway | 9 | 8.0 | Port Vellamy | 7 | 7.6 |
| 5 | Fernhallow Park | 7 | 8.3 | Proving Oval | 18 | 6.3 |

(Winner times: CH2's season at Medium, seed 2026.) One set of tyres lasts every round at Normal wear, so no round needs a pit stop: the open car at first had 8 laps of Fernhallow and 24 of the Proving Oval, and past the tyre cliff the bench driver lost so much time that it missed the flag in Fernhallow. A stop is still allowed in any round. On the Proving Oval and Brinecliff the stock car's laps still slow by 2–5 s by the end on one set.

**SRL GT** (prompt 17 part C; Copperbeck Ridge, its home track, joined as round 3 in part D):

| Round | SRL GT | Laps | Winner (min) | Winner's make |
|---|---|---|---|---|
| 1 | Fernhallow Park | 7 | 7.7 | CFT Racing |
| 2 | Port Vellamy | 6 | 7.0 | CFT Racing |
| 3 | Copperbeck Ridge | 7 | 8.2 | Brennvik |
| 4 | Brinecliff Speedway | 12 | 6.1 | Ilvane |
| 5 | Proving Oval | 14 | 5.2 | Ilvane |

(CH2's GT season at Medium, seed 2026, the player in an Ostvald; the makes' table ended CFT Racing 249, Ostvald 189, Brennvik 181, Ilvane 166.) The GT ovals are shorter than the other series' rounds: the GT car's outside front (on the mid- and rear-engined makes, its rears) reaches the tyre cliff in about 12–14 laps there at Normal wear, so a longer round would need a stop the other series' rounds do not. Brinecliff's 12 laps are longer than its longest quick race (10); the Proving Oval's 14 laps equal its longest quick race. Every make but Ostvald won a round; CFT Racing leading the makes' table is open question #63 (balance) and #65 (AI in mixed fields).

**SRL GT seasons.** Before a season starts the hub shows **Your make** under the calendar (the four makes with their marks; the last race's make is chosen first); the player races that make all season (`Season.playerMake`, saved with the season; a GT save without a valid make is rejected). The eleven GT drivers (`CHAMPIONSHIP_DRIVERS.gt`, made-up names checked against the other series) each race one make all season, at least two per make; the first driver of each make races that make's works livery. Once the season runs, the hub shows a **makes' table** under the calendar (`makeStandings`: points per make, the sum of its drivers' points, the player's included).

A round's length is the calendar's own, not one of the quick-race lap choices. Tyre wear is Normal (the quick race's default); no qualifying, no damage, no refuelling.

**The field.** The player (car 00, the player's livery) and eleven AI drivers with made-up names and their own car numbers and palette liveries (`CHAMPIONSHIP_DRIVERS`; each name was checked not to be a real racing driver's). Each driver's pace difference (prompt 16 part B: grip-limit closeness and braking lateness, never extra grip, power or speed) comes from the season's seed, so a driver is as quick in round 5 as in round 1. The AI difficulty is chosen when the season starts and holds all season.

**Points** (`POINTS_BY_POSITION`, our own table): 30, 24, 20, 17, 15, 13, 11, 9, 7, 5, 3, 1 for 1st to 12th; a DNF scores nothing. The gaps shrink down the order, so a win is worth chasing and a bad round is not the end of a season. **Fastest lap:** +2 for the car with the round's fastest lap, if it finished (on by default, `Season.fastestLapRule`); equal laps go to whoever set it first, then the better finisher.

**Tie-breaks** (equal points): more wins, then more 2nds, 3rds and so on (countback); then the better result in the latest round both raced (a DNF behind every finisher); then car-number order (the order of the entrants list), so the standings never depend on chance.

**Grid** (open question #26 for championships). Round 1: the AI drivers in car-number order with the player at the back, as in a quick race. After that the current standings, leader on pole. Straight, not reversed: a reversed grid would hand a better start to a bad round, and the standings should never reward that; a leader starting at the front of a 12-car field still has to race to keep it.

**Flow.** Main menu → Championship → the series → the season hub (five round posters, the standings around the player with the full table one press away; the difficulty and **Start season** when there is no season, else **Race round N** and **New season**) → the race → the round result in stages (your place, the order with the fastest lap marked, the points each car gained with the new standings, the XP) → back to the hub, or after the last round the final standings (the champion, the standings, the player's season: position, points, wins, podiums, best finish, fastest laps). After the player takes the flag the rest of the field races on (fast, behind the HUD) to the flag, because the result needs every position.

**Saving.** One season per series under a neutral key (`championship.stock.v1`, `championship.open.v1`, `championship.gt.v1`) through the platform's storage, saved after every round (CH3: resume after any round). If the browser forgets (private mode, blocked storage) the season runs for the session and is gone on a reload, never an error; a broken save counts as no season. **New season** asks first when a season exists ("Keep my season" is the default).

### Retiring from a round (prompt 18 part C)

Open question #61 (a round could only be raced to the flag) is answered with **Retire**: in a championship round the pause menu has a Retire item while the player is still racing, behind one question ("Retire from this round? You score no points.", Keep racing is the default). Retiring is a **DNF**: no points (not the fastest-lap point either), last in the round's result, and in the tie-breaks a DNF ranks behind every finisher, as for a car still running when the grace time ran out. The car leaves the track at once and is parked at rest in its own pit box for the rest of the round (`retireCar` in `shared/src/race/race.ts`: its pit service never ends), so the field never meets it; then the rest of the field races on (fast) to the flag as after a finish, and the round is recorded and saved like any other.

Why a DNF rather than "restart the round": a restart would let a player retry a bad round until it went well, which the season's fixed seed and its straight grid try not to reward; a DNF keeps every round counting. A restart is not needed to get unstuck either: reverse gets a stuck car going again, and Retire is the way out of a round the player does not want to finish. A quick race has no Retire (it records nothing; a reload leaves it).

Not in the championship (on purpose): ranked, online, qualifying. Since prompt 21 rounds give XP (a round finished gives the race XP plus +50; the season's end a bonus by final position; [leveling.md](../systems/leveling.md#xp-table-built)); a retired round gives nothing.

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
- Career length and structure. (Prompt 16: a championship is one five-round season per series; a longer career is still open.)
- Split-screen local multiplayer on PC?
