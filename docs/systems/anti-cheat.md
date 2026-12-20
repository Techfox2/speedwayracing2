# Anti-cheat

> **Status: Draft.** Core rule: **never trust the client for results.**

## Threats

| Threat | Example | Affects |
|---|---|---|
| Result tampering | Sending a fake finishing position or lap time | Ranked, XP, leaderboards |
| Speed / physics hacks | Editing car stats or physics in memory | Ranked, time trials |
| Packet manipulation | Sending impossible inputs/positions | Online races |
| Track cutting | Driving across the infield | Lap times |
| Bots / automation | Scripts grinding XP | Economy, leaderboards |
| Account abuse | Smurfing, boosting, win trading | Ranked (see [ranked.md](ranked.md)) |

## Layers of defence – Draft

```mermaid
flowchart LR
    I[Client inputs / results] --> V1[Schema & rate checks]
    V1 --> V2[Physics plausibility checks with shared rules]
    V2 --> V3[Server simulation or replay re-sim]
    V3 --> V4[Statistical outlier detection]
    V4 --> OK[Accept: award XP / rating]
    V2 -->|fail| X[Reject, flag]
    V3 -->|fail| X
    V4 -->|suspicious| Q[Review queue]
```

1. **Server authority.** In ranked, the server simulates or decides the race (see [multiplayer.md](multiplayer.md)).
2. **Shared rules.** Physics constants, max speeds, checkpoint order and lap validity live in `shared/` and the server checks results against them.
3. **Checkpoints/sectors.** Laps count only if all checkpoints are crossed in order within plausible times. *Implemented (prompt 02)* in `shared/src/race/laps.ts`, the gate order part: infield cuts, skipped gates and reversing over the line do not count; plausible sector times come later. See [tracks.md](../game-design/tracks.md#track-data).
4. **Replay validation.** Time-trial records upload an input replay; the server re-simulates it before the time appears on a leaderboard. *Prepared (prompt 02):* `simulateRace(config, inputs)` in `shared/` re-runs a whole race (countdown, laps, results) from its config and per-step inputs. The client's race state is built only from the same pure functions, so a server can recompute the results instead of trusting them.
5. **Outlier detection.** Flag sudden skill jumps, impossible sector times, abnormal win rates.
6. **Rate limits.** Limit result submissions and XP per hour.

The end-to-end test hook (a scripted driver, `client/src/e2e/`) is only compiled into the `--mode e2e` build and is absent from the production build, so it is not a ready-made bot in the shipped client.

**What the server will recheck for XP (prompt 21).** Today XP is computed and stored on the player's computer, so a local profile can be edited; that only fools the player, because nothing local feeds a rating, a leaderboard or anyone else. When accounts come, the server recomputes XP from validated results with the same pure functions: the race is re-run from its config and inputs (`simulateRace`), the tally (`updateRaceTally`: overtakes, laps led, distance) and the XP (`playerRace`, `raceXp`) are recomputed, and the daily rules (first win, the short-race soft cap, challenges, personal bests once per track per day) are applied with the server's own clock. The challenges are picked from the date alone (`challengesFor`) and their progress follows from each validated race (`recordChallenges`, part C), so the server can recompute them too. A time-trial lap (part D) is already stored the way a server will want it: as its start state and quantised inputs (the ghost, `shared/src/race/time-trial.ts`), which `replayGhost` re-runs with `stepRace` to the same lap time and final car hash, so a claimed personal best can be checked by replaying it; a replay that does not end the lap the same way is refused, which is also how older-physics ghosts are spotted. (The replay checks the lap, not whether a person drove it; a bot detector is later work.) Cosmetic unlocks need no record of their own: the server derives them from the level and prestige rank it holds (`isUnlocked` in `shared/src/progress/cosmetics.ts`) and draws anything else in the default. A guest profile uploaded on account creation is a claim, capped and checked as in [accounts-and-saves.md](accounts-and-saves.md#the-local-profile-prompt-21).

Client-side anti-tamper (obfuscation, integrity checks) is a small extra, never the main defence — the browser client can always be modified.

## Reporting and review

- In-game report button after a race (reason + automatic replay attachment).
- Review queue for flagged races (admin tool, later in `tools/`).
- Penalties: invalidate result → warning → season ranked ban → account ban. Affected players' rating changes can be reversed.

## Open questions

- Full server simulation for ranked from day one, or validation first?
- Floating-point approach for replay re-simulation (physics itself is our own code in `shared/`, see [ADR 0003](../decisions/0003-custom-physics-in-shared.md)).
- Who reviews reports (owner, moderators, automated only)?
