# Data model

> **Status: Draft.** Planned entities only — prose and tables, no SQL. Field types are indicative.

## Entity overview

```mermaid
erDiagram
    PLAYER ||--|| PROFILE : has
    PLAYER ||--o{ OWNED_CAR : owns
    PLAYER ||--o{ OWNED_COSMETIC : owns
    PLAYER ||--o{ RATING : "has per season/class"
    PLAYER ||--o{ RACE_PARTICIPANT : "takes part"
    RACE ||--|{ RACE_PARTICIPANT : includes
    SEASON ||--o{ RATING : scopes
    SEASON ||--o{ RACE : contains
    CAR_MODEL ||--o{ OWNED_CAR : "instance of"
    TRACK ||--o{ RACE : "raced on"
```

## Entities

### Player (account)
| Field | Type | Notes |
|---|---|---|
| id | ID | Stable, never reused |
| account_type | enum | guest / registered |
| auth_providers | list | email, OAuth, Steam (later) |
| created_at, last_seen_at | time | |
| status | enum | active / banned / deleted |

### Profile
| Field | Type | Notes |
|---|---|---|
| player_id | ID | |
| display_name | text | Moderated, unique per region? (open) |
| level, xp_total, prestige | number | XP is the source; level is derived from the curve in `shared/` |
| credits, premium, season_tokens | number | Changes only via server transactions |
| settings, bindings | JSON-like | Last write wins |
| selected_car, selected_cosmetics | refs | |

### Car model (content) / Owned car
| Field | Type | Notes |
|---|---|---|
| car_model.id, class, base_stats | — | Content data, versioned |
| owned_car.player_id, car_model_id | refs | |
| owned_car.upgrade_levels | per stat | Ignored in ranked (spec) |
| owned_car.livery | ref | Cosmetic |

### Cosmetic / Owned cosmetic
Type (paint, livery, decal, trail, badge, title), rarity, source (level, shop, ranked season X), acquired_at.

### Track (content)
id, name (original), type, length, theme, version, checkpoint list, ranked_eligible.

### Race
| Field | Type | Notes |
|---|---|---|
| id | ID | |
| mode | enum | quick, time_trial, career, casual, ranked, private |
| track_id, car_class, laps, conditions | — | |
| season_id | ref | Ranked only |
| region, server_id | — | Online only |
| started_at, ended_at | time | |
| validation_status | enum | pending / valid / invalid / under_review |
| replay_ref | ref | Optional stored replay |

### Race participant (result)
player_id, race_id, finish_position, total_time, best_lap, dnf/quit flag, xp_awarded, credits_awarded, rating_before, rating_after, flags (reported, suspicious).

Keeping rating_before/after per race allows **reversing** rating changes from races later proven cheated.

### Season
id, number, start/end dates, track rotation, reset parameters, reward table.

### Rating
| Field | Type | Notes |
|---|---|---|
| player_id, season_id, car_class | refs | One row per player per season (per class, if per-class queues) |
| mu, sigma | number | Hidden model values (see [ranked.md](../systems/ranked.md)) |
| visible_sr, tier, division | — | Derived |
| placement_races_left | number | |
| peak_tier | — | For season rewards |
| last_ranked_race_at | time | For decay |

### Other planned entities
Leaderboard entries (time trial per track/week), challenges and progress, reports, sanctions, purchases/transactions ledger, friends/parties (later).

## Rules

- Currency and XP change only through **server-side transactions** with a ledger entry (who, why, amount, race_id).
- Content (cars, tracks, cosmetics) is versioned data, not hard-coded.

## Open questions

- Ratings per car class or one per season?
- Retention period for replays (storage cost).
- Display names: unique globally or name + tag (e.g. Name#1234)?
