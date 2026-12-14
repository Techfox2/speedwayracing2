# SRL league: two series and a roster of tracks

- **Date:** 2026-12-08
- **Status:** Backlog
- **Tags:** #cars #tracks #ranked #ui #tech

## Problem or opportunity

The game has one placeholder car on one placeholder oval. Real racing fans follow **series**, with different kinds of cars and a calendar of different tracks. A fictional league gives the game a world, a reason for liveries, signage and championships, and a natural way to add content in updates.

## The idea

The game is set in a fictional league, the **SRL (Simulated Racing League)**, with two series:

| | Stock-car series | Open-wheel series |
|---|---|---|
| Spirit | American stock-car racing: heavy, wide cars, bumper-to-bumper pack racing, drafting matters most | Single-seater racing: light, fast cars with downforce, braking zones and precise lines |
| Car | The current stock car, reworked to the design language | New car class: open wheels, wings, high grip, twitchier, less contact-tolerant |
| Tracks | Mostly ovals of different types, plus one or two road courses | Mostly road and street circuits, plus a few ovals |
| Contact | Bumping and rubbing are part of the racing | Contact is costly (open wheels touching) |

### Track roster (draft)

Every track gets an **original layout and a fictional name**. Layouts can be inspired by real *types* of track, but not traced from real circuits, and no real track names are used (see Risks).

| Type | Feel | Series | Notes |
|---|---|---|---|
| Short oval (~0.5 mi / 800 m) | Tight, high banking, constant contact, short laps | Stock | Good for short races and close action. **Built (prompt 08): Dustvale Bowl** |
| Intermediate tri-oval (~1.5 mi / 2.4 km) | The "standard" modern oval: a kinked front straight, fast banked turns | Stock, Open | The main track type of the stock series. **Built (prompt 08): Brinecliff Speedway** |
| Superspeedway (~2.5 mi / 4 km) | Huge, steep banking, flat out, pack drafting in long lines | Stock | Drafting becomes the whole race. **Built (prompt 08): Larkmoor Superspeedway** |
| Flat oval (~1 mi / 1.6 km), low banking | Braking and lifting matter, single-file racing | Stock, Open | Rewards throttle control |
| Paperclip / egg-shaped oval | Two different ends (one tight, one sweeping) | Stock | Asymmetric challenge |
| Road course (~3–4 km) | Left and right turns, elevation, braking zones, kerbs | Open, Stock (once or twice a season) | Needs a much richer track system |
| Street circuit | Walls close by, tight corners, city scenery | Open | Fits the city mood reference well |
| Roval (oval plus infield road section) | Mix of banking and tight infield corners | Stock, Open | Reuses an oval venue |

The existing Proving Oval stays as the practice and tutorial track.

