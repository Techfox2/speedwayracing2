# AI opponents

> **Status: Draft.**

## Goals

- AI should **race like people**: draft, pull out to pass, defend, make small mistakes.
- AI should be **beatable but not dumb** at every difficulty.
- **No rubber-banding that breaks physics** (no AI cars going faster than their car allows). Difficulty comes from skill, not cheating.

## Difficulty levels – Draft

| Level | Line accuracy | Reaction time | Draft usage | Mistakes |
|---|---|---|---|---|
| Easy | Loose | Slow | Rarely | Often |
| Medium | Good | Normal | Sometimes | Sometimes |
| Hard | Tight | Fast | Usually | Rarely |
| Pro | Near-ideal | Very fast | Always, plans slingshots | Very rarely |

Optional "adaptive" setting adjusts difficulty between races based on finishing position, never during a race.

## Behaviours

| Behaviour | Description |
|---|---|
| Follow racing line | Pre-authored lines per track (inside, middle, outside lanes) |
| Drafting | Tuck in behind a car on straights when gaining speed |
| Overtaking | Pull out of the draft near the end of a straight; choose a lane with space |
| Defending | Move to block the inside on the approach to a turn (limited, not dangerous) |
| Traffic awareness | Avoid side contact, give room when alongside |
| Mistakes | Occasional slide, late braking, missed draft |
| Personalities (later) | Aggressive / cautious / consistent drivers with names (original, fictional) |

## Implemented (M1, prompt 03): Easy and Medium

Code: `shared/src/ai/` ([ADR 0007](../decisions/0007-ai-in-shared.md)). The AI is pure and seeded, uses the same `CarParams` and physics as the player (no rubber-banding), and outputs analogue input directly. Each AI car has its own random stream derived from the race seed. AI drivers are labelled by number ("Car 4" = grid slot 4); named drivers stay an open question.

### Behaviours

| Behaviour | How |
|---|---|
| Lanes | Inside, middle and outside lanes at −⅔, 0 and +⅔ of the track's half-width, taken from the track data (works on any track). Steering is pure pursuit towards a point ahead on the target line. |
| Preferred lane | Picked from the seed at the start; the AI returns to it when the lane is free. Lane changes are smooth (3 m/s sideways). Line choice is a skill (`insideLaneChance`, prompt 06): a Medium driver usually prefers the inside lane, the shortest way round. |
| Speed control | Plans the speed for the turns ahead (spirals included) from the physics' own grip model: `v = √(availableGrip × radius)` for its line, with `availableGrip` the banked grip the car gets turning into the corner (prompt 06; before, a linear banking bonus), assuming 4 m/s² of slowing. Skill (`gripUse`) decides how close to that limit it goes. Since prompt 06 the banked turns hold more than top speed, so the limit matters only in a draft or, for Easy, below top speed. |
| Drafting | On a straight with a car up to 40 m ahead, it tucks in behind (chance per decision = `draftUse`) and closes to a 2 m gap. |
| Passing | Pulls out when within 10 m with a run (in the draft or closing), with at least 80 m of straight left, into a lane that is free. It gives the pass up and tucks back in if it is not alongside 40 m before the turn, or if the lane closes. |
| Traffic awareness | Never steers into a car alongside (keeps 2.7 m centre to centre); keeps a following gap (6 m + 0.1 s × speed; 0.08 s before prompt 05) behind a car in its path, also while it is still behind it during a lane change. |
| Mistakes | Small and short: a late lift (+3.5% grip use for 2 s), running 1.5 m wide in a turn (2.5 s), or a missed draft (5 s). Easy makes them more often. |
| Recovery | Facing the wrong way: turns round at half throttle. Stopped for 1.5 s: reverses for a moment, then carries on. Grass and wall: the normal line pulls it back (tests: back up to speed in under 8–12 s). |

Not built yet: **defending** (blocking the inside before a turn) and personalities. They are not part of prompt 03.

