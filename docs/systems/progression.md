# Progression

> **Status: Draft; the level track is built (prompt 21).** How the separate reward systems fit together without overlapping.

**Built so far (prompt 21, offline):** XP and levels with prestige ([leveling.md](leveling.md)), stored in the local profile. The garage (part B) shows what the levels unlock: paints, livery patterns, number styles, helmets, sponsor decals, titles and badges, one at every level ([leveling.md](leveling.md#unlocks-per-level)). There are **no credits, no purchases and no currency** yet ([economy.md](../game-design/economy.md)); levels unlock cosmetics only and never lock anything playable.

## The four progress tracks

```mermaid
flowchart TB
    R[Every race] --> XP[XP → Level]
    R --> CR[Credits]
    R -->|ranked only| SR[Skill rating → Tier]
    R -->|challenges| CH[Daily / weekly / season challenges]
    XP --> UL[Unlocks: cars, modes, cosmetics]
    CR --> UP["Upgrades (non-ranked) and cosmetics"]
    SR --> SRW["Season rewards (cosmetic, by peak tier)"]
    CH --> CR
    CH --> XP
    CH --> ST[Season tokens → season cosmetics]
```

| Track | Measures | Gives | Doc |
|---|---|---|---|
| Level | Time and effort | Unlocks of cars, modes, cosmetics | [leveling.md](leveling.md) |
| Garage (credits) | What you chose to spend on | Upgrades for non-ranked, cosmetics | [economy.md](../game-design/economy.md), [cars.md](../game-design/cars.md) |
| Ranked tier | Skill | Season-exclusive cosmetics, titles | [ranked.md](ranked.md) |
| Challenges | Variety of play | XP, credits, season tokens | this doc |

## Rules – Draft

1. **Every race moves at least one track** (always XP; credits for finishing).
2. **Only skill moves rank.** Level, credits and purchases never affect rating.
3. **Ranked uses spec cars**, so garage upgrades can't help in ranked.
4. **Exclusive rewards stay exclusive:** ranked season rewards can't be bought or earned another way.
5. **Unlock cars by level, accelerate with credits** (draft) — players can buy a car early with credits but never with real money (open question).

## Challenges

**Daily and weekly challenges are built (prompt 21 part C):** three a day (+400 XP each) and three a week (+1500 XP each), picked by the date, every one doable against Easy AI; the pool and the rules are in [leveling.md](leveling.md#daily-and-weekly-challenges-built-prompt-21-part-c). They give XP only (no currencies exist), and there is no reroll yet. Season challenges stay a draft (with ranked seasons, M5). The draft:

| Type | Count | Example | Reward |
|---|---|---|---|
| Daily | 3 | "Finish 3 races on a short track" | XP + credits |
| Weekly | 3 | "Gain 10 positions by drafting" | More XP + credits |
| Season | ~10 | "Win a ranked race on every track" | Season tokens / cosmetics |

One free reroll per day. Challenges should push variety, not grinding a single mode.

## Championship and progression (later)

The offline championship (prompt 16, [game-modes.md](../game-design/game-modes.md#championship-prompt-16)) never touches ranked. **Since prompt 21 it gives XP** (built as below): every round finished gives the race XP plus +50, and the season's end gives +1000 / +750 / +500 for the top three and +250 for any other position ([leveling.md](leveling.md#xp-table-built)). Season cosmetics are still a draft:

- **XP per round, as a quick race (built):** for time raced and the finish, by the same shared XP rules as any offline race (level = time and effort). The championship's points and standings never feed XP or level directly, and nothing in the championship ever feeds rank (rule 2).
- **A season reward on completion (built as XP; a season badge is a draft):** finishing a season (any position) could give a cosmetic (e.g. a season badge on the car); winning it a second cosmetic. Cosmetic only, so a season is never needed to be competitive.
- **Unlocks:** later seasons or harder AI could unlock by level, not by championship results, so a weak driver is never locked out of content.
- **Server checks:** offline results are not trusted (CLAUDE.md). Any XP or reward from a championship round would be re-checked on the server like any other offline race (inputs and seed replayed with the shared rules), so the season format keeps the seed and every round's results for that.

## Content updates and progression

Each content update (draft cadence: every ~6–10 weeks, aligned with ranked seasons) can add: cars, tracks, cosmetics, challenges, a level-cap raise. New content should be reachable by existing high-level players without a grind wall.

## Open questions

- Season pass (free/paid tracks) — part of progression or not?
- Should credits be able to unlock cars early?
- Collection goals ("own every livery for car X") — worth tracking?
