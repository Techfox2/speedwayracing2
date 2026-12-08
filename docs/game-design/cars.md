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
| Durability | How much contact slows it (if damage exists; M1 has no damage) |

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

## Drafting and contact (prompt 03)

Both are per car class, as named constants in `shared/src/car/stock.ts`. Code: `shared/src/car/draft.ts` and `shared/src/car/contact.ts`. Both are pure and deterministic and run inside every race step: drafts are computed from the current positions, then every car takes its physics step, then contact is resolved in a fixed order (car index), then the outer wall is applied again.

### Draft stats (stock class)

| Stat | Value | Meaning |
|---|---|---|
| `draftStrength` | 0.35 | Share of air drag removed right behind another car |
| `draftLength` | 28 m | How far behind the other car's rear the draft reaches (about 6 car lengths) |
| `draftHalfWidth` | 2.5 m | Half-width of the draft zone; a car a full lane over gets nothing |
| `draftLeadShare` | 0.15 | Share of that benefit the **lead** car of a close pair gets |
| `halfLength` | 2.3 m | Half the car's length (the draft zone starts at the rear; also used for contact) |

The draft fades smoothly (smoothstep) with distance and with sideways offset, and only works when both cars do at least 10 m/s and point the same way. Each car exposes its **draft amount** (0..1), shown in the HUD. Top speed is where drag balances the engine, so a drafting car's top speed rises to `topSpeed / √dragFactor` (about 81 m/s in a full draft). A car that leaves the draft faster than its normal top speed is not cut back at once: drag slows it down over the next seconds. A car on its own always uses drag factor 1, so **solo driving is bit-identical to prompt 02** (same golden hash, same handling bench).

### Contact stats (stock class)

| Stat | Value | Meaning |
|---|---|---|
| `contactRestitution` | 0.2 | Bounce of a bump (0 = speeds just even out, 1 = they swap) |
| `contactBumpLoss` | 0.15 | Each car loses this × the closing speed in a bump |
| `contactRubDrag` | 4 m/s² | Slowing of both cars while they touch side by side |

Cars are capsules (half-width 1 m, half-length 2.3 m). Overlapping pairs are pushed apart along the contact normal (up to four passes per step), closing speed is shared out with a little bounce and loss, and rubbing slows both cars. No damage, spins or flips (damage stays an open question below). A rear hit gives the front car a small push and costs the hitting car speed; together they always lose a little. A car pushed towards the wall stays inside it. Every contact is recorded in the race state (`RaceState.contacts` for this step, `RaceCar.contacts` as a count).

### Drafting targets

`pnpm bench:handling` prints the draft table under the handling table. The runs use the prompt-02 test driver plus simple gap-keeping and pull-out rules. In and before the turns it does not exceed 72 m/s (see the note below).

| # | Target | Test / current value |
|---|---|---|
| D1 | A close draft on the back straight closes a 1–2 car-length gap, and the car can pull alongside before the turn | From 1, 1.5 and 2 car lengths the drafting car closes up, pulls out, and its nose is **6.7–7.6 m past the lead car's tail** (alongside or slightly ahead; a car is 4.6 m long) when the lead car reaches the turn. Without drafting the gap stays at 4.4 / 6.7 / 8.9 m. |
| D2 | Pulling out late with a run completes a pass by the turn; without a run, staying behind is faster | Run from 2 car lengths, pulled out 203 m before the turn: leads by 2.1 m (centre to centre) at the turn and still leads mid-turn. A car 1 length back with no run that pulls out at once is 1.0 m behind at the turn; staying in the draft, 0.8 m (it can't get closer). |
| D3 | A line of 2–3 drafting cars laps faster than a car alone | 24.375 s alone, 24.233 s for a line of 2 or 3 (−0.14 s a lap), with no contact. |
| D4 | H1–H8 still pass | Unchanged: the solo numbers above are the same to the millisecond. |

**Traffic makes throttle control matter more.** With a fixed lift (the prompt-02 driver), a line of cars was *slower* than a car alone: the lead car arrives at the turn faster and the fixed lift then overcooks it (it scrubs or runs wide). Only a driver who manages their speed into the turn gains from the draft. The same driver with a 72 m/s turn-speed cap also laps solo in 24.38 s, faster than the best fixed lift (24.76 s). H1 still holds (lifting beats flat out). A pull-out about 150 m before the turn gets alongside but not past: commit earlier or wait for the next straight.

## 3D model (prompt 04)

The stock car model (`assets/export/models/car_stock_01.glb`, built by `assets/source/models/car_stock_01.py`, see [ADR 0008](../decisions/0008-script-generated-gltf-models.md)) is an original, generic stock-car shape: no real car's body lines, badges or brand. It is exactly **4.6 × 2.0 m** like `STOCK_CAR` in `shared/` (the mirrors reach the full width, the splitter and spoiler the full length); a unit test checks this.

| | Detailed level (near) | Far level |
|---|---|---|
| Triangles | 4,724 | 816 |
| Parts | Shaped body with wheel arches and side skirts, greenhouse with an open driver window, cockpit with a driver (helmet, visor, suit, window net), splitter, air dam, spoiler, mirrors, roof fins, side exhaust, tow straps, headlight and tail-light stickers | Body, glass and wheels |
| Wheels | Tyre (lathed, sidewall marking) and rim (5 spokes, hub, nut) as separate parts | Simple cylinder and disc |

- **Liveries** are painted at runtime: body colour, a centre stripe, and the car number on the doors, roof and tail. AI cars use 11 colours; the player's car is orange with a dark stripe, so it is easy to spot. Liveries are colours, stripes and numbers only.
- **Motion is visual only** and derived from the drawn poses (`client/src/render/car-motion.ts`): all wheels spin with speed, the front wheels steer by the angle that matches the yaw rate, the body rolls to the outside of a turn and pitches under acceleration and braking, and the brake lights glow when the car slows by more than 12 m/s². Nothing feeds back into the physics.
- **Level of detail:** cars further than 45 m (High) or 16 m (Low) use the far level; the player's car always uses the detailed one.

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
