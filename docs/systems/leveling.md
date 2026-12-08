# Leveling system

> **Status: Draft.** Numbers are starting points; final values go into a balancing sheet in [`tools/`](../../tools/README.md) and then into constants in `shared/`.

## Purpose

Level rewards **time played and effort**. It always goes up, gives a steady stream of unlocks, and gives every race value — win or lose. It is **not** a measure of skill and has **no effect on ranked rating** (see [Separation from ranked](#separation-from-ranked-rating)).

## XP sources – Draft

| Source | XP (draft) | Notes |
|---|---|---|
| Finish a race | 200 base, scaled by race length | Scaled per minute raced so short races can't be farmed |
| Finishing position | +0 to +150 | Linear by position; last place still gets the base |
| Clean race (no major contact) | +25 | Encourages clean racing |
| Overtakes / laps led | +5 each, capped at +50 | Rewards racing, capped to stop farming |
| Personal best (time trial) | +50 | Once per track per day |
| First win of the day | +300 | Daily return reason |
| Daily challenge | +400 | 3 per day |
| Weekly challenge | +1500 | 3 per week |
| Ranked race | Same as casual (+10% bonus maybe) | Never depends on rating change |
| DNF / quit | 0 | Quitting gives nothing |

Average race (≈4 min, mid-pack, clean): **~350–450 XP**.

## XP curve

The curve is "XP needed to go from level L to level L+1".

### Options compared

| Option | Formula (plain maths) | Feel | Problem |
|---|---|---|---|
| **Linear (flat)** | XP_next(L) = 1000 | Same pace forever | Early levels too slow to hook new players; late levels feel cheap |
| **Exponential** | XP_next(L) = 1000 × 1.1^(L−1) | Fast start, very slow end | Late levels become a wall (level 50 needs ~100× level 1) |
| **Polynomial** | XP_next(L) = 1000 × L^1.5 | Steady slowdown | Still keeps growing; hard to predict hours to cap |
| **Rising then flat (recommended)** | XP_next(L) = min(1000 + 150 × (L − 1), 5000) | Fast early, then a stable pace | Needs other rewards to keep late levels interesting |

### Recommendation – Draft: **rising-then-flat curve**

- Levels 1→2 need 1000 XP (~2–3 races): the first level-ups come in the first session.
- Each level needs 150 XP more than the last until level 28, then a **flat 5000 XP** (~12 races) per level.
- **Why:** quick early hooks (good for browser players who decide in minutes), a predictable late pace (players can see "about 1 hour per level"), and no exponential wall.
- Total to level 50 ≈ 190,000 XP ≈ 470 average races ≈ **30–35 hours** of play.

| Level | XP to next | Races (≈400 XP) | Cumulative XP (approx.) |
|---|---|---|---|
| 1 | 1,000 | 2.5 | 0 |
| 5 | 1,600 | 4 | 4,900 |
| 10 | 2,350 | 6 | 14,400 |
| 20 | 3,850 | 10 | 44,650 |
| 28+ | 5,000 | 12.5 | ~79,650 at L28 |
| 50 (cap) | — | — | ~189,650 |

## Level cap and prestige – Draft

- **Level cap: 50** at launch (can be raised in content updates).
- **Prestige (optional):** at 50, players may prestige: level goes back to 1, they keep all unlocks and get a prestige badge/frame. Up to 10 prestige ranks.
- Players who don't prestige keep earning "overflow" rewards: every 5000 XP after cap gives a credits/cosmetic crate.
- Prestige is purely cosmetic and never affects matchmaking.

## Unlocks per level – Draft

| Level | Unlock |
|---|---|
| 2 | First paint colours, time trial mode |
| 3 | Second track |
| 5 | Stock class car, garage upgrades |
| 8 | Career mode |
| 10 | **Ranked access** (with an account), online casual if not earlier |
| 12, 15, 20… | New cars, liveries, decals, horns |
| 25 | Super class |
| Every 5 levels | Credits bonus + cosmetic |
| 50 | Prestige option, exclusive "max level" cosmetic |

Rules: every level gives *something* (even small); no gameplay mode that new players need is locked behind more than ~1 hour.

## XP boosts – Draft

| Boost | Source | Allowed? |
|---|---|---|
| First win of the day | Free, daily | Yes |
| Weekend double-XP events | Live ops | Yes |
| Party bonus (racing with friends) | +10% | Yes |
| Purchasable XP boosts | Real money | **Open question** — risks a pay-to-progress feel; never affects ranked either way |

## Separation from ranked rating

| | Level | Ranked rating |
|---|---|---|
| What it measures | Time and effort | Skill |
| Can go down? | Never | Yes |
| Affected by purchases/boosts? | Possibly boosts | Never |
| Used for matchmaking? | No (only casual "new player" protection) | Yes |

**Why keep them separate:**
- Matchmaking by level would put grinders against pros and frustrate both.
- Level gives everyone progress; rank gives competitive players an honest measure.
- XP boosts or events can be generous without breaking competitive fairness.

The only connection: ranked unlocks at level 10. See [ranked.md](ranked.md#level-vs-rank).

## Anti-abuse

- XP is calculated on the **server** from validated race results, using the same formulas in `shared/`.
- Daily soft cap on XP from AI-only and private-lobby races.
- AFK detection: no XP if the car didn't move/participate.

## Open questions

- Level cap 50, or higher? Prestige: yes/no?
- Can XP boosts be bought?
- Do guests earn XP (kept locally, merged on account creation)? (see [accounts-and-saves.md](accounts-and-saves.md))
- Ranked XP bonus: yes/no?
- Exact XP per race — tune after playtests.
