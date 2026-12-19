# Leveling system

> **Status: Built (prompt 21 part A), offline.** The rules are pure functions in [`shared/src/progress/`](../../shared/src/progress/) (`xp.ts`, `race-tally.ts`, `award.ts`, `profile.ts`) with tests; every number is one constant table, `XP_RULES` and `LEVEL_CURVE` in `xp.ts`. The client keeps the profile locally (see [accounts-and-saves.md](accounts-and-saves.md#the-local-profile-prompt-21)). Numbers are tuned after playtests by changing that table and this page together.

## Purpose

Level rewards **time played and effort**. It always goes up, gives a steady stream of cosmetic unlocks, and gives every race value — win or lose. It is **not** a measure of skill and has **no effect on ranked rating, matchmaking, physics or AI** (see [Separation from ranked](#separation-from-ranked-rating)).

## Decisions (prompt 21, owner's prompt)

- **Level cap 50, with prestige up to 10 ranks** (answers open question #11).
- **No purchasable XP boosts**: the game is free with no purchases, and pillar 3 rules out pay-to-progress (answers #10 for now).
- **Nothing that is playable today is locked.** Every series, track, car, make, mode and difficulty stays available from level 1. Levels unlock **cosmetics and recognition only** (the [unlock table](#unlocks-per-level) replaces the old draft that locked tracks and classes).
- **Rules live in `shared/`** so a future server can recompute XP from validated race results; today the client stores the result locally.

## XP table (built)

All from `XP_RULES` in [`shared/src/progress/xp.ts`](../../shared/src/progress/xp.ts). "Race sources" scale with the race's length and the AI difficulty; bonuses do not.

| Source | XP | Notes |
|---|---|---|
| Finish a race | **50 per minute raced** (from "go" to the flag), at most 12 minutes (600) | Per minute, so a short race earns little; the cap stops very long races from paying more per race |
| Finishing position | **0 to 150**: 150 × (cars beaten ÷ (cars − 1)) | Winner 150, last place 0 (the finish XP still counts) |
| Clean race | **+25** | No contact with another car and no track-limit warning (wall brushes do not count against it) |
| Overtakes and laps led | **+5 each, together at most +50** | An overtake is moving from behind a car to ahead of it in the race order; each car counts **once** per race (pass, re-pass, pass again = 1). A lap led is a lap completed in first place |
| Fastest lap of the race | **+25** | The race's fastest valid lap among all cars |
| Length scaling | × min(1, minutes ÷ 4) on position, clean, racecraft and fastest lap | A 1-minute race earns a quarter of them; 4 minutes or more the full amount |
| AI difficulty | **Easy × 1, Medium × 1.1** on the race sources | Shown as its own line ("Medium AI · +10%") |
| First win of the day | **+300** | Once per local calendar day; a clock set back to a rewarded day never rewards it again |
| Championship round | **+50** per round finished, on top of the race XP | A retired round (DNF) gives nothing |
| Championship season end | **Champion +1000, 2nd +750, 3rd +500, any other position +250** | Given with the last round's XP |
| Time-trial personal best | **+50** | Once per track per day (prompt 21 part D) |
| Daily challenge | **+400** each (3 a day) | Prompt 21 part C |
| Weekly challenge | **+1500** each (3 a week) | Prompt 21 part C |
| DNF, retired race | **0** | Nothing at all for a race not finished |
| Car barely moved | **0** | Fewer than half the race's laps completed (e.g. finished several laps down after sitting still) |
| Very short races (under 2 minutes) | Daily soft cap: after **2000 XP** from them in a day, each gives **half** | Shown as a minus line ("Short races today") |

Examples (Easy, 8 cars): a 4-minute race mid-pack (P4), clean, 4 overtakes: 200 + 86 + 25 + 20 = **331 XP**. A 1.3-minute 3-lap Proving Oval race in 2nd of 6: about **120 XP**. A 7.5-minute championship round in 3rd of 12, clean, 5 overtakes, Medium: 375 + 123 + 25 + 25, +10% for Medium, +50 for the round: about **650 XP**.

What a race counts (overtakes, laps led, distance) comes from `updateRaceTally`, which only reads the race states step by step, so a server re-running a race from its inputs (`simulateRace`) counts the same; a test checks that the tally never changes the race.

## XP curve (built)

"XP needed to go from level L to level L+1": **min(1000 + 150 × (L − 1), 5000)**, the rising-then-flat curve (`xpToNext`, `LEVEL_CURVE`). Level 1→2 needs 1000 XP; each level needs 150 more until level 28, then a flat 5000.

| Level | XP to next | Cumulative XP to reach it |
|---|---|---|
| 1 | 1,000 | 0 |
| 2 | 1,150 | 1,000 |
| 5 | 1,600 | 4,900 |
| 10 | 2,350 | 14,400 |
| 20 | 3,850 | 44,650 |
| 28 | 5,000 | 79,650 |
| 50 (cap) | — | **189,650** |

### Options compared (kept from the draft)

| Option | Formula (plain maths) | Feel | Problem |
|---|---|---|---|
| Linear (flat) | XP_next(L) = 1000 | Same pace forever | Early levels too slow to hook new players; late levels feel cheap |
| Exponential | XP_next(L) = 1000 × 1.1^(L−1) | Fast start, very slow end | Late levels become a wall |
| Polynomial | XP_next(L) = 1000 × L^1.5 | Steady slowdown | Keeps growing; hard to predict hours to cap |
| **Rising then flat (built)** | min(1000 + 150 × (L − 1), 5000) | Fast early, then a stable pace | Needs the cosmetic unlocks to keep late levels interesting |

### Hours to level 50 (from today's race lengths)

Measured race lengths ([game-modes.md](../game-design/game-modes.md)): quick races are about 1.2–5.4 minutes (the middle lap choice about 3 minutes), championship rounds 5–8.5 minutes for the winner.

| How someone plays | XP per hour of racing (with ~1 min of menus per race) | Hours to level 50 |
|---|---|---|
| Middle-length quick races (≈3 min), mid-pack at Easy, half of them clean, a few overtakes | ≈ 3,500 | ≈ 54 |
| Championship rounds (≈7.5 min), mid-pack at Medium | ≈ 4,100 | ≈ 46 |
| An hour a day of either, plus the 3 daily challenges, the first win of the day and the weekly challenges | ≈ 5,500–6,000 per hour-day | **≈ 32–35** |
| The shortest races only (≈1.2 min) | ≈ 2,000–2,600 (the length scaling, then the soft cap) | ≈ 75–95 |

So **about 46–54 hours of racing alone, or about 32–35 hours for someone who plays an hour a day and does the challenges**, close to the draft's 30–35. The first level-ups come in the first session (level 2 after 3–8 races), level 10 after about 4–5 hours.

## Level cap and prestige (built)

- **Level cap: 50** (`LEVEL_CURVE.cap`; can be raised in a content update). XP past the cap keeps counting (shown as "Level cap" on the card) and in the lifetime total; there are no "overflow crates" (there are no credits or crates).
- **Prestige** (`prestige()` in `profile.ts`): at level 50 a player may prestige: the run's XP goes back to 0 (level 1), the prestige rank goes up by one (up to **10**), and **everything unlocked stays**. The prestige rank shows as a badge ("P3") on the player card; prestige ranks unlock their own exclusive cosmetics. Prestige is purely cosmetic and never affects matchmaking or anything else.
- The lifetime XP (every point ever earned) never goes down.

## Unlocks per level

**Cosmetics and recognition only** (prompt 21): paints, livery patterns, number styles, helmet designs, decals, player-card titles and badges. Nothing that is playable today is ever locked: every series, track, car, make, mode and difficulty is open from level 1. The full table comes with the garage (prompt 21 part B). It replaces the old draft table, which locked the time trial, tracks, classes and career mode behind levels.

## XP boosts

| Boost | Source | Allowed? |
|---|---|---|
| First win of the day | Free, daily | **Built** (+300) |
| Weekend double-XP events | Live ops | Later (needs a server) |
| Party bonus (racing with friends) | +10% | Later (online) |
| Purchasable XP boosts | Real money | **No** (prompt 21: the game has no purchases; pillar 3). Open question #10 is answered for now |

## Separation from ranked rating

| | Level | Ranked rating |
|---|---|---|
| What it measures | Time and effort | Skill |
| Can go down? | Never | Yes |
| Affected by purchases/boosts? | Free daily bonuses only (no purchases) | Never |
| Used for matchmaking? | No (only casual "new player" protection) | Yes |

**Why keep them separate:**
- Matchmaking by level would put grinders against pros and frustrate both.
- Level gives everyone progress; rank gives competitive players an honest measure.
- XP boosts or events can be generous without breaking competitive fairness.

The only connection: ranked unlocks at level 10. See [ranked.md](ranked.md#level-vs-rank).

## Anti-abuse (built, local today)

The rules are in `shared/` even though the profile is local, so a server can apply the same ones:

- **Per-minute scaling** of the finish XP and **length scaling** of the race bonuses (`lengthFactor`): many short races earn no more per minute than long ones.
- **Caps per source**: overtakes and laps led together at most +50, each car overtaken counts once; finish XP at most 12 minutes' worth.
- **No XP if the car barely moved**: fewer than half the race's laps completed, and none for a DNF or retired race.
- **Daily soft cap on very short races**: races under 2 minutes give half their XP once the day's XP from them passes 2000.
- **Once-per-day rules keep the days they rewarded** (the last 31), so setting the clock back never gives the first win (or a challenge, part C) twice.
- Later, on a server: XP is calculated from validated race results with the same formulas ([anti-cheat.md](anti-cheat.md)); AFK detection by the distance driven (`RaceTally.distance`).

## Open questions

- ~~Level cap 50, or higher? Prestige: yes/no?~~ 50 with 10 prestige ranks (prompt 21, #11).
- ~~Can XP boosts be bought?~~ No (prompt 21, #10).
- Do guests earn XP (kept locally, merged on account creation)? (see [accounts-and-saves.md](accounts-and-saves.md))
- Ranked XP bonus: yes/no?
- Exact XP per race — tune after playtests.
