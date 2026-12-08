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

## Questions this doc must answer

- How does AI fill empty grid slots online in casual mode?
- Does AI ever appear in ranked? (**Draft:** No.)
- Can AI difficulty be different per opponent in one race?

## Open questions

- Rubber-banding: none, or mild "catch-up" only on Easy?
- Named AI drivers with personalities — worth it for M1?
