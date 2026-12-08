# Progression

> **Status: Draft.** How the separate reward systems fit together without overlapping.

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

## Challenges – Draft

| Type | Count | Example | Reward |
|---|---|---|---|
| Daily | 3 | "Finish 3 races on a short track" | XP + credits |
| Weekly | 3 | "Gain 10 positions by drafting" | More XP + credits |
| Season | ~10 | "Win a ranked race on every track" | Season tokens / cosmetics |

One free reroll per day. Challenges should push variety, not grinding a single mode.

## Content updates and progression

Each content update (draft cadence: every ~6–10 weeks, aligned with ranked seasons) can add: cars, tracks, cosmetics, challenges, a level-cap raise. New content should be reachable by existing high-level players without a grind wall.

## Open questions

- Season pass (free/paid tracks) — part of progression or not?
- Should credits be able to unlock cars early?
- Collection goals ("own every livery for car X") — worth tracking?
