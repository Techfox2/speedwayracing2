# Cars

> **Status: Draft.** All car designs are original. No real manufacturer names, logos or recognisable body shapes from other games.

## Car classes – Draft

| Class | Feel | Top speed | Grip | Unlock |
|---|---|---|---|---|
| Rookie | Forgiving, slower | Low | High | Start |
| Stock | All-rounder, the "main" class | Medium | Medium | Early levels |
| Super | Fast, heavier draft effect | High | Medium | Mid levels |
| Open-wheel (later) | Very fast, twitchy, light | Very high | High aero, low mechanical | Later content update |

Ranked queues are **per class** (or one fixed class per season) so cars in a race are comparable.

## Stats

| Stat | What it affects |
|---|---|
| Top speed | Maximum straight-line speed |
| Acceleration | Time to top speed, recovery after contact |
| Grip | Cornering speed before sliding |
| Draft | How much the car gains from slipstream and how much it gives |
| Durability | How much contact slows it (if damage exists) |

**Implemented (M1):** the placeholder `stock` class lives in `shared/src/car/stock.ts` as named constants (top speed 75 m/s ≈ 270 km/h, acceleration, braking, grip, banking grip, steering, grass and wall behaviour). Physics model: [ADR 0003](../decisions/0003-custom-physics-in-shared.md).

## Upgrades – Draft

- **Outside ranked:** cars can be upgraded with currency in a few steps per stat (e.g. 5 levels each).
- **In ranked:** all cars in a class use **fixed, equal stats** ("spec" mode). Upgrades never give a ranked advantage (design pillar 3).
- Performance tuning (gearing, downforce) — open question; keep simple for M1.

## Cosmetics

Paint, liveries, numbers, decals, rims, underglow, exhaust/trail effects, horn. Cosmetics never change stats. See [economy.md](economy.md).

## Questions this doc must answer

- How many cars at launch? (**Draft:** 1 for M1, 3–6 for web release.)
- Do cars within a class differ at all, or only visually?
- Is there damage? Visual only, or does it affect performance?

## Open questions

- Upgrades: per car or per class?
- Spec stats in ranked: fixed per class, or one fixed car per season?
- Damage model: none / visual / light performance effect.
