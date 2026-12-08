# Accounts and saves

> **Status: Draft.**

## Account types – Draft

| Type | How | Can do | Saves |
|---|---|---|---|
| **Guest** | No sign-up; local ID | Quick race, time trial (local), career, casual online (maybe) | Local storage (browser) / local file (PC) |
| **Account** | Email or OAuth (Google, Discord…); Steam login on PC (later) | Everything, including ranked and leaderboards | Cloud |

- A guest can **upgrade to an account** at any time; local progress is merged into the new account once (server re-checks what it can).
- Ranked and global leaderboards require an account (see [ranked.md](ranked.md)).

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
- Display names are moderated (filter + report).

## Open questions

- Which login providers at launch?
- Do guests get online play at all, or only offline modes?
- Steam account linking: required on Steam build, or optional?
- Minimum age and parental consent requirements.
