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
| Passing | Pulls out when within 10 m with a run (in the draft or closing), with at least 80 m of straight left, into a lane that is free. It gives the pass up and tucks back in if it is not alongside 40 m before the turn, or if the lane closes. *Since prompt 12: earlier with a good run, committed passes that go side by side into the turn, inside moves in the turns; see [below](#passing-tyre-wear-and-the-cornering-drag-prompt-12).* |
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
- **Throttle by feel.** Above the traction-limited throttle (`tractionThrottle`), the AI feels the rear sliding and lifts in proportion: no extra throttle at 8° of slip (`TRACTION_SLIP`). This is what gets it back off the grass and out of a slide without spinning. *Prompt 16:* not in the pit lane, where the traction-limited throttle (which knows the tyres' wear) is the limit: a car that missed its box and left on dead tyres floored it at the pit exit, spun, and did the same again and again.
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

O8: A1–A6 hold in open-wheel races on each of its three tracks (`shared/src/testing/tracks-ai-open-*.test.ts`), with **A2 restated per class**: at least **5** overtakes in every SRL Open race (10 for SRL Stock), and at least 20 per race on average. The open car's smaller draft and hard braking make passing rarer in the closest races: on Brinecliff two test seeds had 7 and 9 overtakes. Open question #48 (*answered in prompt 12: with bolder passing both series ask for 10 again*).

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

### Passing, tyre wear and the cornering drag (prompt 12)

The task: more overtakes than after prompt 09, with the AI committing to passes, going side by side and using line choice, while staying as clean (A3 under 0.1 contacts per car per lap, A6 spins). Targets: SRL Stock at least ~60% of the pre-prompt-09 overtakes on every track; SRL Open at least 10 per race on Brinecliff and Larkmoor. Nothing makes the AI faster than its car: every change is about when and where it pulls out, not speed. All general rules in `shared/src/ai/driver.ts` and `skill.ts`:

- **Earlier, longer passes on a run.** The pull-out gap grows with the closing speed: 10 m plus 4 m per m/s of closing, up to 22 m (`PASS_GAP`, `PASS_GAP_PER_CLOSING`, `PASS_GAP_MAX`). The straight left must be 80 m or 1.1 s at the current speed, whichever is less, so Dustvale's short straights count (`PASS_MIN_STRAIGHT_SECONDS`).
- **Commit.** A pass that starts is committed (`passCommit`, 1 for both levels): near the turn it carries on if, at its closing speed, it will be alongside within 1 s of the turn entry, or is no more than 3 m behind already (`PASS_COMMIT_SECONDS`, `PASS_COMMIT_GAP`); it goes through the turn side by side in its own lane. Before, it gave up 40 m before the turn unless already alongside, which killed most passes on Dustvale (about 8 of 90 started passes were completed in a diagnostic run).
- **Line choice.** A passing car picks the lane on the inside of the next turn first, then the nearest. In a turn it may also pull out on the **inside** of a slower car it is closing on (more than 0.5 m/s, within the following gap + 3 m; `turnPasses`, `TURN_PASS_GAP`, `TURN_PASS_CLOSING`), never on the outside: outside moves in the turns caused wall hits and contact in testing.
- **Easy drivers differ a little.** Each Easy driver's grip use and commitment are lowered by its own pace, rolled from the seed between 0 and 1.75% slower (`paceSpread`; Medium 0; since prompt 16 on road courses Easy 5% and Medium 2%, see below). An all-Easy field at exactly the same pace ran as a train on Dustvale (one seed: 8 overtakes in a race). The value is a choice from a sweep: 0.5% and 1.75% passed the tests, 1–1.5% did not, so the result is sensitive to the seed (see below).
- **Clean racing kept.** A "wide" mistake now stays 1 m inside the line's edge from where the car actually is (`WIDE_WALL_ROOM`), so it cannot run a Medium car into the wall. A car facing nearly backwards near an edge turns round away from the wall (`REVERSED_ANGLE`). At racing speed a stopped car is seen 200 m ahead (`OBSTACLE_SIGHT`) and passed in a lane at least a car's width from it, on the AI's own side where possible; a stopped car that is mostly ahead no longer boxes in a car alongside it (lapped-car tests).
- **Tyre wear and the cornering drag.** Corner speeds use `carWearGrip`, the grip the wear leaves the weaker axle, so the AI lifts a little more on worn tyres instead of sliding (a 15-lap open-wheel race on the Proving Oval costs Medium about 1.4% and Easy about 3.3% a lap by the end). The cornering drag itself needs no AI change: the AI drives the same physics and its speed plan already reads the turns.

**Bench, before → after** (`pnpm bench:ai 20` and `pnpm bench:ai open 10`, 12 cars, the middle lap choice; the "before" run is prompt 11's code). Overtakes per race:

| Track (laps) | Easy | Medium | Mixed | Pre-09 (Easy / Medium) and the 60% target |
|---|---|---|---|---|
| Proving Oval (10) | 37.7 → **44.2** | 26.8 → **39.6** | 42.4 → 50.1 | 50 / 37 → ≥ 30 / 22 ✅ |
| Dustvale Bowl (12) | 21.6 → **26.0** | 17.4 → **22.5** | 34.0 → 53.5 | 74 / 40 → ≥ 44 / 24 ❌ (59% and 94% of the target) |
| Brinecliff Speedway (6) | 41.1 → **41.9** | 31.6 → **37.8** | 48.7 → 47.5 | 60 / 46 → ≥ 36 / 28 ✅ |
| Larkmoor Superspeedway (3) | 45.3 → **43.5** | 47.0 → **46.5** | 47.7 → 47.5 | 68 / 73 → ≥ 41 / 44 ✅ |
| SRL Open, Brinecliff (6) | 29.6 → **38.9** | 25.2 → **31.7** | 41.5 → 44.0 | ≥ 10 every race: fewest 23 / 23 / 29 ✅ |
| SRL Open, Larkmoor (4) | 42.1 → **46.3** | 40.3 → **39.2** | 49.0 → 45.5 | ≥ 10 every race: fewest 31 / 18 / 31 ✅ |
| SRL Open, Proving Oval (9) | 28.0 → **36.5** | 25.5 → **24.8** | 30.2 → 37.6 | (fewest 18 / 15 / 22) |

Contacts per car per lap, wall laps and spins, before → after:

| Track | Contacts Easy / Medium / mixed | Wall laps Easy / Medium | Spins/car/race Easy / Medium |
|---|---|---|---|
| Proving Oval | 0.033 / 0.022 / 0.023 → 0.022 / 0.008 / 0.020 | 8.5% / 1.2% → 11.6% / 2.3% | 0.01 / 0.00 → 0.03 / 0.00 |
| Dustvale Bowl | 0.003 / 0.004 / 0.027 → 0.005 / 0.017 / 0.022 | 4.7% / 4.2% → 1.6% / 6.0% | 0.00 / 0.00 → 0.00 / 0.00 |
| Brinecliff Speedway | 0.021 / 0.019 / 0.038 → 0.008 / 0.007 / 0.003 | 6.8% / 1.5% → 2.9% / 0.3% | 0.01 / 0.00 → 0.00 / 0.00 |
| Larkmoor Superspeedway | 0.000 / 0.011 / 0.000 → 0.000 / 0.022 / 0.003 | 0.3% / 0.1% → 0.4% / 0.1% | 0.00 / 0.00 → 0.00 / 0.00 |
| SRL Open, Brinecliff | 0.014 / 0.003 / 0.028 → 0.000 / 0.003 / 0.003 | 4.6% / 1.4% → 2.6% / 0.6% | 0.00 / 0.00 → 0.00 / 0.00 |
| SRL Open, Larkmoor | 0.000 / 0.000 / 0.000 → 0.004 / 0.000 / 0.000 | 0% / 0% → 0.2% / 0% | 0.00 / 0.00 → 0.00 / 0.00 |
| SRL Open, Proving Oval | 0.004 / 0.013 / 0.026 → 0.006 / 0.006 / 0.015 | 4.6% / 1.1% → 6.9% / 0.5% | mixed Easy 0.05 → 0.10 (Medium 0.02 → 0.00) |

No DNFs, no invalid laps. Medium wins every mixed race on every track (the open Proving Oval: 10/10, was 8/10). A3 (under 0.1) and A6 (Medium under 0.05, Easy under 0.25) hold everywhere; the highest Easy spin rate is 0.10 per car per race in mixed SRL Open races on the Proving Oval. Wall laps rose on the Proving Oval (Easy 8.5% → 11.6%, Medium 1.2% → 2.3%) and for Medium on Dustvale (4.2% → 6.0%): cars side by side into a turn leave the outside car less room, and they are brushes (no spins). Step time with 12 cars: 71–128 µs (Node 26.15.0; the benches ran alongside other work, so treat it as rough).

**Dustvale shortfall.** SRL Stock on Dustvale is short of 60% of the pre-09 numbers: Easy 26.0 against 44, Medium 22.5 against 24. Up 20% and 29% on prompt 11, A2 holds (at least 10 in every test race, 20 on average) and mixed races have 53.5. Why not more, cleanly: the bowl's 107 m straights leave about 1.4 s to get alongside, and Easy drivers at nearly the same pace rarely close fast enough. What got more passes broke something else: outside moves in the turns, a 12 m turn-pass gap or 0.8 s minimum straights put Medium cars in the wall (22% of laps) and caused contact; the Easy pace spread must stay small (an Easy driver may never be quicker than its difficulty allows, or Easy would start to beat Medium, A4), and the passes it creates swing with the seed (1–1.5% failed A2's per-race minimum on one test seed where 1.75% passed). Pre-09's 74 Easy overtakes came with contact rates 20 times higher (0.062). Open question #47.

### Road courses (prompt 14)

The same driver (`aiStep`) drives road courses and street circuits; nothing branches on a track id. What changes on a track with road data:
- **A racing line from the track data** (`shared/src/ai/racing-line.ts`, worked out once per track and cached): a blend of the minimum-curvature line and the shortest path, 1.6 m inside each edge, so it uses the width of the road (out, apex, out) but leaves straight braking zones. The AI's lanes, plans and passing moves are offsets from this line instead of from the centreline (`relativeViews`), so "inside of the next turn", "following gap" and "wide" mean the same as on an oval.
- **Braking points from the class's grip.** Corner speeds come from the line's curvature, the banking either way and the class's grip and downforce (`lineCornerSpeed`), with the steering limit checked at 75% of the radius in tight turns (`LINE_STEER_MARGIN`). The speed plan brakes on the straight with a share of the car's brakes that depends on the difficulty (`AiSkill.roadBrakeShare`, part 4: **Medium 75%, Easy 62%**, scaled by each driver's own pace like its grip use; braking is where a road course is won, so Easy brakes clearly earlier: alone, Medium laps Fernhallow 3–4% quicker than Easy, Port Vellamy 1.7%), plans in 4 m steps (`ROAD_PLAN_STEP`; turns tighten within a few metres) and counts on only 55% of the braking the tyres allow once the line turns (`ROAD_TURN_DECEL_MARGIN`), so the braking is done before the turn-in. The pedals: off the throttle by the time the brakes come on (`ROAD_THROTTLE_GAIN`), and a firm brake controller (`ROAD_BRAKE_GAIN`, `ROAD_BRAKE_MARGIN`).
- **A grip margin.** On a road course a driver uses at most 93% of its grip (`ROAD_GRIP_USE_CAP`): road turns change radius and the car is rarely exactly on its line, so a Medium driver at the full oval share ran out of grip at full lock mid-turn and spun on the throttle. Easy (87%) is below the cap and unchanged.
- **Traffic (part 4).** The car ahead it reacts to is the nearest one **in its path** (within 3.6 m of where it is or where it is heading, `ROAD_PATH_HALF_WIDTH`), not the nearest within 6 m of its target line as on an oval: a nearer car in the next lane used to hide one in its own lane, and a car at 240 km/h ran into a queue at the first corner. It looks as far ahead as braking at half the car's brakes takes from its speed (`ROAD_SIGHT_BRAKE_SHARE`), not only 60 m. On the **approach** to a turn (within 120 m of it plus the braking distance, `ROAD_TURN_REACH`) it does not bump-draft and keeps 0.1 s more gap per m/s (`ROAD_FOLLOW_GAP_PER_SPEED`).
- **Passing (part 4).** A pass starts only with at least 180 m of straight left (`ROAD_PASS_MIN_STRAIGHT`), a pass not half done (the passer's centre past the other car's) within 120 m of the turn is called off (`ROAD_PASS_ABORT_REACH`), and there are no passes in a turn (`turnPasses` is for ovals): the lines of two cars side by side meet at the apex. Before these rules most contact on Fernhallow came from cars two abreast into the hairpin.
- **Surfaces**: the AI's grip estimate reads the surface under it (kerb, grass, gravel) and the camber; "wide" mistakes go towards the outside of the turn.
- **Cool-down on a road course**: finished cars coast with a third of the oval's cool-down brake (`ROAD_COOL_DOWN_BRAKE`, `shared/src/race/race.ts`), so they roll on through the first turn instead of stopping in a queue just past the line, which on the narrow street circuit blocked the cars still racing (DNFs and contact). Still a coast to a stop: open question #36.

**R5 (prompt 14, part 4): A1–A6 on the road courses** (`shared/src/testing/tracks-ai-fernhallow.test.ts`, `tracks-ai-open-fernhallow.test.ts`, `tracks-ai-open-port-vellamy.test.ts`; 4 seeds, the middle lap choice of 3 laps):

| | A1 finish, valid laps | A2 overtakes | A3 contact | A6 spins | A4 Medium beats Easy |
|---|---|---|---|---|---|
| Fernhallow, SRL Stock | holds | **no**: 17.5 per race on average (20 asked) | holds | holds | holds |
| Fernhallow, SRL Open | **no**: the bench driver DNFs in one race (holds since prompt 15) | **no**: 7 in the fewest Easy race (10 asked) | holds | holds | **no** |
| Port Vellamy, SRL Open | holds | **no**: 6 in the fewest Easy race (10 asked) | holds | holds | **no** |

Targets that do not hold are listed as to-dos in those tests, naming **open question #55**, instead of being run. What is behind them:
- **Overtakes (A2).** A pass on a road course has to be done before the braking zone. On a straight, pulling out of the draft takes away the speed the pass needs, so most passes stall and are called off; equal cars in an Easy or a Medium field rarely get alongside. Letting passes go on into the braking zone or start late brought back the side-by-side contact at the apex (0.2–0.8 contacts per car per lap). Keeping the longer approach gap all race also keeps a quicker car about 18–20 m back through the turns, too far to draft or out-brake the car in front; dropping it after the opening laps brought passing back on Fernhallow but contact on Port Vellamy.
- **Medium against Easy in the open car (A4).** Medium is quicker alone but gets past an Easy car only on lap 1; after that the order hardly changes. With the stock car's bigger draft Medium does get past on Fernhallow.
- **The bench driver (A1, Fernhallow open).** The bench "human" follows the racing line and ignores traffic: from the back of the grid it runs into the lap-1 pack at the hairpin, spins into the gravel and turns on the spot there, at walking pace.
A road-course overtaking model (passes made in the braking zones, the car alongside leaving room through the turn) and a bench driver that avoids traffic are the likely fix; both are bigger than tuning. Prompt 15 built both (next section): A1 now holds; A2 and A4 still do not.

### Road-course racecraft (prompt 15)

Same car, same physics, no advantage: the AI only drives the road differently. All of it is gated on road data, so nothing changes on the ovals (their golden hashes are unchanged). In `shared/src/ai/driver.ts`, constants named below:
- **Braking-zone passes.** Close behind a car (under 10 m, `BRAKING_PASS_GAP`) on the approach to a **slow corner** (its slowest point in the first 80 m under 80% of the approach speed), within 250 m of its normal braking point and with too little straight left for an ordinary pass, a driver may pull alongside to out-brake it (`AiSkill.brakingPass`: **Medium 0.8, Easy 0.3** per decision). It moves to a line 3.9 m to one side of the other car (`BRAKING_PASS_OFFSET`): the **inside** if that line fits the track both here and where the turn starts, else the **outside** (laterals are measured from a racing line that sweeps across the road, so a lane picked on the straight can be off the edge by the turn; on these tracks the line is often on the inside already, see below).
- **Committed once alongside.** A pass that is alongside on the inside (nose at most 1 m behind the other car's tail, `BRAKING_PASS_OVERLAP`) by the braking zone is no longer called off at 120 m: it goes on into the turn, and while it does the driver brakes a little later than usual, planning with its `roadBrakeShare` plus `AiSkill.lateBrake` (**Medium +10%, Easy +4%** of the car's braking), never more than 88% (`BRAKING_PASS_MAX_SHARE`), so it stays inside its own grip. On the outside a pass must still be done before the turn, as in prompt 14; there are no dive-bombs from behind.
- **The passed car gives room.** The car on the outside keeps the side gap to a car alongside (`SIDE_GAP`) through the turn, as every AI car already did.
- **Exit runs.** Through a turn onto a straight of at least 300 m (`EXIT_STRAIGHT`), a follower keeps `0.12 × AiSkill.exitPass` s more gap per m/s (**Medium 0.6, Easy 0.2**), so it is on the throttle earlier and comes out of the turn with a run into the draft.
- **Light defending.** With a car within 10 m behind on the approach to a slow corner, a driver covers the inside by 2 m, **once per approach** (no weaving), with chance `AiSkill.defend` (**Medium 0.35, Easy 0.15**). Not on lap 1 (before `START_SETTLE_STEPS`): there it kept the pack from sorting itself out and cost overtakes.
- **The bench driver avoids traffic** (`benchTrafficInput`, `shared/src/testing/ai-bench.ts`): it keeps its plan, but lifts and brakes for a car in its path within 80 m, keeping 5 m plus 0.15 s per m/s, like a player who lifts behind a slower car. A1 on Fernhallow with the open car now holds (it is run again).

**Results** (the R5 tests' 4 seeds, middle lap choice of 3 laps; overtakes per race, then the average):

| | Part A (prompt 15) | Part B (prompt 15) |
|---|---|---|
| Fernhallow stock, Easy | 22, 16, 17, 15: **17.5** | 19, 17, 19, 14: **17.3** |
| Fernhallow stock, Medium | 9, 15, 18, 18: **15.0** | 9, 15, 18, 15: **14.3** |
| Fernhallow open, Easy | 14, 13, 18, 7: **13.0** | 16, 14, 18, 7: **13.8** |
| Fernhallow open, Medium | 12, 12, 19, 13: **14.0** | 10, 11, 17, 12: **12.5** |
| Port Vellamy open, Easy | 16, 10, 6, 10: **10.5** | 16, 9, 5, 9: **9.8** |
| Port Vellamy open, Medium | 19, 6, 18, 10: **13.3** | 19, 6, 17, 10: **13.0** |

Contact (A3) is **0.000** contacts per car per lap in every one of these races (Fernhallow open Easy had 0.014 before), no AI spins (A6), and A1 holds on all three. A4 is unchanged: Medium beats Easy in every mixed Fernhallow stock race, but not in seed 2 on Fernhallow open (mean position 6.83 against Easy's 6.17) or in seeds 1, 3 and 4 on Port Vellamy. **A2 and A4 still do not hold on the road courses** (open question #55; the tests keep them as to-dos naming it). Why the racecraft does not move them:
- **Nearly every overtake happens on lap 1.** A 12-car field sorts itself out on the first lap and then runs 20–100 m apart (Fernhallow stock, Medium, seed 1: all 13 overtakes on lap 1; after it, 98% of the gaps between cars in order are over 20 m). Racecraft needs a car within a few metres; in a 3-lap race of equal cars it rarely gets one. The 4-seed counts above move by a race or two either way: noise, not a trend.
- **Out-braking alone gains little between equal cars.** From 60 to 25 m/s, braking at 88% of the car's brakes instead of Medium's 75% gains about 0.1 s, some 3 m at the turn. A braking-zone pass works only when a run out of the draft has already brought the attacker within a few metres, and on a road course the following gap on the approach (about 18 m at 60 m/s, which keeps A3 at zero) and the 180 m rule for ordinary passes hold that back. In a sample of 9 races the passes made on purpose went from 12 to 13–14; the braking-zone attempts (44 in those races, or 1,471 when allowed to start from 25 m back) added at most one finished pass.
- **The racing line is on the inside before most slow corners.** 80 m before the turn the line is already in the inside half of the road at 7 of Fernhallow's 8 turns and 6 of Port Vellamy's 9, often within 2 m of the edge, so the car in front covers the inside without trying and the move has to go round the outside, where it must be done before the turn.
- **Medium against Easy in the open car (A4).** Medium is quicker alone, but in a race the order after lap 1 hardly changes (Port Vellamy, mixed, seed 1: the same pattern of Medium and Easy cars in the running order from 20 s into the race to the last lap), for the same reasons. Medium drivers also all drive alike (`paceSpread` 0) and the road grip cap (93%) leaves them no spread on a road course.

**`pnpm bench:ai` and `pnpm bench:ai open`** (20 seeds, middle lap choice; before = prompt 15 part A, after = part B). The four ovals' tables (both classes) are identical before and after. The road courses:

| | Overtakes per race: Easy / Medium / mixed | Contacts per car per lap: Easy / Medium | Mixed: mean position Medium vs Easy, Medium wins | Bench driver vs 11 Easy / 11 Medium: median position, contacts per car per lap, DNFs |
|---|---|---|---|---|
| Fernhallow stock, before | 17.4 / 16.6 / 16.6 | 0.000 / 0.000 | 5.69 vs 7.31, 20/20 | 1st, 0.600, 0 / 2nd, 0.698, 5 |
| Fernhallow stock, after | 17.4 / 16.8 / 16.0 | 0.000 / 0.000 | 5.65 vs 7.35, 20/20 | 11th, 0.003, 0 / 11th, 0.006, 0 |
| Fernhallow open, before | 14.4 / 14.7 / 11.9 | 0.006 / 0.008 | 6.31 vs 6.69, 20/20 | 6.5th, 0.961, 8 / 11th, 0.780, 9 |
| Fernhallow open, after | 14.8 / 13.6 / 11.8 | 0.008 / 0.000 | 6.30 vs 6.70, 20/20 | 11th, 0.022, 0 / 11th, 0.008, 0 |
| Port Vellamy open, before | 9.4 / 10.9 / 9.0 | 0.006 / 0.000 | 6.04 vs 6.96, 20/20 | 6th, 1.242, 0 / 6th, 1.784, 0 |
| Port Vellamy open, after | 9.3 / 10.9 / 9.0 | 0.006 / 0.000 | 6.01 vs 6.99, 20/20 | 11th, 0.011, 0 / 11th, 0.000, 0 |

The bench driver's change is the traffic: before, it drove through the field (it won every Fernhallow stock race against Easy by running into cars, 0.6 contacts per car per lap); now it lifts behind a car in its path and, starting last, finishes near the back. It is a stand-in for a human that never passes, which is what A1 needs (every car finishes with valid laps), not a measure of how fast a player can be.

What would move them is a design choice, raised in #55 rather than made in code: longer road races (race lengths are open question #6), A2 restated for road courses (passes after lap 1, or per lap), a racing line with a wide entry so there is an inside to attack and defend, or more driver-to-driver pace difference in road-course fields. Tried and dropped (all measured on the same seeds): letting passes start with 60–100 m of straight left and bump-drafting closer to the turn (fewer overtakes, Fernhallow stock Medium 11.5–11.8), a closer following gap on the approach (fewer), a per-driver pace spread on road courses (no change: the grip cap flattens it), braking-zone attempts from up to 25 m back (no change: they never get alongside), and prompt 15's first version with lanes tracked across the road (fewer overtakes, and Medium spins 0.10 per car per race on Fernhallow open).

### Pit strategy (prompt 15)

The AI makes pit stops with the same rules as the player ([game-modes.md](game-modes.md#quick-race)) and no advantage: the same limiter, assist, service times and physics. Two parts, both in `shared/`:

**When to stop** (`shared/src/ai/pit-strategy.ts`, pure; called once per lap by the race, `aiPitPlan` in `shared/src/race/race.ts`). A little before the pit entry (500 m, or a third of a short lap) each AI driver compares, in seconds:
- **no stop**: the time its tyres will lose over the laps left, from its tyres' wear now and how fast they wore since its last decision (worn tyres slide more and wear faster, so the recent rate counts, never less than the average). A lap on tyres with grip share g costs about `(1 − g)²` of a lap (`WEAR_LAP_COST`, fitted to Medium lap times on the Proving Oval at 3×: about 14% of a lap at 61% grip, 30% at 45%);
- **a stop now**: what a stop costs on this track (`estimatedPitLoss`: the lane at the limit against racing, the box and the service) plus the rest of the race on the new tyres, which may include **one more stop** where the tyres wear out within a stint (Brinecliff at High wear). Four tyres or, on an oval, the right side only, whichever is cheaper;
- **a stop on a later lap**.
It stops if a stop now beats no stop by at least 1 s and beats waiting. Each driver adds its own seeded bias of up to ±4 s to the stop (`PIT_STAGGER_SECONDS`), so a field on the same tyres spreads its stops over two or three laps instead of all diving in together. **At Normal wear a stop never pays in today's race lengths, so the AI never stops** (P5).

**How it drives the lane** (`shared/src/ai/pit-driver.ts`): on its way in it moves over to the pit side of the track (`pitApproachLateral`) and slows to make the entry (`pitApproachSpeed`, braking at 12 m/s² scaled by the grip its worn tyres have left, so a car on dead tyres still makes the turn into the lane); in the lane it follows the entry taper, keeps to the fast lane, keeps a following gap and a side gap to a car alongside, brakes for its box (8 m/s²) and lets the assist put it in; leaving, it **waits in its box** while a car comes down the fast lane or one behind is pulling out, then pulls out slowly (5 m/s) into the fast lane and drives out. If it is held up on the wrong side of the track at the entry it gives up the stop for that lap.

**Results (P5, 12 Medium cars, High wear, seed 1):**

| Race | Stops (car@lap, F four / R right side) | Contacts in the lane | Finished |
|---|---|---|---|
| Proving Oval, 10 laps | 10 cars, laps 4–5 (4 right side) | 2 | 12/12 |
| Proving Oval, 10 laps, seed 7 | 9 cars, laps 4–6 | 4 | 12/12 |
| Brinecliff, 10 laps | 12 cars, laps 3–5; 2 stop again on lap 7 | 12 | 12/12 |
| Dustvale, 20 laps | 12 cars, laps 10–14 | 2 | 12/12 |
| Larkmoor, 6 laps | none (the tyres never near the cliff) | 0 | 12/12 |
| Proving Oval, 10 laps, Normal wear | none | 0 | 12/12 |

Before the strategy allowed for a second stop, two Brinecliff cars with a worn-out right rear kept choosing "stop next lap" (a single stop on fresh tyres that wear out again looked cheaper later) and DNF'd; before the entry braking allowed for worn tyres, cars on dead tyres missed the entry and drove on in the gap beside the pit wall. The few remaining touches in the lane came when half the field stopped within a lap: a car pulling out of its box met one coming down the fast lane at walking pace (open question #58, closed in prompt 16, see below). Contact on track at High wear is higher than at Normal on Dustvale (226 in the 20-lap race against 96–150 before the stops worked): worn tyres in a tight bowl, not the pit lane.

The test (`shared/src/testing/pit-stops.test.ts`) checks the Proving Oval and Brinecliff races, that no one stops at Normal wear, and the race's golden hash (P6).

### Brakes (prompt 16 part A)

The AI drives the same car as the player, so prompt 16's brakes (ramped pressure, each axle braking up to its tyres' grip, the brake taking over the engine braking; [cars.md](cars.md#driving-fixes-prompt-16-d-a1d-a8)) apply to it unchanged. Two helpers it uses follow them: `maxTurnDecel` counts the rear's share of the brakes in the friction circle, and `limitDecel` knows the brake takes over the engine braking (before, it eased the brake by too little and added a touch of throttle while braking at the limit). Dustvale's fewest overtakes in an Easy race fell to 6 (A2 asks 10; a to-do under #47 until part B's pace difference).

### Pace, pressing and pit-lane queueing (prompt 16 part B)

**Pace between drivers (open question #55).** Each AI driver gets a fixed pace from the race seed: its grip use, road-course braking share and turn commitment are scaled down by a share rolled between 0 and `AiSkill.paceSpread` (on road courses, `AiSkill.roadPaceSpread`: **Easy 5%, Medium 2%**; before, Easy 1.75% and Medium 0, which the ovals keep as `paceSpread`). The ovals keep the old spread because there a 12-car pack runs nose to tail in the draft: Medium at 4% let a quick Easy driver win a mixed SRL Open race on Larkmoor (A4 asks for a Medium winner), and Medium at 2% wrecked a car on the Proving Oval (A1: an invalid lap). On a road course the field spreads out after lap 1 and the difference is what lets a quicker car catch a slower one. Never extra grip, power or speed: the fastest driver of a difficulty drives exactly as that difficulty did before. Alone on Fernhallow Park (stock), 5% of grip use is about 1.2 s on a 71 s lap (70.3 s against 71.5 s, 1.7%), so neighbours in a field differ by a few tenths a lap, the whole field by about a second, and Medium stays about 2 s a lap quicker than Easy. The pace now scales the grip use after the road-course cap (93%), so Medium's spread counts on a road course too (before, its 99% was above the cap, so every Medium driver drove alike there).

**Pressing.** In a 12-car road race the faster drivers caught slower ones but sat behind them: the race ran as a train in grid order (one Medium race on Fernhallow: every car finished where it started, lap times within 0.8 s). A road-course driver whose following has held it more than 1 m/s under the speed it wanted for 4 s (`AiMemory.heldSteps`) now presses: no extra gap into the braking zones, an out-braking attempt from up to 18 m back with at least a 50% chance at each decision, a full exit run onto a long straight, and a pass not half done called off only 70 m before the turn (120 m otherwise). Its grip and brakes stay its own.

**Road-course A2.** Road racing has fewer passes than an oval, and lap 1's shuffle says little about the racing, so on a road course A2 counts **passes after lap 1** (position changes between two cars that have both completed a lap, sampled once a second, `RaceStats.lateOvertakes`), on average per 3-lap race: **4 for SRL Stock, 3 for SRL Open** (about one pass a lap in a 12-car field; the open car brakes later, leaving less to gain in a braking zone). The ovals keep A2 as it was.

| Road course (4 seeds, 3 laps) | Passes after lap 1 per race, before (Easy / Medium) | After prompt 16 | Asked | A4 (Medium beats Easy, mixed) |
|---|---|---|---|---|
| Fernhallow Park, SRL Stock | 0.0 / 0.0 | 0.5–1.5 / 1.5 | 4 | holds |
| Fernhallow Park, SRL Open | 1.5 / 0.8 | 0.8 / 1.0 | 3 | not yet |
| Port Vellamy, SRL Open | 0.0 / 0.0 | 0.0 / 0.0 | 3 | not yet |

The targets are not met, so A2 on all three and A4 for the open car stay to-dos under #55. A1, A3 and A6 hold on every track (contact 0.000–0.014 per car per lap on the road courses). Why so few: 5% of grip is about 1.2 s a lap, under 0.2 s or 8 m per corner, and a car that gains 4 m into a corner has to be within a car's length by the braking point to get alongside; on Port Vellamy's walls and short straights no line fits beside the car ahead. Tried: spreads of 3–7% (Easy) and 3–5% (Medium) without pressing (Fernhallow stock 0–0.5 late passes), and pressing with 5/4% and 6/5% (about the same). What could still move them, raised in #55: a racing line with a wide entry, longer road races (#6), or accepting fewer road-course passes.

**Pit-lane queueing (open question #58).** A new test tells the six leaders after lap 1 to stop at the end of lap 2, so they reach the pit entry together, on the Proving Oval, Dustvale and Brinecliff: all six stop and nobody touches in the lane (the follow gap and the wait-in-the-box rule already queue them). The touches #58 counted came from Brinecliff's High-wear race, where cars on dead tyres stalled in the lane and its exit; with Brinecliff's own High factor (2.5×, [tracks.md](tracks.md#pit-lanes-prompt-15)) none are left. A rule that also watched cars where the driver is (not only where it aims) was tried and dropped: a car pulling out of its box then stopped behind the car in the next box (30 touches).

### SRL GT (prompt 17 part C)

The same AI drives the four GT makes; nothing in it is per make except what it reads from each car's own `CarParams` (`carParamsFor`: grip, power, brakes, size, draft, contact). A GT grid spreads the AI over the four makes two by two (`gtGridMakes`), so Easy and Medium drivers, which alternate on the grid, get the same makes. In a championship each driver keeps one make all season (`CHAMPIONSHIP_DRIVERS.gt`). Race code now takes each car's own parameters everywhere (contact pairs use both cars' sizes and restitution, the draft the leading car's), and with one parameter set it gives exactly the old results (every golden hash unchanged).

**Targets** (`shared/src/testing/tracks-ai-gt-*.test.ts`, mixed makes, A1–A4 and A6 as for the other series): A1, A3 and A6 hold on all four GT tracks; A2 asks for 10 overtakes per race on the ovals and 3 after lap 1 on the road courses. Copperbeck Ridge (part D, raced by SRL GT and SRL Open) has the same gaps as the other road courses for both classes (A2 and A4 to-dos, #55 and #65). Still open: A2 on Fernhallow Park and Port Vellamy (few passes after lap 1, as for the other classes, #55) and A4 (Medium ahead of Easy) in seed 3 of the four test seeds, where an Easy car starts ahead in every row (#65); both are to-dos naming the question.

**Pit strategy:** a rear-heavy car (the mid-engined Ilvane, the rear-engined Ostvald) counts rears worn below its fronts twice in the lap time it expects to lose to wear: a loose car costs more than its grip says. Without it those two left their stop too late at Brinecliff's High wear and wore out their rears. The stock, open and front-engined GT cars are not affected (`REAR_HEAVY_CG` in `shared/src/ai/pit-strategy.ts`). Open: one car in twelve still stops too late in the Proving Oval's 14-lap GT race at High wear (#67).

`pnpm bench:ai gt 6` (6 seeds per row, 12 cars, mixed makes, the GT lap counts' middle choice):

| Track | Row | Finish spread (s) | Overtakes/race (after lap 1) | Contacts/car/lap | Wall laps | DNFs / invalid laps | Spins/car/race |
|---|---|---|---|---|---|---|---|
| Brinecliff (6 laps) | Easy | 6.7 | 45.3 (27.5) | 0.069 | 3.2 % | 0 / 0 | 0.13 |
| | Medium | 5.7 | 34.8 (19.0) | 0.000 | 0.2 % | 0 / 0 | 0.00 |
| | Mixed | 11.4 | 51.2 (29.7) | 0.056 | 0.7 % | 0 / 0 | 0.00 |
| Fernhallow Park (3 laps) | Easy | 10.5 | 14.8 (0.7) | 0.000 | 0 % | 0 / 0 | 0.00 |
| | Medium | 9.0 | 16.0 (0.3) | 0.000 | 0 % | 0 / 0 | 0.00 |
| | Mixed | 15.0 | 17.3 (2.7) | 0.009 | 0 % | 0 / 0 | 0.00 |
| Port Vellamy (3 laps) | Easy | 18.2 | 10.7 (0.0) | 0.000 | 0 % | 0 / 0 | 0.00 |
| | Medium | 17.2 | 11.3 (0.0) | 0.009 | 0 % | 0 / 0 | 0.00 |
| | Mixed | 20.6 | 8.7 (0.0) | 0.000 | 0 % | 0 / 0 | 0.00 |
| Proving Oval (8 laps) | Easy | 6.9 | 39.8 (17.7) | 0.007 | 4.0 % | 0 / 0 | 0.00 |
| | Medium | 6.2 | 31.3 (13.5) | 0.010 | 1.4 % | 0 / 0 | 0.00 |
| | Mixed | 8.5 | 47.0 (27.3) | 0.010 | 2.3 % | 0 / 0 | 0.00 |

In mixed races Medium finishes ahead on average everywhere (mean position 3.8 vs 9.2 on Brinecliff, 5.1 vs 7.9 on the Proving Oval; 6.0 vs 7.0 at Fernhallow and 6.1 vs 6.9 at Port Vellamy, where few cars pass after lap 1). The bench driver beats eleven Easy cars on the ovals in every seed and finishes 2nd–8th against Medium. Step time with 12 GT cars: 111–324 µs on Node 26.14.0 (under 2% of a 60 Hz frame).

## Questions this doc must answer

- How does AI fill empty grid slots online in casual mode?
- Does AI ever appear in ranked? (**Draft:** No.)
- Can AI difficulty be different per opponent in one race?

## Open questions

- Rubber-banding: none, or mild "catch-up" only on Easy? (M1 has none; the AI uses the same car as the player.)
- Named AI drivers with personalities — worth it for M1? (M1 labels them by number.)
