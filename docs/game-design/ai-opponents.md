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
| Preferred lane | Picked from the seed at the start; the AI returns to it when the lane is free. Lane changes are smooth (3 m/s sideways). |
| Speed control | Plans the speed for the turns ahead from curvature, banking and grip (`v = √((grip + banking bonus) × radius)`), assuming 4 m/s² of slowing. Skill (`gripUse`) decides how close to that limit it goes. |
| Drafting | On a straight with a car up to 40 m ahead, it tucks in behind (chance per decision = `draftUse`) and closes to a 2 m gap. |
| Passing | Pulls out when within 10 m with a run (in the draft or closing), with at least 80 m of straight left, into a lane that is free. It gives the pass up and tucks back in if it is not alongside 40 m before the turn, or if the lane closes. |
| Traffic awareness | Never steers into a car alongside (keeps 2.7 m centre to centre); keeps a following gap (6 m + 0.1 s × speed; 0.08 s before prompt 05) behind a car in its path, also while it is still behind it during a lane change. |
| Mistakes | Small and short: a late lift (+3.5% grip use for 2 s), running 1.5 m wide in a turn (2.5 s), or a missed draft (5 s). Easy makes them more often. |
| Recovery | Facing the wrong way: turns round at half throttle. Stopped for 1.5 s: reverses for a moment, then carries on. Grass and wall: the normal line pulls it back (tests: back up to speed in under 8–12 s). |

Not built yet: **defending** (blocking the inside before a turn) and personalities. They are not part of prompt 03.

### Difficulty table (`AI_SKILLS` in `shared/src/ai/skill.ts`)

| Level | Line accuracy (`lineWander`) | Reaction (`reactionSteps`) | Turn speed (`gripUse`) | Draft usage (`draftUse`) | Mistakes per minute |
|---|---|---|---|---|---|
| Easy | Loose: ±1.2 m | Slow: 24 steps (0.4 s) | 92% of the limit | Rarely: 0.3 | Often: 3 |
| Medium | Good: ±0.5 m | Normal: 12 steps (0.2 s) | 99% of the limit | Sometimes: 0.5 | Sometimes: 1 |

### Targets

Each target is an automated test (`shared/src/testing/ai-finish.test.ts`, `ai-targets.test.ts`). `pnpm bench:ai` prints the full benchmark (20 seeds per row by default). "Bench driver" = the best prompt-02 solo bench driver (centre lane, lift to 95% from 1.5 s before a turn), with no traffic awareness, starting last.

| # | Target | Test | Bench (20 seeds, 12 cars, 10 laps) |
|---|---|---|---|
| A1 | In a 10-lap race with 11 AI cars every car finishes with only valid laps | 20 seeds (Easy and Medium alternating), bench driver included | 0 DNFs, 0 invalid laps in all 100 bench races |
| A2 | Overtakes happen | ≥ 10 in every race, ≥ 20 per race on average (6 seeds) | 76 per race (Easy), 70 (Medium); position swaps between pairs, sampled once a second |
| A3 | Contact is rare | < 0.1 contacts per car per lap (6 seeds) | 0.072 (Easy), 0.087 (Medium): about one touch per car every 11–14 laps. Mixed fields: 0.12 (bigger speed differences). Prompt 05: the eased banking raised these to 0.087 / 0.122 (many of the extra touches were cars running into one that had just taken the flag); a following gap of 0.1 s × speed (was 0.08) brought them back under 0.1 |
| A4 | Medium beats Easy in mixed races | Medium's mean position is better in every race, and a Medium car wins (6 seeds) | Medium wins 20/20; mean position Medium 3.5, Easy 9.5 |
| A5 | The bench driver from the back wins most races against Easy and finishes mid-pack against Medium | Wins > half vs Easy; median position 4–9 of 12 vs Medium, at most one win | Easy: wins 20/20. Medium: median P4.5 (best P3, worst P10), 0 wins |

Finish spread (winner to last car): 5.8 s (Easy), 5.5 s (Medium) over 10 laps. Laps with a wall touch: 9% (Easy), 6% (Medium), mostly "running wide" mistakes on the outside lane. No laps on the grass.

**Tuning notes.** Medium started at 96% grip use and 0.7 draft use, and the bench driver beat it too easily (P1–P5). At 99% the bench driver ends mid-pack. Contacts halved (0.13 → 0.06 per car per lap) once the AI also kept its following gap to a car it was still behind during a lane change. Earlier it only did that for cars on its target line.

## Questions this doc must answer

- How does AI fill empty grid slots online in casual mode?
- Does AI ever appear in ranked? (**Draft:** No.)
- Can AI difficulty be different per opponent in one race?

## Open questions

- Rubber-banding: none, or mild "catch-up" only on Easy? (M1 has none; the AI uses the same car as the player.)
- Named AI drivers with personalities — worth it for M1? (M1 labels them by number.)
