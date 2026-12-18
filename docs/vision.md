# Vision

> **Status: Draft.** Proposals below are starting points for the owner to confirm or change.

## Elevator pitch

**Draft:** A fast, readable arcade oval racer you can start in a browser tab in seconds. Pack racing at high speed, drafting to slingshot past rivals, and a last-lap battle every race. Play a 3-minute race for fun, climb levels by playing, and prove your skill in ranked seasons — on the web or on PC, with the same account.

## The name and the world: CFT Academy and the SRL

The game is called **CFT Academy** (owner, 2026-12-14). **You are a driver from the CFT Academy**, a racing school that puts its drivers into the SRL's series, and you race to show what the academy taught you. That is all the story there is: it frames the start screen and the about screen in a line, and there is no story mode.

The races belong to a made-up league, the **Simulated Racing League (SRL)**: the brand on the cars, signs and menus. It runs three series: **SRL Stock** (heavy stock cars pack-racing on ovals), **SRL Open** (light open-wheel cars) and **SRL GT** (four GT makes, one of them **CFT Racing**, a make in the league, not the academy). The league is the game's world, not its name. Look and identity: [design-language.md](art-and-audio/design-language.md); series and tracks: [the SRL backlog idea](../ideas/backlog/2026-12-08-srl-series-and-track-roster.md).

## Target players

| Group | What they want | What we give them |
|---|---|---|
| Casual browser players | Instant fun, no install, no long tutorial | One click to race, simple controls, short races |
| Returning players | A reason to come back | Levels, unlocks, daily/weekly challenges, new content |
| Competitive players | A fair skill test | Ranked seasons, leaderboards, time trials, server-checked results |
| PC players | A "proper" game feel | Gamepad support, higher graphics settings, Steam features (later) |

**Questions this section must answer:** primary age range? Main region(s)? Is mobile browser a real target or a bonus?

## Platforms

- **Web browser** (desktop browsers only at launch, decided 2026-12-14, #8) — the main entry point, **free**, with no ads, purchases or accounts in the first release.
- **PC:** a proper paid PC version after the web release, Windows first, then macOS and Linux, from the same codebase (see [ADR 0001](decisions/0001-tech-stack.md); the wrapper is Electron, [ADR 0012](decisions/0012-pc-wrapper.md), Accepted; the plan in [platforms.md](technical/platforms.md#pc-version-plan-prompt-18-part-e)).
- **iPhone:** a version after the PC one (the approach is open question #71; the plan in [platforms.md](technical/platforms.md#iphone-version-plan-prompt-18-part-e), the touch controls draft in [controls.md](game-design/controls.md#touch-controls-draft-prompt-18-part-e)).
- Same account and progress on both (see [accounts-and-saves.md](systems/accounts-and-saves.md)).

## What makes it fun

**Draft:**
- **Speed you can read.** Ovals are simple, so the fun is in lines, drafting and timing, not memorising corners.
- **Pack racing.** Cars run close; drafting and side-by-side moments happen every lap.
- **Comebacks.** Drafting lets a skilled driver recover from a bad start; the race isn't over after turn 1.
- **Short sessions.** A race is 2–5 minutes. "One more race" is always possible.
- **Visible progress.** Every race gives XP and rewards, win or lose.

## Design pillars

Every feature should support at least one pillar and hurt none. Idea files rate themselves against these (see [`../ideas/_template.md`](../ideas/_template.md)).

1. **Instant and readable** — playable within seconds of loading; the screen always shows what matters.
2. **Close racing** — mechanics reward racing near other cars (drafting, side-by-side, late passes).
3. **Fair competition** — skill decides ranked results; nothing bought gives a performance edge in ranked.
4. **Always something to chase** — levels, unlocks, challenges, seasons; progress every session.
5. **Runs everywhere** — works on modest laptops in a browser; scales up on PC.

## What the game is not

- Not a simulation (no tyre temperatures, setup sheets or fuel mixture).
- Not pay-to-win.
- Not a copy of any existing racing game.

## Open questions

- ~~Pick a final name~~ → **CFT Academy** (2026-12-14, #1); a formal trademark check before the paid releases is #69.
- ~~Is mobile browser (touch) a launch target or post-launch?~~ → desktop browsers only at launch (2026-12-14, #8); touch comes with the iPhone version.
- ~~Free-to-play with cosmetics, paid on PC, or both?~~ → free on the web first, then a paid PC version and an iPhone version (2026-12-14, #7); what the paid versions add over the web is still open (affects [economy.md](game-design/economy.md)).
- ~~Art direction~~ → decided: stylised low-poly (2026-12-08), then a cel-shaded toon look with the owner's palette (2026-12-09; see [design-language.md](art-and-audio/design-language.md)).