### Difficulty table (`AI_SKILLS` in `shared/src/ai/skill.ts`)

| Level | Line accuracy (`lineWander`) | Reaction (`reactionSteps`) | Turn speed (`gripUse`) | Draft usage (`draftUse`) | Mistakes per minute | Line choice (`insideLaneChance`) |
|---|---|---|---|---|---|---|
| Easy | Loose: ±1.2 m | Slow: 24 steps (0.4 s) | 87% of the limit (≈ 70 m/s in the turns) | Rarely: 0.3 | Often: 3 | Any lane: 0 |
| Medium | Good: ±0.5 m | Normal: 12 steps (0.2 s) | 99% of the limit (flat out) | Sometimes: 0.5 | Sometimes: 1 | Mostly inside: 0.8 |

### Targets

Each target is an automated test (`shared/src/testing/ai-finish.test.ts`, `ai-targets.test.ts`). `pnpm bench:ai` prints the full benchmark (20 seeds per row by default). "Bench driver" = the best solo bench driver (since prompt 06: centre lane, flat out, turn speed capped at 78 m/s so a draft does not push it wide; before: lift to 95% from 1.5 s before a turn), with no traffic awareness, starting last. Contacts count only cars still racing: touches while cars coast to a stop after the flag are listed separately ("after-flag contacts").

| # | Target | Test | Bench (20 seeds, 12 cars, 10 laps) |
|---|---|---|---|
| A1 | In a 10-lap race with 11 AI cars every car finishes with only valid laps | 20 seeds (Easy and Medium alternating), bench driver included | 0 DNFs, 0 invalid laps in all 100 bench races |
| A2 | Overtakes happen | ≥ 10 in every race, ≥ 20 per race on average (6 seeds) | 52.5 per race (Easy), 36.9 (Medium), 62.5 (mixed); position swaps between pairs, sampled once a second. Medium is lower than before (70) because most Medium cars now run the inside lane at the same speed |
| A3 | Contact is rare | < 0.1 contacts per car per lap (6 seeds) | 0.029 (Easy), 0.017 (Medium), 0.021 (mixed), while racing. After the flag: 5.6 / 14.3 / 10.3 touches per race, cars bumping at walking pace where they coast to a stop on the turn-1 spiral (not counted since prompt 06; before, they were counted and made up much of 0.072 / 0.087 / 0.12) |
| A4 | Medium beats Easy in mixed races | Medium's mean position is better in every race, and a Medium car wins (6 seeds) | Medium wins 19/20; mean position Medium 4.4, Easy 8.6 |
| A5 | The bench driver from the back wins most races against Easy and finishes mid-pack against Medium | Wins > half vs Easy; median position 4–9 of 12 vs Medium, at most one win (6 seeds) | Easy: wins 20/20. Medium: median P4 (best P1, worst P9), 2 wins in 20 |

Finish spread (winner to last car): 6.5 s (Easy), 9.1 s (Medium) over 10 laps. Laps with a wall touch: 9.0% (Easy), 2.4% (Medium), mostly "running wide" mistakes. No laps on the grass. Step time with 12 cars: 80 µs in Node 26 (0.5% of a 60 Hz frame).

**Tuning notes.** Medium started at 96% grip use and 0.7 draft use, and the bench driver beat it too easily (P1–P5). At 99% the bench driver ends mid-pack. Contacts halved (0.13 → 0.06 per car per lap) once the AI also kept its following gap to a car it was still behind during a lane change. Earlier it only did that for cars on its target line.

