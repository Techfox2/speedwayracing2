# Economy

> **Status: Draft.** Must follow design pillar 3: **nothing bought gives a performance edge in ranked.**

**Today (prompt 21): no purchases, no currencies, no credits.** The game is free on the web with no purchases, ads or loot boxes; leveling (XP, levels, prestige, cosmetic unlocks) is the only progress track, and it is earned by playing only. Every cosmetic in the garage (prompt 21 part B) comes from a level or a prestige rank; none is sold. **XP boosts cannot be bought** (open question #10, answered for now). Credits and a garage economy are not built; the tables below stay a draft for a later decision.

## Currencies – Draft

| Currency | Earned by | Spent on | Can be bought with real money? |
|---|---|---|---|
| Credits (soft) | Racing, challenges, level-ups | Car upgrades (non-ranked), basic cosmetics, unlocking cars early | No |
| Premium (hard) | Small amounts from levels/season pass | Premium cosmetics | **Open question** |
| Season tokens (maybe) | Ranked and season challenges | Season-exclusive cosmetics | No |

## What can and cannot be bought

| Item | With credits | With real money |
|---|---|---|
| Cosmetics (paint, liveries, effects) | Yes | Maybe (premium cosmetics) |
| Unlock a car early | Yes | **No** (avoid paying to skip) — open question |
| Performance upgrades | Yes (non-ranked only) | **Never** |
| Ranked rating, rank, placement | — | **Never** |
| XP boosts | Earned only (first win of the day) | **No** (prompt 21: no purchases; pay-to-progress is out) |
| Ranked-season exclusive rewards | Earned only | **Never** |

## Earn rates – Draft

| Activity | Credits (relative) |
|---|---|
| Finish a race | 1× base |
| Podium | +50% |
| Win | +100% |
| Clean race (no contact) | +10% |
| Daily challenge | ~3 races' worth (built with XP only, prompt 21 part C: +400 XP, about three races' race XP) |
| Time-trial personal best | built with XP only (prompt 21 part D: +50 XP once per track per day; the time trial pays nothing else) |
| Level-up | ~5 races' worth |

Exact numbers belong in a balancing sheet in [`tools/`](../../tools/README.md), later moved to `shared/` as constants.

## Anti-farming

- Private lobbies and AI-only races give reduced rewards above a daily soft cap.
- Results that fail server validation give no rewards (see [anti-cheat.md](../systems/anti-cheat.md)).

## Questions this doc must answer

- Business model: free-to-play web + paid PC? Free everywhere with cosmetics? (see [vision.md](../vision.md))
- How long to unlock a full class by playing? (**Draft:** 3–6 hours.)

## Open questions

- Is there a premium currency at all?
- Season pass: yes/no, free and paid tracks?
- Ads on web: yes/no?
