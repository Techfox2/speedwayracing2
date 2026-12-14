# Reference: GT car proportions

Measurements for the four cars of the planned **SRL GT** series (see `ideas/backlog/2026-12-12-srl-gt-series.md`). Taken on 2026-12-12 with Blender from four reference models the owner downloaded.

## Rules for using these numbers

- **The model files are not in the repo and must never be added or used** (not as a base, not traced, not for textures). They are licensed CC BY-NC-SA 4.0 (non-commercial, share-alike), they depict real manufacturers' cars, and their texture names suggest they may have been extracted from a commercial racing game.
- **Only these numbers are used**: overall size, wheelbase, track, overhangs, wheel size and where the engine sits. They're facts about a car's size, not its design.
- **Each game car is an original design** built by the model scripts in the design language: its own nose, grille, lights, roofline, windows, side shapes, wing and rear. Nothing may make it recognisable as the real car its numbers came from (see "Signature features to avoid" below).
- **Made-up makes**: each car gets an invented brand name and badge. The owner named one: **CFT Racing**. The others are invented by the session that builds them, checked against real car and motorsport brands. The game, its docs and its marketing never say which real car a set of numbers came from.

## Measurements (metres, rounded)

| | Set A | Set B | Set C | Set D |
|---|---|---|---|---|
| Game make | **CFT Racing** | **Brennvik** (prompt 17) | **Ostvald** (prompt 17) | **Ilvane** (prompt 17) |
| Engine position | Front | Front | Rear (behind the rear axle) | Mid (between the axles) |
| Overall length | 5.03 | 4.74 | 4.79 | 4.50 |
| Overall width | 2.06 | 2.08 | 2.06 | 2.04 |
| Height (body / with wing) | 1.30 / 1.39 | 1.27 | 1.24 | ≈ 1.25 body (the model's 1.65 includes tall add-ons; use the class range) |
| Wheelbase | 2.91 | 2.63 | 2.50 | 2.67 |
| Front overhang | 0.95 | 0.97 | 1.10 | 1.01 |
| Rear overhang | 1.17 | 1.14 | 1.19 | 0.83 |
| Track, front / rear (wheel centres) | 1.62 / 1.59 | 1.66 / 1.66 | 1.59 / 1.58 | 1.68 / 1.70 |
| Tyre diameter, front / rear | ≈ 0.68 / 0.72 | ≈ 0.68 / 0.71 | ≈ 0.70 / 0.70 | ≈ 0.66 / 0.71 |

What the numbers say about each car's character (useful for its physics and its look):

- **Set A (CFT Racing)**: the biggest and longest, with the longest wheelbase: stable at speed, calm in fast corners, less nimble in hairpins.
- **Set B**: a front-engine car with a long bonnet and a short, wide stance: balanced, strong in medium corners.
- **Set C**: short wheelbase with the engine behind the rear axle: great traction and braking, a lively, rotating rear end.
- **Set D**: compact and mid-engined with a short rear overhang: agile, quick to change direction.

## Final makes and dimensions (prompt 17)

The game's makes, one per set, each an invented name checked against real car, motorsport and tuning brands (web searches on 2026-12-13 found no car, team or tuner of these names; "Harwick", one letter from a real NASCAR team, was dropped, and so was "Quillon", which clashed with an SRL Open driver's name already in the game). The owner's **CFT Racing** is one letter from a real French racing team, "TFT Racing": kept as the owner's choice (open question #64, closed 2026-12-14: the name stays).

| | Set A | Set B | Set C | Set D |
|---|---|---|---|---|
| Make (id in `shared/`) | CFT Racing (`cft`) | Brennvik (`brennvik`) | Ostvald (`ostvald`) | Ilvane (`ilvane`) |
| Model | Kelvane | Fjell | Tarn | Sorrel |
| Engine | Front | Front | Rear | Mid |
| Length × width, m | 5.03 × 2.06 | 4.74 × 2.08 | 4.79 × 2.06 | 4.51 × 2.04 |
| Body height / wing top, m | 1.30 / 1.39 | 1.27 / 1.33 | 1.24 / 1.30 | 1.25 / 1.31 |
| Wheelbase, m | 2.91 | 2.63 | 2.50 | 2.67 |
| Overhangs front / rear, m | 0.95 / 1.17 | 0.97 / 1.14 | 1.10 / 1.19 | 1.01 / 0.83 |
| Wheel centres off the centreline, front / rear, m | 0.810 / 0.795 | 0.83 / 0.83 | 0.795 / 0.79 | 0.84 / 0.85 |
| Tyres, diameter front / rear, m | 0.68 / 0.72 | 0.68 / 0.71 | 0.70 / 0.70 | 0.66 / 0.71 |
| Tyre width front / rear, m (ours) | 0.30 / 0.33 | 0.30 / 0.33 | 0.29 / 0.34 | 0.30 / 0.33 |

These are the `GT_DIMENSIONS` in `shared/src/car/gt.ts`: the physics and the models both read them. Rounding: set D's length is 4.51 m (1.01 + 2.67 + 0.83; the measured 4.50 was rounded on its own), its body height is the class's 1.25 m; wing heights for sets B–D, which the reference gives only for set A, are ours. Every set's track is the measured one halved.

## Signature features to avoid

So the game cars don't look like their real sources, their model scripts must **not** use: kidney-style split grilles; round "frog-eye" headlights on upright front wings; a sloping fastback roof that runs in one curve down to a rear engine lid; vertical-slat grilles in a wide trapezoid; contrasting "blade" panels behind the doors; any real manufacturer's badge shape, light signature or name. Give each make its own signature instead (for example a light shape, a grille form and a side-vent style), written into the design language.

## Provenance

Measured from these four models (not in the repo; listed only so the numbers can be traced): "2025 BMW M4 GT3 EVO G82" by Ddiaz Design, "2020 Mercedes-Benz AMG GT3" by Ddiaz Design, "2023 Porsche 911 GT3 R rennsport" by Ddiaz Design, "2009 Audi R8 LMS" by OUTPISTON, all on Sketchfab under CC BY-NC-SA 4.0. Sets A–D follow that order.