**Progress (prompt 08, 2026-12-09):** the three SRL Stock ovals above are built, each with its own venue theme, lap choices and targets (T1–T5), plus a track select on the start screen (steps 2 and 6 below, for ovals). Details: [tracks.md](../../docs/game-design/tracks.md#srl-stock-tracks-prompt-08--implemented). **Progress (prompt 10, 2026-12-10):** the open-wheel car is built (`OPEN_CAR` with downforce, model `car_open_01`, 12 liveries) and SRL Open races run on the Proving Oval, Brinecliff and Larkmoor, chosen with a series row on the start screen ([cars.md](../../docs/game-design/cars.md#the-open-wheel-class-srl-open-prompt-10)). **Progress (prompt 14, 2026-12-11):** the first road course (Fernhallow Park, both series) and street circuit (Port Vellamy, SRL Open) are built with the track builder ([tracks.md](../../docs/game-design/tracks.md#the-road-courses-prompt-14-part-4--implemented)); AI overtaking on them is still short (open question #55). **Progress (prompt 15, 2026-12-12):** every track has a real pit lane and races can have pit stops, with a Normal / High tyre-wear choice ([tracks.md](../../docs/game-design/tracks.md#pit-lanes-prompt-15)). **Progress (prompt 16, 2026-12-13):** the championship mode is built (step 5): a five-round season per series (SRL Stock: the four ovals and Fernhallow Park; SRL Open: Brinecliff, Larkmoor, Fernhallow, Port Vellamy and the Proving Oval) against the same eleven named AI drivers, with points, standings and saves ([game-modes.md](../../docs/game-design/game-modes.md#championship-prompt-16)). **Progress (prompt 17, 2026-12-13):** a third series, **SRL GT** (four GT makes; [the GT idea](../shipped/2026-12-12-srl-gt-series.md)): part A the physics class, part B the models and liveries, part C the series in the game (GT races on the Proving Oval, Brinecliff, Fernhallow Park and Port Vellamy; a GT championship), part D a third road course, **Copperbeck Ridge** (wooded hills, SRL GT and SRL Open). Still to do: the flat and paperclip ovals, more road and street courses and night racing. The idea stays in the backlog until the roster ships; no changelog entry yet.

### What it needs technically (rough order)

1. **Track system**: right-hand turns, varying width, elevation changes, kerbs and run-off, spiral turn entries, multiple surfaces; a track data format and tooling (a track editor in `tools/` or script-generated layouts, like the models).
2. **Track pipeline**: venue and scenery per track built from the design language, with a performance budget per track.
3. **AI on new track types**: braking points and racing lines for road courses, pack behaviour on superspeedways.
4. **Open-wheel car class**: new physics parameters (downforce: grip that grows with speed, lighter, sharper steering, smaller draft, harsher contact), new model, liveries. **Built (prompt 10).**
5. **Championship / season mode**: a calendar of races per series, points table, standings; fits the "career/season" mode in `game-modes.md`.
6. **Track and series selection** in the menus.

## How it fits the design pillars

- **Instant and readable**: needs care; road courses are harder to learn than ovals. Ovals stay the entry point.
- **Close racing**: strong fit; superspeedways and short ovals are built for it.
- **Fair competition**: ranked should compare like with like: a queue or season per series (open question #17).
- **Always something to chase**: strong fit; championships, track records, unlocking series and tracks.
- **Runs everywhere**: each track needs a performance budget; street circuits with many buildings are the risk.

## Effect on ranked / leveling / economy

- **Ranked:** queues per series (or one series per ranked season); ratings stay separate from level.
- **Leveling:** XP from every series; unlocking the open-wheel series or tracks by level is possible, but ranked must never depend on what's unlocked.
- **Economy:** liveries and decals per series are natural cosmetics.

## Effort guess

**XL.** The open-wheel car and each oval are M-sized each once the track system supports them; road and street circuits need the track system rework first (L), and a championship mode is M–L.

## Risks

- **Real names and trademarks:** series names like the big American stock-car and single-seater championships, and real track names, are trademarks. Using them, or copying real layouts closely enough to be the same track, risks legal problems when selling on Steam. Fictional names and original layouts avoid that.
- **The SRL name itself:** check that no well-known racing league or brand already uses "SRL" prominently before the name is final ([open question #38](../../roadmap/open-questions.md)).
- **Scope creep:** each new track is a lot of content. Ship ovals first (they reuse the current track system), then road courses.

## Open questions

- Which series and tracks are in the first public release (M2), and which come in updates?
- Is the open-wheel series unlocked from the start, or by level?
- Should any tracks be closer to real ones (licensed), or all fictional?
- Championship length and points system.

## Related ideas / docs

- Open-wheel car proportions from the owner's reference models: [`assets/source/models/reference/open-wheel-proportions.md`](../../assets/source/models/reference/open-wheel-proportions.md) (measurements only; the files have no known licence).

- Design language for the SRL identity (league mark, series badges, liveries, decals, signage, the cel-shaded look and shape rules every new car and track must follow): [`docs/art-and-audio/design-language.md`](../../docs/art-and-audio/design-language.md), written in prompt 07. The open question on the SRL name is #38 in [open-questions.md](../../roadmap/open-questions.md).
- `docs/game-design/tracks.md`, `cars.md`, `game-modes.md`, `ai-opponents.md`; `docs/systems/ranked.md` (queues per class, open question #17).

## Decision (when moved to planned/shipped/rejected)
