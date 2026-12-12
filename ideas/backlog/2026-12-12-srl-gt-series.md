# SRL GT: a third series with GT race cars

- **Date:** 2026-12-12
- **Status:** Backlog
- **Tags:** #cars #tracks #ui

## Problem or opportunity

The SRL has a stock-car series (ovals) and an open-wheel series (ovals and road courses). A **GT series** with closed-roof sports-car racers fits between them: road courses are its home, the cars look like fast road cars, and it gives the road courses a series of their own. The owner wants one and found GT3-style reference models (see "Reference models" below).

## The idea

- **SRL GT**: a third series on road courses (Fernhallow Park, later more) and the roval idea from the SRL roster, possibly one oval.
- **The car**: an **original GT race-car design**: a low, wide two-door coupé shape with a big rear wing, wide arches, splitter, diffuser and roof scoop, in the cel-shaded style and shape rules of `docs/art-and-audio/design-language.md`. Built by the model scripts like the other cars, with our own liveries and made-up sponsors.
- **Several body styles later** (for example front-engine and mid-engine silhouettes), all original, with the same physics class so racing stays fair (balance of performance is a later question).
- **Physics class**: between the stock car and the open-wheel car. Heavier than the open-wheel car, some downforce, strong braking, ABS-like stable braking, a moderate draft, contact less costly than open-wheel. Built on the two-axle tyre model (ADR 0010), as a third `CarParams` set.
- **Proportions** from general public figures for modern GT race cars, not from any specific car: length about **4.6–4.8 m**, width about **2.0–2.05 m**, height about **1.2–1.3 m**, wheelbase about **2.6–2.8 m**, wheels about 18 inch with wide slick tyres.

## Reference models: not usable in the game

On 2026-12-12 the owner shared four GT3 models from Sketchfab (a 2025 BMW M4 GT3 EVO, a 2009 Audi R8 LMS, a 2023 Porsche 911 GT3 R Rennsport and a 2020 Mercedes-AMG GT3), licensed **CC BY-NC-SA 4.0**. They were **not added to the repo** and must not be used, even as a base to modify:

- **NonCommercial**: the game is planned for sale (Steam), so NC content can't ship in it.
- **ShareAlike**: anything made from them would have to be released under the same licence.
- **Real cars, brands and designs**: they reproduce real manufacturers' cars, logos and recognisable body shapes, which the originality rule (`CLAUDE.md`) forbids and which are protected trademarks and designs.
- **Possible game extraction**: their texture names (for example `*_DiffuseAOSO`, `SwatchA`, `CalliperBadgeA`, `Global_Texture_*`, `nodamage_lod0`) follow naming patterns typical of models extracted from commercial racing games. If so, the Sketchfab licence wouldn't be valid in the first place.

Only general, public facts about GT race cars (the size ranges above, typical features such as a rear wing and wide arches) are used. No measurements, shapes or textures were taken from the files.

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

## Decision (when moved to planned/shipped/rejected)