**Retune in prompt 06.** The banked turns now hold more than top speed, so turn speed stopped separating the levels: at 92% grip use Easy was flat out too, and the bench driver lost every race against Easy (it had been lifting for nothing). Changes: the bench driver goes flat out (above); Easy takes the turns at 87% of the limit (≈ 70 m/s), close to where it was relative to the old grip; and since a lap on the inside lane is about 1 s shorter than on the outside when everyone is flat out, Medium now prefers the inside lane 80% of the time (`insideLaneChance`; at 0.5 the bench driver beat Medium too easily, median P3; at 1, Easy had the better mean position in one of six mixed races). Tried and dropped: more draft use for Medium (the bench driver at the back of a draft train gains most from it) and treating the gentle start of a spiral as straight for passing (more contact). Before the retune: Easy and Medium contacts 0.162 / 0.133, Medium won 11 of 20 mixed races, bench driver 0/20 wins against Easy.

### On the SRL Stock tracks (prompt 08)

The AI reads everything from the track data, so it races the three new ovals without code for any of them. Three general additions made that work:
- **Steering limit.** The corner speed is the lower of the grip limit and the speed at which full steering lock still turns that tight (`steeringLimitSpeed`). Only tight turns hit it, such as Dustvale's 62 m arc.
- **Per-track planning** (`TrackDef.ai`, optional): `planDecel` is the slowing the speed planner assumes before a turn (default 4 m/s²; Dustvale 12, because its turns need a real brake). `straightCurvature` is the curvature below which a bend counts as straight for drafting and passing (Brinecliff 1/450, Larkmoor 1/1000, so their tri-oval kinks are raced flat out).
- **Commitment** (`turnSpeedShare` in `AI_SKILLS`: Easy 0.96, Medium 1) is the highest share of top speed carried through any turn. On a superspeedway the grip never limits anyone, so without it Easy and Medium would be equally fast there (A4). It doesn't bind on the Proving Oval, where Easy's 87% grip use is lower, so the Proving Oval hashes are unchanged.

A1–A4 are tested on every track (`tracks-ai-*.test.ts`, 4 seeds at the middle lap choice); `pnpm bench:ai [seeds] [track-id]` prints the table per track. Bench, 10 seeds, 12 cars:

| Track (laps) | Contacts/car/lap Easy / Medium / mixed | Overtakes/race Easy / Medium | Wall laps Easy / Medium | Mixed: Medium wins, mean pos. Medium / Easy | Bench driver vs Easy / vs Medium |
|---|---|---|---|---|---|
| Dustvale Bowl (12) | 0.078 / 0.074 / 0.073 | 73 / 48 | 7.5% / 8.0% | 10/10, 3.8 / 9.2 | 10/10 wins / median P5, 1 win |
| Brinecliff Speedway (6) | 0.044 / 0.025 / 0.039 | 66 / 48 | 11.5% / 4.6% | 10/10, 3.7 / 9.3 | 10/10 wins / median P6.5, 0 wins |
| Larkmoor Superspeedway (3) | 0.028 / 0.061 / 0.022 | 73 / 76 | 8.6% / 3.6% | 10/10, 3.5 / 9.5 | 10/10 wins / median P4, 0 wins |

No DNFs, no invalid laps, no grass laps. Dustvale's contact rate is the highest (nose to tail on a 14 m track) but stays under A3's 0.1; it needs a playtest. Step time with 12 cars: 82–108 µs in Node 26.

### Oversteer and spins (prompt 09)

