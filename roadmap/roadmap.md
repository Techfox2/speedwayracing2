# Roadmap

> **Status: Draft.** Order is fixed-ish; dates are not set. Each milestone lists its goal, scope and exit criteria. Link `ideas/planned/` files under the milestone they belong to.

```mermaid
flowchart LR
    M0[M0 Setup] --> M1[M1 Playable prototype] --> M2[M2 Web release] --> M3[M3 Leveling, offline] --> M6[M6 PC release] --> M7[M7 iPhone version] --> M4[M4 Accounts and online] --> M5[M5 Ranked season 1]
```

**Order (owner, 2026-12-14, prompt 18):** free on the web first (M2), then a proper PC version (M6), then an iPhone version (M7). The milestone numbers stay as they were, so links and older prompts keep working; the chart shows the order. **Since prompt 21 (2026-12-19):** leveling comes before the paid PC release, offline with local saves, so the PC version gets it for free: M2 web → **M3 leveling (offline)** → M6 PC → M7 iPhone, with accounts, online and ranked (M4, M5) after them (open question #72 answered).

## M0 – Setup *(done)*
**Goal:** repository structure, planning docs, tech-stack proposal.
- [x] Folder structure and READMEs
- [x] Draft vision, game-design and systems docs
- [x] ADR 0001 (Proposed)
- [x] Owner answers the top [open questions](open-questions.md) (renderer, physics, art, tooling, TypeScript)
- [x] Renderer, physics and monorepo tooling decided (ADRs [0002](../docs/decisions/0002-renderer-threejs.md), [0003](../docs/decisions/0003-custom-physics-in-shared.md), [0004](../docs/decisions/0004-monorepo-pnpm-workspaces.md))
- [x] Art direction: stylised low-poly
- [x] TypeScript confirmed (ADR 0001)

**Exit:** stack for M1 agreed; next prompt in [`prompts/`](../prompts/README.md) ready.

## M1 – Playable prototype *(built; its exit is judged in playtests)*
**Goal:** one car, one oval, AI opponents — prove the driving is fun.
- [x] Client project scaffold (web), `shared/` package scaffold ([prompt 01](../prompts/01-scaffold-monorepo-physics-client.md), [ADR 0005](../docs/decisions/0005-build-test-lint-tooling.md))
- [x] One car with arcade physics (constants in `shared/`), tuned against handling targets H1–H8 ([prompt 02](../prompts/02-handling-race-gamepad.md))
- [x] One original oval track with banking (Proving Oval, with checkpoints)
- [x] Basic AI (follow line, draft, pass) — 5–11 opponents, Easy and Medium, with drafting and simple car contact ([prompt 03](../prompts/03-multi-car-drafting-ai.md), [ADR 0007](../docs/decisions/0007-ai-in-shared.md); targets A1–A5 and D1–D4 pass)
- [x] Laps, positions, finish, results screen (lap validation, countdown, wrong-way warning; since prompt 03 live positions for up to 12 cars, standings, chequered-flag finish and full classification)
- [x] Keyboard + gamepad input (no rebinding yet)
- [x] Placeholder art and audio (original or credited)
  - [x] Art: detailed car with liveries, LODs and animated wheels; track surface, apron, padded wall and catch fence, pit lane; grandstands with crowd, light towers, paddock, gantry, billboards, trees, sky and hills; Low/High graphics presets ([prompt 04](../prompts/04-detailed-3d-models.md), [ADR 0008](../docs/decisions/0008-script-generated-gltf-models.md); all original, no third-party files)
  - [x] Audio: every sound synthesised in the browser (engines per class and GT make with gears, AI engines in stereo, tyres, surfaces, wind and draft, contact, crowd, pit limiter and air guns, countdown and finish, UI) and a code-made menu music loop; mute with M ([prompt 18](../prompts/18-cft-academy-web-release.md) part B, [audio guide](../docs/art-and-audio/audio-guide.md))
- [x] SRL Stock tracks: Dustvale Bowl (short oval), Brinecliff Speedway (tri-oval), Larkmoor Superspeedway, each with its own venue theme and lap choices, and a track select on the start screen ([prompt 08](../prompts/08-srl-stock-tracks.md); targets T1–T5, see [tracks.md](../docs/game-design/tracks.md); T1's lap time is short of target, open question #43)
- [x] SRL Open: the open-wheel car class (downforce, lighter, sharper, harder braking, smaller draft, costly contact), its original model and 12 liveries, SRL Open races on the Proving Oval, Brinecliff and Larkmoor, and a series choice on the start screen ([prompt 10](../prompts/10-srl-open-car.md); targets O1–O8, see [cars.md](../docs/game-design/cars.md#the-open-wheel-class-srl-open-prompt-10); A2 restated per class, open question #48)
- [x] Cornering speed loss and tyre wear (the foundation for pit stops), bolder AI passing, start screen and wrong-way fit in small windows, after playtest 02 ([prompt 12](../prompts/12-cornering-scrub-overtakes.md); targets C1–C5 and W1–W6, see [cars.md](../docs/game-design/cars.md#cornering-drag-prompt-12-c1c5); pit stops next: [ideas/shipped/2026-12-10-pit-stops.md](../ideas/shipped/2026-12-10-pit-stops.md))
- [x] Snap keyboard steering (tap to steer) and a tyre wear factor per track, after the owner played the prompt 12 build ([prompt 13](../prompts/13-snap-steering-track-wear.md); targets K1–K4 and W3, see [cars.md](../docs/game-design/cars.md#keyboard-steering-targets-prompts-05-and-13); W3 is still short on Larkmoor, Dustvale and for the open car on Brinecliff, open question #50)
- [x] Track builder, road courses, pit lanes and pit stops ([prompt 14](../prompts/14-track-builder-road-courses-pit-stops.md), five parts; part 5 carried out in [prompt 15](../prompts/15-pit-stops-road-course-ai.md))
  - [x] Part 1: track specs, builder with automatic closing, templates for every roster type, `pnpm track check` ([ADR 0011](../docs/decisions/0011-track-specs-builder-track-check.md), [How to add a track](../docs/game-design/tracks.md#how-to-add-a-track-prompt-14))
  - [x] Part 2: road-course track system (right turns, kerbs, run-off, barriers, elevation, track limits, AI racing lines; [tracks.md](../docs/game-design/tracks.md#road-courses-prompt-14))
  - [x] Part 3: visual track editor (dev only; [tracks.md](../docs/game-design/tracks.md#track-editor-prompt-14))
  - [x] Part 4: a road course (Fernhallow Park) and a street circuit (Port Vellamy) with venues for any layout, start-screen cards and the track-limits HUD ([tracks.md](../docs/game-design/tracks.md#the-road-courses-prompt-14-part-4--implemented)); R5's overtakes (A2) and the open car's A4 are still short: open question #55
  - [x] Part 5: pit lanes and pit stops, done as [prompt 15](../prompts/15-pit-stops-road-course-ai.md) part A: real pit lanes on all six tracks (pit wall and garage wall in the physics, speed limiter, assist into the box, four-tyre or right-side service), AI pit strategy, the pit panel and box hint in the HUD, stops in the results and a **Tyre wear: Normal / High** choice on the start screen ([game-modes.md](../docs/game-design/game-modes.md#quick-race), [tracks.md](../docs/game-design/tracks.md#pit-lanes-prompt-15); targets P1–P6; pit rules in ranked are open question #57)
- [x] Road-course AI racecraft (braking-zone and exit passes, light defending; [prompt 15](../prompts/15-pit-stops-road-course-ai.md) part B). A2 and A4 on the road courses still do not hold: open question #55
- [x] Driving fixes after playtest 03: no reverse while sliding, wheels drawn from the tyres' rolling, progressive grip-limited brakes per axle, stable straight braking and trail braking ([prompt 16](../prompts/16-driving-fixes-ai-pace-championship.md) part A; targets D-A1–D-A8, see [cars.md](../docs/game-design/cars.md#driving-fixes-prompt-16-d-a1d-a8), [playtest 03](../docs/playtests/2026-12-12-playtest-03.md))
- [x] AI pace and small fixes: each AI driver has its own pace from the race seed, road-course drivers press a slower car, High wear per track (Brinecliff 2.5×), pit-lane queueing checked with half the field stopping together, the oval gantry's leg on the pit wall ([prompt 16](../prompts/16-driving-fixes-ai-pace-championship.md) part B; see [ai-opponents.md](../docs/game-design/ai-opponents.md#pace-pressing-and-pit-lane-queueing-prompt-16-part-b)). Road-course passes after lap 1 and SRL Open's A4 on the road courses are still short (open question #55); Larkmoor's High wear is still open (#59)
- [x] Championship mode: one five-round season per series against the same eleven named AI drivers, our own points table with a fastest-lap bonus and tie-breaks, a standings grid, round results and final standings, saved after every round ([prompt 16](../prompts/16-driving-fixes-ai-pace-championship.md) part C; targets CH1–CH4, see [game-modes.md](../docs/game-design/game-modes.md#championship-prompt-16)). No XP, rewards or unlocks yet.

**Exit:** a 3–5 minute race against AI that playtesters want to replay.

## M2 – Web release *(current: 0.1.0 is built and ready to deploy)*
**Goal:** a polished free web version with offline modes.
- [x] SRL GT, a third series with four GT makes, before the first public web release (owner, 2026-12-12; [prompt 17](../prompts/17-srl-gt-series.md), [idea](../ideas/shipped/2026-12-12-srl-gt-series.md))
  - [x] Part A: the GT class and the four makes' physics, balanced within 0.9% a lap (targets G1–G6, [cars.md](../docs/game-design/cars.md#the-gt-class-srl-gt-prompt-17); balance after playtests is open question #63)
  - [x] Part B: the four car models (one parametric script, 6.5k triangles near), each make's badge, lamps, mouth and vents in the decal atlas, 12 GT liveries and four works schemes ([design-language.md](../docs/art-and-audio/design-language.md#srl-gt-makes-prompt-17))
  - [x] Part C: SRL GT in the game: the series card and badge, the make row (remembered), mixed-make grids where each car drives its own make, the make mark beside each driver (HUD, results, timing tower, standings), GT lap choices per track, GT AI targets, pit stops, and a GT championship with a makes' table ([game-modes.md](../docs/game-design/game-modes.md#quick-race); open questions #65–#67)
  - [x] Part D: Copperbeck Ridge, a 4.28 km road course through wooded hills (SRL GT's home track, also SRL Open), round 3 of the GT championship ([tracks.md](../docs/game-design/tracks.md#copperbeck-ridge-prompt-17-part-d--implemented))
  - Built in prompt 17; ships in 0.1.0, the first public web release (prompt 18)
- [x] The game's name, **CFT Academy** (owner, 2026-12-14), its wordmark, favicons and app icons, and the title screen with the framing line ([prompt 18](../prompts/18-cft-academy-web-release.md) part A, [design-language.md](../docs/art-and-audio/design-language.md#game-logo-and-title-screen-prompt-18))
- [x] How to play (controls on keyboard and gamepad, drafting, tyres and pits, track limits, points), a settings screen, an about screen with credits and the privacy note, first-race hints, and **Retire** in championship rounds ([prompt 18](../prompts/18-cft-academy-web-release.md) part C)
- [ ] Quick race, time trial (local), 3 tracks × day/night, 3+ cars (3 SRL Stock tracks by day built in prompt 08; three series and seven tracks since; night still to do)
- [x] Time trial (local, [prompt 21](../prompts/21-leveling-garage-challenges-time-trial.md) part D): alone on any track, series and make; lap timer, splits against the ghost and track limits; the ghost of the best lap stored as inputs per track, series and make (2–12 KB), drawn translucent, outdated ghosts not shown; personal bests in the profile and on the track cards, +50 XP once per track per day ([game-modes.md](../docs/game-design/game-modes.md#time-trial)). Online leaderboards wait for M4/M5
- [x] Settings, rebinding, graphics presets (Low/High presets on the start screen since prompt 04; since prompt 18 part C a settings screen with the volumes, mute, graphics and hints; since [prompt 20](../prompts/20-pc-version-electron.md) part B key and button rebinding, controller vibration and an Ultra preset, web and PC)
- [ ] Performance targets met (see [platforms.md](../docs/technical/platforms.md)): the download is 0.6 MB compressed; frame rate on a real GPU is still unmeasured (#32), so since prompt 18 part D the game suggests Graphics: Low when High runs slowly
- [x] Menus and race display that look and feel like a game ([prompt 22](../prompts/22-game-ui-overhaul.md), after [playtest 06](../docs/playtests/2026-12-22-playtest-06.md)): full pages over a live 3D stage, one choice at a time, everything scales with the window; the garage, seasons and results in pictures; the new race HUD; a layout test that finds overlaps at 14 window sizes
- [ ] A playtest of the new menus and HUD with new players, on a real graphics card (open question #76)
- [x] Hosting + deploy pipeline: the owner's own server over SSH; `pnpm deploy:web` (atomic releases, rollback, dry run), example nginx and Apache configs, a release build with pre-compressed files, the unsupported-device screen, the [release checklist](../docs/technical/release-checklist.md) ([prompt 18](../prompts/18-cft-academy-web-release.md) part D, [platforms.md](../docs/technical/platforms.md#web-hosting-prompt-18-part-d))
- [x] First changelog entry: [0.1.0](changelog.md)

**Exit:** public web build live on the owner's server (the owner deploys 0.1.0 with the [release checklist](../docs/technical/release-checklist.md)). *Was "basic analytics on retention": the owner decided on 2026-12-14 that the web version has no analytics (it sends nothing anywhere), so retention comes from playtests and player feedback instead.*

## M3 – Leveling *(current: offline, local saves; prompt 21)*
**Goal:** reasons to keep playing. Offline and local first (prompt 21), in a way that moves to a server later; before the PC release (#72).
- [x] XP and levels: the XP rules, the rising-then-flat curve, level cap 50 and 10 prestige ranks in `shared/`; the local profile with versions, migrations and a backup copy; the XP breakdown after every race and championship round, the level-up banner and the player card on the start screen ([prompt 21](../prompts/21-leveling-garage-challenges-time-trial.md) part A, [leveling.md](../docs/systems/leveling.md))
- [x] The garage and cosmetic unlocks (prompt 21 part B): paint, livery pattern, number style, helmet and sponsor decals per series and SRL GT make on a turning stand; an unlock at every level, level 50 and prestige exclusives; the player card's name, title and badge on the results and standings; the player's yellow 00 plate on every paint
- [x] Daily and weekly challenges (prompt 21 part C): three a day (+400 XP) and three a week (+1500 XP), picked by the date from a pool in `shared/`, each paid once even with the clock set back, every one doable at Easy; the Challenges button and panel on the start screen
- [ ] ~~Credits, garage upgrades~~: no credits or purchases for now (prompt 21; [economy.md](../docs/game-design/economy.md)); cosmetics come from levels
- [x] Career/season mode vs AI: the championship (prompt 16), which gives XP since prompt 21

**Exit:** players come back on day 2/day 7 at target rates.

## M4 – Accounts and online
**Goal:** accounts, cloud saves, online racing.
- [ ] Backend per ADR (accounts, profiles, cloud saves, server-side XP)
- [ ] Guest → account upgrade with progress merge
- [ ] Casual online races and private lobbies (see [multiplayer.md](../docs/systems/multiplayer.md))
- [ ] Server-validated time-trial leaderboards (see [anti-cheat.md](../docs/systems/anti-cheat.md))

**Exit:** stable online races with real players; results checked on the server.

## M5 – Ranked season 1
**Goal:** fair competitive play.
- [ ] Rating model ADR and implementation (see [ranked.md](../docs/systems/ranked.md))
- [ ] Placements, tiers, matchmaking, season rewards
- [ ] Reporting, review queue, sanctions
- [ ] Season 1 launch with track rotation

**Exit:** season 1 runs end-to-end, including rewards and soft reset.

## M6 – PC release
**Goal:** a proper PC version of the same game: Windows first, then macOS and Linux. Plan: [platforms.md](../docs/technical/platforms.md#pc-version-plan-prompt-18-part-e).
- [x] PC wrapper: **Electron** ([ADR 0012](../docs/decisions/0012-pc-wrapper.md), Accepted 2026-12-18, #19 closed); the app in `desktop/` ([prompt 20](../prompts/20-pc-version-electron.md) part A); the owner's real-hardware checks (60 fps, gamepads, sound on each OS) still to do
- [x] Saves as files (settings and championships, the same formats as the web storage), fullscreen and windowed play, the window remembered, Quit (prompt 20 part A)
- [x] Display settings (fullscreen or windowed, render scale 50–200%, frame-rate cap, vsync), controller vibration, key and button rebinding, the Ultra preset (prompt 20 part B)
- [ ] Minimum specs measured on real hardware (#32), including how Ultra and the render scale hold up
- [x] Store preparation, drafts only (prompt 20 part D): what Steam and itch.io each need and a recommendation, 22 draft achievements, a draft store page, and what a paid release still needs (signing, notarisation, #7, #32, #69, #72, #73) in [platforms.md](../docs/technical/platforms.md#pc-store-preparation-prompt-20-part-d)
- [ ] Store chosen (#20) and the store page, achievements and cloud saves built; the trademark check of the name before the paid release (#69); the price (#7)
- [x] PC builds (prompt 20 part C): Windows installer and portable .exe (x64, arm64), macOS dmg (x64, arm64), Linux AppImage, all unsigned, from electron-builder; a CI workflow builds and smoke-tests them on each OS; the PC build section of the [release checklist](../docs/technical/release-checklist.md#7-pc-build)
- [ ] The owner's first Windows install and PC playtest from the CI build (release checklist §7)
- [ ] Code signing (Windows) and macOS notarisation, before a paid release
- Already in place from 0.1.0 (prompt 18): the platform layer, relative-path builds, synthesised audio, the settings screen, local saves, offline play

**Exit:** the PC build on sale or available, playing offline like the web version; cross-progression and cross-play once accounts and online exist (M4).

## M7 – iPhone version
**Goal:** the game on iPhone, after the PC version (owner, 2026-12-14). Plan: [platforms.md](../docs/technical/platforms.md#iphone-version-plan-prompt-18-part-e).
- [ ] Choose the approach (#71): the web game in a native shell, a native rebuild, or a hybrid, after measuring the web build on real iPhones
- [ ] Touch controls (design draft in [controls.md](../docs/game-design/controls.md#touch-controls-draft-prompt-18-part-e)), tested with new players
- [ ] A phone graphics preset and 60 fps on a recent iPhone (30 fps on older ones), within heat and battery
- [ ] Saves on the device (and iCloud), the phone HUD and menus in landscape with safe areas
- [ ] App Store: developer account, privacy label ("Data Not Collected"), age rating, review rules (4.2 for web-based apps), the trademark check (#69)

**Exit:** the iPhone version in the App Store.

## After M7 (unordered)
Content updates on a seasonal cadence; ideas from [`ideas/planned/`](../ideas/planned/).
