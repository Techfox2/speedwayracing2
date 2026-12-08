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

**Implemented (M1):** the placeholder `stock` class lives in `shared/src/car/stock.ts` as named constants with comments (top speed 75 m/s ≈ 270 km/h, acceleration, braking, engine braking, grip, banking grip, steering, slide, grass and wall behaviour). Physics model: [ADR 0003](../decisions/0003-custom-physics-in-shared.md).

## Handling targets (prompt 02)

The stock car is tuned against measurable targets. Each one is an automated test that uses the handling benchmark (`shared/src/testing/`), except H3, which is a client test because keyboard smoothing lives in the client. `pnpm bench:handling` prints the benchmark table. The benchmark driver is a test tool, not game AI.

| # | Target | Test / current value |
|---|---|---|
| H1 | Lifting in the turns (85–95% throttle) beats flat out; flat out runs wide or scrubs | On **every lane** (inside, centre, outside) the best lift beats flat out, and the fastest lap overall is a lifting lap. Inside: 24.79 s lift vs 25.15 s flat (flat runs 4.8 m wide). Outside: flat out brushes the wall and loses to a 95% lift (24.82 vs 25.02 s). |
| H2 | Riding the outer wall is ≥10% slower than a clean lap on the same lane | Wall ride 33.8 s vs clean outside lap 24.8 s (+36%). |
| H3 | A 0.5 s keyboard tap at top speed moves the car 3–5 m sideways and keeps it on track | 4.2 m (`client/src/input/handling-tap.test.ts`). |
| H4 | Slides are small, readable and recover | The car keeps a sideways speed (`lateralSpeed`); slip angle is capped at 8°; letting go of the steering ends a slide within 0.5 s. |
| H5 | After a wall hit the car turns parallel over several steps; hard hits cost more than brushes | Half the angle is removed per contact step (30° → under 1° after ~6 steps); a 30° hit costs more than 3× a 3° brush. |
| H6 | Banking helps only when turning into the corner | Extra grip only when the requested turn is towards the low side; turning away gives bit-identical results with and without banking. |
| H7 | Grass clearly costs time | Grass top speed **40 m/s (144 km/h)**: about half the track top speed, so cutting or running wide always loses a lot, but a car that drops two wheels can rejoin without a long crawl. Half the car on the grass along the straights costs ~10% per lap. |
| H8 | A clean lap takes 22–30 s | 24.8 s on every lane (≈ 250 km/h average). |

**H1 detail.** The "best line" is not one lane: the outside lane has a bigger radius and can almost be taken flat. Without a cost for touching the wall, "flat out and let the wall catch you" on the outside was the fastest way round. A fixed 10% speed loss on the first step of each wall contact (`wallHitLoss`) fixes that, so lifting wins on every lane and all three lanes end up within 0.1 s of each other.

**Steering smoothing.** Logic for every device lives in the shared physics: the turn rate falls with speed (`steeringFalloffSpeed`), and asking for more than the grip allows scrubs speed. Keyboard-only smoothing lives in the client (`client/src/input/steering.ts`): keys ramp the steer value, more slowly at speed (4/s when slow, 1/s at 70 m/s and above), which is what makes H3 work. The gamepad stick gets no smoothing; the D-pad uses the keyboard ramp.

**Feel to check in playtests.** The keyboard ramp at top speed (full lock takes 1 s) may feel slow when catching a slide. A wall brush costing ~7 m/s may feel harsh. Lifting gains only ~1% over flat out, which may be too subtle to notice.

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