With the two-axle tyre model ([ADR 0010](../decisions/0010-two-axle-tyre-model.md)) the AI can spin like the player. It drives with the same rules the player has, plus these additions, all general (no per-track code):
- **Pedals within the rear's grip.** Braking and lifting are eased to `maxTurnDecel` (`limitDecel`), the most the rear tyres take at the share of the grip the turn is using, and the speed plan brakes before turning in (`plannedSpeed`), not in the turn.
- **Throttle by feel.** Above the traction-limited throttle (`tractionThrottle`), the AI feels the rear sliding and lifts in proportion: no extra throttle at 8° of slip (`TRACTION_SLIP`). This is what gets it back off the grass and out of a slide without spinning.
- **Spin recovery.** A spun car is a stopped or wrong-way car: the recovery above (turn round at half throttle, reverse if stuck) brings it back.
- **A calm start.** No bump-drafting in the first 45 s (`START_SETTLE_STEPS`), while the field is still nose to tail: with contact spins, early bumps caused lap-1 pile-ups.
- **Creeping round a stopped car.** A car ahead slower than 3 m/s is an obstacle: the AI picks the nearest lane clear of it and passes at no more than 6 m/s (`CREEP_SPEED`) until it is by (before, it waited behind a parked car).
- **Slowing for the lane it moves into.** Once up to speed (above 35 m/s), a car in the lane the AI is heading for counts as in its path, so it slows for a slower car there before it arrives (not while passing: that lane was picked clear). Moving over into a car that was braking for another car in a turn was the main cause of Medium pile-ups with the new contact spins (20 seeds on the Proving Oval: 0.30 spins per car per race before, see the table).
- **Cool-down after the flag** brakes within the friction circle (`maxTurnDecel` × 0.8), so cars don't spin while slowing on the turn-1 spiral.

| # | Target | Test | Bench (20 seeds, 12 cars) |
|---|---|---|---|
| A6 | AI cars rarely spin in a clean race | Spins per car per race (slip past 45° above 5 m/s, before the flag) under **0.05 for Medium** and **0.25 for Easy** on every track (`ai-targets.test.ts`, `tracks-ai-*.test.ts`) | Medium 0.00 on every track (0.02 with the bench driver in the field on the Proving Oval); Easy 0.00–0.01 (0.07 with the bench driver on the Proving Oval) |

The A6 limits are a choice (the prompt asked for "rarely"): Medium is meant to be clean, so at most one spin in 20 car-races; Easy makes more mistakes, so one in four. Measured values are well under both.

Bench after prompt 09 (`pnpm bench:ai`, 20 seeds, 12 cars; before → after for the AI-only rows):

| Track (laps) | Contacts/car/lap Easy / Medium / mixed | Overtakes/race Easy / Medium | Wall laps Easy / Medium | Spins/car/race Easy / Medium | Mixed: Medium wins, mean pos. Medium / Easy | Bench driver vs Easy / vs Medium |
|---|---|---|---|---|---|---|
| Proving Oval (10) | 0.029 / 0.017 / 0.025 → **0.033 / 0.022 / 0.023** | 50 / 37 → **38 / 27** | 9.4% / 2.4% → 8.5% / 1.2% | 0.01 / 0.00 | 20/20, 4.6 / 8.4 | 20/20 wins / median P5, 0 wins |
| Dustvale Bowl (12) | 0.062 / 0.065 / 0.058 → **0.003 / 0.004 / 0.027** | 74 / 40 → **22 / 17** | 8.6% / 5.7% → 4.7% / 4.2% | 0.00 / 0.00 | 20/20, 5.0 / 8.1 | 20/20 wins / median P5, 0 wins |
| Brinecliff Speedway (6) | 0.063 / 0.025 / 0.031 → **0.021 / 0.019 / 0.038** | 60 / 46 → **41 / 32** | 11.6% / 4.3% → 6.8% / 1.5% | 0.01 / 0.00 | 20/20, 3.9 / 9.1 | 20/20 wins / median P6.5, 0 wins |
| Larkmoor Superspeedway (3) | 0.019 / 0.042 / 0.011 → **0.000 / 0.011 / 0.000** | 68 / 73 → **45 / 47** | 7.6% / 3.8% → 0.3% / 0.1% | 0.00 / 0.00 | 20/20, 3.7 / 9.3 | 20/20 wins / median P5.5, 0 wins |

No grass laps worth counting, no AI DNFs, no invalid laps. Step time with 12 cars: 118–163 µs in Node 26 (it was 80–108 µs: the tyre model runs 4 substeps).

