# SRL GT: a third series with GT race cars

- **Date:** 2026-12-12
- **Status:** Shipped (v0.1.0) — built in prompt 17, released in 0.1.0 (2026-12-14)
- **Tags:** #cars #tracks #ui

## Problem or opportunity

The SRL has a stock-car series (ovals) and an open-wheel series (ovals and road courses). A **GT series** with closed-roof sports-car racers fits between them: road courses are its home, the cars look like fast road cars, and it gives the road courses a series of their own. The owner wants one and found GT3-style reference models (see "Reference models" below).

## The idea

- **SRL GT**: a third series on road courses (Fernhallow Park, later more) and the roval idea from the SRL roster, possibly one oval.
- **The car**: an **original GT race-car design**: a low, wide two-door coupé shape with a big rear wing, wide arches, splitter, diffuser and roof scoop, in the cel-shaded style and shape rules of `docs/art-and-audio/design-language.md`. Built by the model scripts like the other cars, with our own liveries and made-up sponsors.
- **Several body styles later** (for example front-engine and mid-engine silhouettes), all original, with the same physics class so racing stays fair (balance of performance is a later question).
- **Physics class**: between the stock car and the open-wheel car. Heavier than the open-wheel car, some downforce, strong braking, ABS-like stable braking, a moderate draft, contact less costly than open-wheel. Built on the two-axle tyre model (ADR 0010), as a third `CarParams` set.
- **Four makes (owner, 2026-12-12)**: four GT cars that look different and have different stats, each with an invented make name (the owner named one: **CFT Racing**). Their proportions come from the four reference models below, as numbers only: see `assets/source/models/reference/gt-proportions.md` (sets A–D: front-engine big coupé, front-engine compact, rear-engine, mid-engine). Every body is an original design.
- **Different stats, fair racing**: each make has its own strengths (top speed, acceleration, braking, cornering, traction, tyre wear) from its layout and size, balanced so no make is simply fastest everywhere (a "balance of performance").

## Reference models: numbers only

On 2026-12-12 the owner shared four GT3 models from Sketchfab (a 2025 BMW M4 GT3 EVO, a 2009 Audi R8 LMS, a 2023 Porsche 911 GT3 R Rennsport and a 2020 Mercedes-AMG GT3), licensed **CC BY-NC-SA 4.0**. They were **not added to the repo** and must not be used as models, even as a base to modify. On the owner's request their **proportions** (overall size, wheelbase, track, overhangs, wheel size, engine position) were measured and saved as numbers in `assets/source/models/reference/gt-proportions.md`. The reasons the files themselves can't be used:

- **NonCommercial**: the game is planned for sale (Steam), so NC content can't ship in it.
- **ShareAlike**: anything made from them would have to be released under the same licence.
- **Real cars, brands and designs**: they reproduce real manufacturers' cars, logos and recognisable body shapes, which the originality rule (`CLAUDE.md`) forbids and which are protected trademarks and designs.
- **Possible game extraction**: their texture names (for example `*_DiffuseAOSO`, `SwatchA`, `CalliperBadgeA`, `Global_Texture_*`, `nodamage_lod0`) follow naming patterns typical of models extracted from commercial racing games. If so, the Sketchfab licence wouldn't be valid in the first place.

Only the measured numbers are used; no shapes, textures or other parts of the files.

## How it fits the design pillars

- **Close racing**: GT racing is close and contact-tolerant enough for pack racing on road courses.
- **Always something to chase**: a third series, its own championship (the championship mode from prompt 16 takes a calendar per series).
- **Runs everywhere**: one more car model within the 10k-triangle budget.

## Effect on ranked / leveling / economy

- Ranked: another queue or season option per series (open question #17).
- Leveling: none directly.
- Economy: liveries for a third car are natural cosmetics.

## Effort guess

**L.** Physics class, model, liveries, AI tuning and a calendar, similar to prompt 10 (SRL Open). More road courses would help the series feel complete.

## Risks

- Three series dilute a small player base in online play later; ranked may need to focus on one or two.
- Body styles that look too much like specific real cars: keep silhouettes generic and check them against the originality rule.

## Open questions

- Which tracks host SRL GT at first (Fernhallow only, or a new road course for it)?
- One body style or several at launch?
- Is the GT series part of the first public release or a later update?

## Related ideas / docs

- `ideas/backlog/2026-12-08-srl-series-and-track-roster.md` (the league and its series).
- `prompts/10-srl-open-car.md` (how the open-wheel series was added; the GT series would follow the same steps).
- `docs/game-design/cars.md`, `docs/art-and-audio/design-language.md`, ADR 0010.

## Progress (prompt 17)

- **Part A (2026-12-13): the GT class and the four makes' physics are built** (`shared/src/car/gt.ts`): CFT Racing (set A, the owner's name), Brennvik, Ostvald and Ilvane, each with its own size, engine position and balance-of-performance numbers; laps within 0.9% of each other on every GT track, each make best at something, targets G1–G6 ([cars.md](../../docs/game-design/cars.md#the-gt-class-srl-gt-prompt-17)).
- **Part B (2026-12-13): the four models, badges and liveries are built**: one parametric script (`car_gt_01.py`), each make with its own silhouette, nose, lamps, vents, wing and tail lamps, its own mark (an SVG in the decal atlas), 12 GT liveries and a works scheme per make ([design-language.md](../../docs/art-and-audio/design-language.md#srl-gt-makes-prompt-17)).
- **Part C (2026-12-13): SRL GT is in the game**: the series card, the make row on the start screen and the championship (remembered), grids that mix the four makes with each car driving its own, the make mark beside every driver, GT laps on the Proving Oval, Brinecliff, Fernhallow Park and Port Vellamy, the AI and pit stops checked with mixed makes, and a four-round GT championship (five with part D) with a makes' table ([game-modes.md](../../docs/game-design/game-modes.md#quick-race)).
- **Part D (2026-12-13): Copperbeck Ridge, SRL GT's home track**: a 4.28 km road course through wooded hills (30 m climb, fast Ridge Sweepers, the slow Quarry Hairpin and Keeper's Twist, a 650 m valley straight with the pits) in a new woodland venue; raced by SRL GT and SRL Open; round 3 of the five-round GT championship ([tracks.md](../../docs/game-design/tracks.md#copperbeck-ridge-prompt-17-part-d--implemented)). All four parts are built; the idea moves to `ideas/shipped/` with the release that ships it (no changelog entry yet, as the prompt asks).

## Decision (when moved to planned/shipped/rejected)
