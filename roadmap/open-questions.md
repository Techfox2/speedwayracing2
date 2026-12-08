# Open questions

Undecided questions that block or shape work. Each has options and who/what decides. When answered, move it to **Answered** with the date and the decision (and ADR link if technical).

## Before coding starts (M0 → M1)

| # | Question | Options | Decides | Needed by |
|---|---|---|---|---|
| 1 | **Pick a final name** | Brainstorm list; check trademarks and domain/store availability | Owner | Before M2 public release (working title until then) |
| 2 | Renderer | Three.js / Babylon.js | Owner, via ADR | M1 |
| 3 | Physics approach | Custom deterministic-friendly physics in `shared/` / engine physics library | Owner, via ADR | M1 |
| 4 | Art direction | Stylised low-poly / clean semi-realistic | Owner | M1 (placeholders OK) |
| 5 | Monorepo tooling | npm workspaces / pnpm workspaces / + Turborepo | Owner, via ADR | M1 |
| 6 | Default race length | Laps per track type; target minutes | Playtests | M1 |

## Before web release (M2)

| # | Question | Options | Decides | Needed by |
|---|---|---|---|---|
| 7 | Business model | Free web + paid PC / free everywhere + cosmetics / ads on web | Owner | M2 (shapes economy) |
| 8 | Mobile browser | Launch target / later / never | Owner + perf tests | M2 |
| 9 | Web hosting | Static host + CDN options | Owner | M2 |

## Before leveling, online and ranked (M3–M5)

| # | Question | Options | Decides | Needed by |
|---|---|---|---|---|
| 10 | Purchasable XP boosts | Yes / no | Owner (pillar 3 check) | M3 |
| 11 | Level cap and prestige | 50 + prestige / higher cap / endless | Owner | M3 |
| 12 | Backend | Node + Postgres / Supabase / both | Owner, via ADR | M4 |
| 13 | Netcode model | Server simulation / client + validation, per mode | Owner, via ADR | M4 |
| 14 | Grid size online | 8 / 12 / 16 | Tests (performance, bandwidth) | M4 |
| 15 | Guest online play | Allowed / offline only | Owner | M4 |
| 16 | Rating algorithm | Weng-Lin (OpenSkill-style) / Glicko-2 | Owner, via ADR | M5 |
| 17 | Ranked structure | Queue per car class / one class per season | Owner | M5 |
| 18 | Regions at launch | One global / EU + NA / more | Player numbers | M5 |

## Before PC release (M6)

| # | Question | Options | Decides | Needed by |
|---|---|---|---|---|
| 19 | PC wrapper | Tauri / Electron | Owner, via ADR (after OS tests) | M6 |
| 20 | Stores | Steam / itch.io / both | Owner | M6 |

## Answered

*(none yet)*
