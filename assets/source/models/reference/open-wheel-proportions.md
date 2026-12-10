# Reference: open-wheel car proportions

Measurements for the planned **open-wheel car** of the SRL open-wheel series (see [the SRL backlog idea](../../../../ideas/backlog/2026-12-08-srl-series-and-track-roster.md)). They were taken on 2026-12-09 from two reference models the owner downloaded (OBJ files named `c1` and `c2`).

**The model files are not in the repo.** Their source and licence are unknown, so under the asset rules (`assets/README.md`) they can't be committed or used in the game. Only these measurements are recorded. The game's open-wheel car must be an **original design** built by the model scripts, using these numbers as proportions, not a copy or trace of the reference shapes. If the owner later finds the source page and a licence that allows commercial use, add it here and to `assets/CREDITS.md` before committing the files.

## What the files are

- Two versions of the same single-seater, exported from Maya (with ZBrush parts) in **centimetres**, Y up. `c2` adds one sculpted body shell over the nose, sidepods and engine cover; everything else is identical.
- About **61,000 faces (`c1`) and 57,000 (`c2`)** in about 140 unnamed parts, with no materials or textures. That's about six times the game's budget of 10,000 triangles per car.
- **Front is +X** (most likely: the cockpit sits ahead of the engine cover, and the narrow nose is at +X).

## Measurements (rounded to the nearest centimetre)

| Measurement | Value | Notes |
|---|---|---|
| Overall length | 425 cm (`c1`), 423 cm (`c2`) | Nose tip to rear of the rear wing/diffuser |
| Overall width | 197 cm | Across the outside of the front tyres |
| Overall height | 87 cm | Top of the roll hoop / cockpit protection |
| Wheelbase | ≈ 257 cm | Front axle at x ≈ 185, rear axle at x ≈ −72 |
| Front track (centre to centre) | ≈ 162 cm | |
| Rear track (centre to centre) | ≈ 147 cm | Narrower than the front on this model |
| Tyre diameter | ≈ 58 cm | Same front and rear |
| Tyre width | ≈ 26 cm | Same front and rear |
| Front overhang | ≈ 63 cm | Front axle to nose tip |
| Rear overhang | ≈ 105 cm | Rear axle to the rearmost part |
| Main floor / chassis | ≈ 306 × 164 cm, 18–42 cm off the ground | From just behind the rear axle to just behind the front axle |
| Nose / front assembly | ≈ 47 cm long, 111 cm wide, 27–69 cm high | At the front tip |
| Low front wing element | ≈ 131 cm wide, 12–26 cm high | Just behind the nose tip |
| Rear wing / rear assembly | ≈ 147–159 cm wide, 12–44 cm high | Behind the rear axle |
| Sidepods | each ≈ 185 cm long, 66 cm wide, 18–51 cm high | Between the axles |
| Engine cover | ≈ 148 cm long, 65 cm wide, up to 58 cm high | Behind the cockpit |
| Cockpit / seat area | ≈ 64 cm long, 64 cm wide, 11–71 cm high | Centred about 36 cm ahead of the car's middle |

## How to use it

- **Size class:** these proportions match a compact, junior-formula-sized car. Modern top-level single-seaters are larger: roughly 5.0–5.6 m long with a 3.0–3.6 m wheelbase. The owner chose to scale it up to about 5 m (see the decisions below).
- **What to take from it:** the ratios (wheelbase to length, track to width, tyre size to height, low overall height, overhangs), and the layout: an exposed-wheel chassis with a narrow nose, front and rear wings, sidepods, cockpit ahead of the engine.
- **What not to take:** any specific shape, surface detail or styling. Draw the nose, wings, sidepods, cockpit protection and engine cover fresh, following `docs/art-and-audio/design-language.md` (cel-shaded, outlines, shape rules) once it exists.
- **Physics:** the physics size of the car (length, half-width, wheel positions) is defined in `shared/` and the model must match it, as the stock car does. The open-wheel car's physics class should take its size from the final chosen dimensions, not the other way round.

## Owner's decisions (2026-12-09)

- **Scale it up to about 5 m long**, a top-level single-seater size, not the compact reference size. Scaling the reference's length-wise proportions gives roughly: **length 5.0 m, wheelbase about 3.0 m, front overhang about 0.75 m, rear overhang about 1.25 m**. Don't scale the width the same way (that would make it 2.3 m wide): keep the **overall width about 2.0 m**, the **height about 0.95–1.0 m**, and grow the tyres to suit the bigger car. The model session confirms the final numbers and records them in `shared/`.
- **No cockpit protection**: an open cockpit, with only a low roll hoop behind the driver's head.
- **Character: grip-focused, in the spirit of top-level single-seater racing.** High grip that grows with speed (downforce), sharp and precise steering, hard braking, a smaller draft effect than the stock car, and costly contact. These go into the open-wheel physics class when it's built.

## Final dimensions (prompt 10)

Recorded in `shared/src/car/open.ts` (`OPEN_*`) and used by both the physics (`OPEN_CAR`) and the model script (`car_open_01.py` reads them through `pnpm models:build`); a client test checks the built model against them.

| Measurement | Final value |
|---|---|
| Overall length | 5.00 m (nose tip to rear wing) |
| Overall width | 2.00 m (outside of the front tyres) |
| Height | 0.97 m (top of the roll hoop) |
| Wheelbase | 3.00 m |
| Front / rear overhang | 0.75 m / 1.25 m |
| Wheel centres off the centreline (front / rear) | 0.82 m / 0.78 m (track 1.64 m / 1.56 m; narrower at the rear, as on the reference) |
| Tyre diameter | 0.70 m front and rear |
| Tyre width (front / rear) | 0.34 m / 0.40 m |

## Open questions

- None for the proportions. Physics numbers for the open-wheel class (how much downforce, top speed, braking) get targets in the prompt that builds it.
