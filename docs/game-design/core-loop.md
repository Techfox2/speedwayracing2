# Core loop

> **Status: Draft.**

## The loop

```mermaid
flowchart LR
    A[Pick mode & car] --> B[Race]
    B --> C[Results]
    C --> D[Rewards: XP, currency, ranked rating]
    D --> E[Level up / unlock / upgrade / customise]
    E --> A
```

**Draft:** Race → results → rewards (XP for everyone, currency, rating change in ranked) → spend/unlock → race again. One full loop should take **3–6 minutes** including menus.

## Loops at three time scales

| Scale | Length | Player goal | Systems involved |
|---|---|---|---|
| Moment-to-moment | Seconds | Hold the line, draft, pass, defend | Physics, controls, AI |
| Session | 15–45 min | Finish challenges, gain a level, climb a division | Leveling, challenges, ranked |
| Long term | Weeks | Unlock cars and cosmetics, reach a season rank, finish a career | Progression, seasons, content updates |

## Questions this doc must answer

- How long is a default race (laps / minutes)?
- What happens between races (results screen length, skip button, "race again" in one click)?
- What does a losing player get? (**Draft:** always XP and some currency; never zero.)
- Where does the first-time player land? (**Draft:** straight into a short race against easy AI, menus after.)

## First session (first 10 minutes) – Draft

1. Load page → short loading → race starts against easy AI (controls shown on screen).
2. Results → first level-up → first unlock shown.
3. Main menu introduced: Race, Championship, Time trial, Garage, Challenges. Ranked locked until a minimum level (see [ranked.md](../systems/ranked.md)).

## Open questions

- Default race length for quick race and ranked.
- Should the first race skip the menu entirely?
- Do we show a "race again with same settings" button by default?
