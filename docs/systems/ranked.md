# Ranked system

> **Status: Draft.** Recommendations are proposals for the owner to accept or change. The final rating algorithm choice gets its own ADR.

## Purpose

Ranked measures **skill** and matches players of similar skill. It is completely separate from player level (see [Level vs rank](#level-vs-rank) and [leveling.md](leveling.md)).

Ranked must be: **fair** (spec cars, fixed rules, server-checked results), **understandable** (clear tiers, visible progress), and **hard to abuse** (smurfing, boosting, cheating).

## Ranked race rules – Draft

| Rule | Draft value |
|---|---|
| Grid size | 6–12 players, no AI |
| Cars | Spec car per class (equal stats, cosmetics only) |
| Tracks | Fixed seasonal rotation, random pick per match (or vote from 3) |
| Race length | ~4–6 minutes |
| Assists | Visual/input assists only (see [controls.md](../game-design/controls.md)) |
| Quitting | Counts as last place + short queue cooldown |
| Disconnects | Grace period to rejoin; otherwise counts as last |
| Entry requirement | Account (not guest) + player level 10 (anti-smurf, learn the basics first) |

## Rating model

A race is a **free-for-all with up to 12 players**, not a 1v1. That is the key requirement for the rating model.

### Options compared

| | **Elo (pairwise)** | **Glicko-2** | **TrueSkill** | **Weng-Lin / OpenSkill** |
|---|---|---|---|---|
| Built for | 1v1 | 1v1 | Teams and free-for-all | Teams and free-for-all |
| Multiplayer races | Split race into N−1 pairwise results per player | Same pairwise split; designed for "rating periods", awkward per race | Native | Native |
| Tracks uncertainty | No (one number) | Yes (rating deviation + volatility) | Yes (μ, σ) | Yes (μ, σ) |
| New players settle fast | No, needs tuning of K | Yes | Yes | Yes |
| Ease of explaining | Very easy | Medium | Hard | Hard |
| Licensing | Free | Free | Patented / trademarked by Microsoft — avoid | Open (published paper, open-source libraries) |
| Compute cost | Trivial | Low | Low | Low |

**Elo (pairwise), plain maths.** Expected score of A vs B: E = 1 / (1 + 10^((R_B − R_A) / 400)). After the race, for each other driver B: actual S = 1 if A finished ahead, 0 if behind. New rating R_A' = R_A + (K / (N − 1)) × Σ (S − E). Simple, but one number cannot say "we're not sure yet", so placements and returning players are handled badly.

**Glicko-2** adds a rating deviation (RD) that shrinks as you play and grows when inactive, which fixes the "new player" problem, but it is built around batches of games and 1v1 results, so a 12-car race still has to be faked as 11 duels.

**Weng-Lin (OpenSkill)** keeps a skill estimate μ and an uncertainty σ for each player and updates all players of a free-for-all from the finishing order in one step. It behaves like TrueSkill without the licensing problem.

### Recommendation – Draft: **Weng-Lin (OpenSkill-style) Bayesian rating**

- **Why:** it handles 12-player races natively (no pairwise hack), tracks uncertainty (fast placements, sensible return after a break), is open to use, and is cheap to compute on the server.
- **Fallback:** Glicko-2 with pairwise decomposition if the team prefers a more widely known system.
- **Not Elo:** too slow to place new players and no notion of uncertainty.
- The update rules live in `shared/` (so the client can show "expected change") and run **only on the server** for real results.

### Hidden skill vs visible rank

- **Hidden MMR** = the rating model's μ and σ. Used for matchmaking.
- **Visible skill rating (SR)** = a conservative estimate, **SR = μ − 3σ**, scaled to a friendly range (e.g. 0–3000). It rises as you win *and* as the system becomes more certain about you.
- **Tier** is read from SR (table below). Players see tier, division and a progress bar; the exact μ/σ stay hidden.

## Tiers and divisions – Draft

Generic metal names for now; final names can be themed later (original names only).

| Tier | Divisions | SR range (draft) | Target share of players |
|---|---|---|---|
| Bronze | IV – I | 0 – 999 | ~20% |
| Silver | IV – I | 1000 – 1399 | ~25% |
| Gold | IV – I | 1400 – 1749 | ~25% |
| Platinum | IV – I | 1750 – 2049 | ~15% |
| Diamond | IV – I | 2050 – 2349 | ~10% |
| Champion | Single tier, ranked by SR | 2350+ | ~4% |
| Top 100 (leaderboard) | — | Highest SR per region | <1% |

Ranges are tuned after real data so the shares roughly match. Promotion is immediate when SR crosses a boundary; a small **demotion buffer** (e.g. 25 SR) stops flickering between divisions.

## Placement matches – Draft

- **5 placement races** per season (first season and each new season).
- New accounts start at the population mean μ with high σ; each placement race moves them a lot.
- Tier is hidden until placements are done, then revealed with a short animation.
- Placement results are capped at **Diamond IV** — Champion must be earned in normal ranked play.

## Seasons and resets – Draft

```mermaid
timeline
    title Ranked season (~10–12 weeks)
    Week 0 : Soft reset : Placement races
    Weeks 1–10 : Ranked play : Weekly track rotation
    Final week : Last chance to climb
    Season end : Rewards granted by peak and final tier : Archive leaderboards
```

- **Length:** ~10–12 weeks, aligned with content updates.
- **Soft reset:** μ is pulled part-way toward the mean (e.g. 50%) and σ is raised, so players re-place quickly near their old level. No full wipe.
- Season leaderboards are archived; each profile keeps a history of season results.

## Decay – Draft

- Only **Diamond and Champion** decay.
- After **14 days** without a ranked race, visible SR drops a small amount per day (e.g. 10/day), never below the tier floor of Diamond IV.
- Hidden μ does **not** decay; σ grows slowly with inactivity (the model is less sure), which makes the first races back count more.
- One ranked race resets the timer.

## Matchmaking – Draft

| Step | Rule |
|---|---|
| Queue | Per region and per car class |
| Start range | Players within ±X MMR (start narrow, e.g. one division wide) |
| Widening | Range widens every ~15 s of waiting, up to a cap |
| Max spread | Never more than ~2 tiers between highest and lowest in a race (Champion: tighter) |
| Minimum grid | 6 players; if not reached within ~2–3 min, offer casual instead |
| Party queue (later) | Party uses the highest member's MMR; max party size small (e.g. 2–3) |

Matchmaking quality metrics (queue time, MMR spread per race) are logged from day one.

## Anti-smurf and anti-cheat

| Problem | Measure – Draft |
|---|---|
| Smurfs (good players on new accounts) | Level 10 requirement; high σ means smurfs rise very fast; optional account linking (Steam, email verify) |
| Boosting (playing on someone else's account) | Detect sudden skill jumps, device/IP changes; party MMR rules |
| Win trading / collusion | Detect repeated same-lobby players with suspicious results; region-wide queue makes it hard |
| Cheating (speed hacks, edited results) | Server-authoritative or server-validated races (see [anti-cheat.md](anti-cheat.md)); invalid races give no rating change |
| Quitting / griefing | Quit = last place + cooldown; reports with replay review; repeated wall-riding/ramming detection (later) |

Penalties: warning → ranked ban for the season → account ban. Ratings of victims in a race later proven cheated can be restored (needs result history in [data-model.md](../technical/data-model.md)).

## Rewards – Draft

| When | Reward |
|---|---|
| Placement done | Tier badge on profile |
| Season end – by **peak** tier | Season-exclusive cosmetic (livery/trail/badge) per tier reached |
| Season end – Top 100 | Unique title and animated badge |
| During season | Ranked-only challenges giving season tokens (see [economy.md](../game-design/economy.md)) |

Rewards are **cosmetic only** and **cannot be bought**.

## Level vs rank

Level and rank are **two separate systems** and must stay that way:

| | Level ([leveling.md](leveling.md)) | Rank (this doc) |
|---|---|---|
| Measures | Time and effort | Skill |
| Direction | Only goes up | Goes up and down |
| Resets | Never (prestige is optional) | Soft reset each season |
| Purpose | Reward playing, unlock content | Fair matchmaking, competitive goal |

**Why separate:**
1. **Fair matchmaking.** If grinding raised rank, players with lots of free time would be matched above their skill and lose constantly; skilled newcomers would be stuck below.
2. **Motivation for everyone.** Casual players still progress (level) even if their rank does not move; competitive players get a pure skill measure.
3. **Less tilt.** Losing a ranked race still gives XP, so every race feels worth something.
4. **Harder to abuse.** XP farming can't buy a rank, and rank can't be bought.

The only link: a **minimum level to enter ranked** (a gate, not a formula). Level never feeds into the rating maths.

## Open questions

- Rating model: accept Weng-Lin (OpenSkill-style) or prefer Glicko-2? → write ADR before M5.
- One ranked queue per car class, or one class per season?
- Grid size for ranked (6, 8, 12)?
- Regions at launch (one global queue vs EU / NA / …)? Depends on player count and netcode.
- Final tier names (themed, original)?
- Party queue in ranked: allowed? Max size?
- Should assists be shown next to names in ranked?
