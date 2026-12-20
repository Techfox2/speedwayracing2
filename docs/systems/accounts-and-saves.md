# Accounts and saves

> **Status: Draft.**

## Account types – Draft

| Type | How | Can do | Saves |
|---|---|---|---|
| **Guest** | No sign-up; local ID | Quick race, time trial (local), career, casual online (maybe) | Local storage (browser) / local file (PC) |
| **Account** | Email or OAuth (Google, Discord…); Steam login on PC (later) | Everything, including ranked and leaderboards | Cloud |

- A guest can **upgrade to an account** at any time; local progress is merged into the new account once (server re-checks what it can).
- Ranked and global leaderboards require an account (see [ranked.md](ranked.md)).

## The local profile (prompt 21)

Before accounts exist, a player's progress lives **on their own computer**, as one JSON document under the storage key `profile` (the web: local storage; the PC app: a file per key in its save folder, prompt 20), with a second copy under `profile.backup`.

- **What it holds:** level XP (the current run), prestige rank, lifetime XP, stats (races, wins, podiums, laps, distance, time raced; also per series), the day's XP record (the short-race XP of the day and the days whose first win was rewarded, for the once-a-day rules), and since version 2 (prompt 21 part B) the **garage** (a loadout per series and SRL GT make: paint, pattern, number style, helmet, sponsor) and the **player card** (name, title, badge), and since version 3 (part C) the **challenges** (today's and this week's progress, and the challenges already paid, so none pays twice), and since version 4 (part D) the **time-trial personal bests** (per track, series and SRL GT make: the lap in steps and the day it was set, and the days whose personal-best XP was paid). Unlocks are not stored: they follow from the level and prestige rank, so a hand-edited save can never wear a locked item (it is drawn in the default).
- **Ghosts** (part D) are kept beside the profile, not in it: one key per track, series and make (`ghost.<track>.<series>[.<make>]`, 2–12 KB each), so a damaged or missing ghost never touches the profile, and an outdated one (older physics) is simply replaced. A ghost has its own format number (`GHOST_FORMAT`).
- **Version and migrations:** the document carries `version` (`PROFILE_VERSION` in `shared/src/progress/profile.ts`). On load, an older version is brought up step by step (`PROFILE_MIGRATIONS`, each step with a test), and a newer version is read as far as this version understands it.
- **Damaged data:** every field is checked on its own and falls back to its default if it is missing or invalid, so one bad value never costs the whole profile ("repaired"). If the main copy is not readable at all, the backup copy is used; with neither, a new profile starts. Storage that throws (private mode) keeps the profile for the session.
- **Moving to an account (M4, draft):** a guest's profile is uploaded once when they create an account. The server treats it as a claim, not a fact: it keeps what it can check (it can recompute XP from races it has validated, with the same rules in `shared/`) and caps what it cannot (e.g. XP from offline races before the account, up to a plausible amount per day played). After that the server is the source of truth and the client caches it.

## Cloud saves

What lives on the server: profile, level/XP, currencies, unlocks, cosmetics, ranked history, settings, bindings. **The server is the source of truth** for anything earned; the client caches it.

Conflict rule (draft): server wins for earned items; for settings, last write wins.

## Cross-play and cross-progression (web ↔ PC)

- **Cross-progression:** same account, same progress on web and PC.
- **Cross-play:** web and PC players race together. Draft: yes, same queues — same game, same physics, same input options.
- Platform shown on profile (optional).

## Privacy and data

- Store as little personal data as possible; follow GDPR/COPPA-style rules (age gate if needed).
- Account deletion and data export available.
- Display names are moderated (filter + report). Today's player-card name is local only and never leaves the computer; the filter and reporting come with online play ([open question #74](../../roadmap/open-questions.md)).

## Open questions

- Which login providers at launch?
- Do guests get online play at all, or only offline modes?
- Steam account linking: required on Steam build, or optional?
- Minimum age and parental consent requirements.