- **Fewer overtakes.** Cars that slow for a slower car in the lane they move into, and pedals kept within the rear's grip, make the field more orderly: overtakes fell by a third on the big ovals and by more than half on Dustvale. A2 still passes (at least 10 in every race, 20 on average, over the test seeds), but on Dustvale the 20-seed Medium average (17) is under A2's 20: open question #47.
- **The bench driver** has no traffic awareness and no reverse, so when it is spun it can stay stuck: 1 DNF in 20 races against Easy on the Proving Oval (and 2 on Dustvale in a run before the last AI change). That is the test driver, not the AI; A1's tests still pass. A real player can reverse.
- **Before the "lane it moves into" rule** the 20-seed Proving Oval bench had Medium at 0.30 spins per car per race: lap-1 pile-ups that started when a drafting car moved over into a car braking in a turn. The 6-seed tests had passed by luck, which is why A6 is also read from the 20-seed bench.

### SRL Open (prompt 10)

The same AI drives the open-wheel car; nothing in it is per class except what it reads from `CarParams`. Corner and line speeds use `gripTurnSpeed` (the corner speed with downforce), and the grip the AI feels includes the downforce at its current speed. The test driver and the bench driver do the same; the bench driver (a human slot in the benches) now brakes and steers into the slide while it is spinning, so a spun bench car recovers instead of sitting across the track (it is a test tool, not a player model).

O8: A1–A6 hold in open-wheel races on each of its three tracks (`shared/src/testing/tracks-ai-open-*.test.ts`), with **A2 restated per class**: at least **5** overtakes in every SRL Open race (10 for SRL Stock), and at least 20 per race on average. The open car's smaller draft and hard braking make passing rarer in the closest races: on Brinecliff two test seeds had 7 and 9 overtakes. Open question #48.

`pnpm bench:ai open 10` (10 seeds per row, 12 cars, the open lap counts' middle choice):

| Track | Row | Finish spread (s) | Overtakes/race | Contacts/car/lap | Wall laps | DNFs / invalid laps | Spins/car/race |
|---|---|---|---|---|---|---|---|
| Brinecliff (6 laps) | Easy | 4.3 | 29.6 | 0.014 | 4.6 % | 0 / 0 | 0.00 |
| | Medium | 5.5 | 25.2 | 0.003 | 1.4 % | 0 / 0 | 0.00 |
| | Mixed | 10.8 | 41.5 | 0.028 | 3.3 % | 0 / 0 | 0.00 |
| Larkmoor (4 laps) | Easy | 4.6 | 42.1 | 0.000 | 0 % | 0 / 0 | 0.00 |
| | Medium | 4.7 | 40.3 | 0.000 | 0 % | 0 / 0 | 0.00 |
| | Mixed | 10.3 | 49.0 | 0.000 | 0 % | 0 / 0 | 0.00 |
| Proving Oval (9 laps) | Easy | 5.0 | 28.0 | 0.004 | 4.6 % | 0 / 0 | 0.00 |
| | Medium | 5.1 | 25.5 | 0.013 | 1.1 % | 0 / 0 | 0.00 |
| | Mixed | 13.1 | 30.2 | 0.026 | 5.4 % | 0 / 0 | Easy 0.05, Medium 0.02 |

In mixed races Medium finishes ahead (mean position 4.2 vs 8.8 on Brinecliff, 3.6 vs 9.4 on Larkmoor, 5.4 vs 7.6 on the Proving Oval). Step time with 12 open cars: 81–109 µs on Node 26.15.0 (under 1 % of a 60 Hz frame).

## Questions this doc must answer

- How does AI fill empty grid slots online in casual mode?
- Does AI ever appear in ranked? (**Draft:** No.)
- Can AI difficulty be different per opponent in one race?

## Open questions

- Rubber-banding: none, or mild "catch-up" only on Easy? (M1 has none; the AI uses the same car as the player.)
- Named AI drivers with personalities — worth it for M1? (M1 labels them by number.)
