# Prompts

Saved prompts for future AI coding sessions, **numbered in the order they should run**. Each prompt is self-contained: open a new session on this repository and paste the prompt.

**What belongs here:** prompts that create or change the project in a defined step. **What does not:** ideas (→ [`ideas/`](../ideas/README.md)), docs (→ [`docs/`](../docs/README.md)).

## Naming

`NN-short-slug.md`, two digits, lowercase-hyphen: `01-scaffold-monorepo.md`. Don't renumber prompts that have already run; insert with a new number if needed.

Each prompt should say: goal, what to read first (always [`CLAUDE.md`](../CLAUDE.md)), what not to do, the deliverables, and how to finish (commit/push, update roadmap/changelog).

## Index

| # | Prompt | Status |
|---|---|---|
| 00 | [Set up the project folder structure](00-setup-folder-structure.md) | Done (M0) |
| 01 | [Scaffold the monorepo, the `shared/` physics core and a drivable Three.js client](01-scaffold-monorepo-physics-client.md) | Done (M1 scaffold) |
| 02 | [Handling pass, laps and race flow, gamepad](02-handling-race-gamepad.md) | Done (M1) |
| 03 | [Several cars, contact, drafting and AI opponents](03-multi-car-drafting-ai.md) | Done (M1) |
| 04 | [More detailed 3D models for cars, track and scenery](04-detailed-3d-models.md) | Done (M1 art) |
| 05 | [Fix the banking snap and make keyboard steering direct](05-banking-transition-and-steering.md) | Done (playtest 01 fixes) |
| 06 | [Make the banking hold the car](06-banking-grip.md) | Done (playtest 01 fix) |
| 07 | [SRL design language: cel-shaded look, palette, decals and UI](07-srl-design-language-toon.md) | Done |
| 08 | [SRL Stock tracks: three new ovals and a track select](08-srl-stock-tracks.md) | Done (M1 → M2 tracks) |
| 09 | [Handling with oversteer and spins](09-handling-oversteer-spins.md) | Done (2026-12-09) |
| 10 | [SRL Open: the open-wheel car](10-srl-open-car.md) | Done (2026-12-10) |
| 11 | [Make the standings list fit its slanted outline](11-hud-standings-slant.md) | Done (HUD fix) |
| 12 | [Cornering speed loss, tyre wear, more overtakes, and UI leftovers](12-cornering-scrub-overtakes.md) | Done (2026-12-10) |
| 13 | [Snap keyboard steering and per-track tyre wear](13-snap-steering-track-wear.md) | Done (2026-12-10) |
| 14 | [Track builder and editor, road courses, pit lanes and pit stops](14-track-builder-road-courses-pit-stops.md) | Done: parts 1–4 (track specs, builder, `track check`; road-course track system; visual track editor; two road courses; R5 partly open, #55); part 5 (pit lanes and pit stops) carried out in prompt 15 part A |
| 15 | [Pit lanes and pit stops, and road-course AI racecraft](15-pit-stops-road-course-ai.md) | Done: part A (pit lanes and pit stops, P1–P6; open #57–#60) and part B (road-course AI racecraft; A1 holds, A2 and A4 on road courses still open, #55) |
| 16 | [Driving fixes, AI pace, small fixes, and a championship mode](16-driving-fixes-ai-pace-championship.md) | Done (2026-12-13; parts A, B and C) |
| 17 | [SRL GT, a third series with four GT makes](17-srl-gt-series.md) | Done: parts A (GT class and four makes, G1–G6), B (models, makes and liveries), C (SRL GT in the game) and D (Copperbeck Ridge) |
| 18 | [CFT Academy: name, audio, how to play, and the first web release](18-cft-academy-web-release.md) | Done (parts A–E: the name, audio, how to play and settings, the 0.1.0 web release and deployment, the PC and iPhone plans) |
| 19 | [Close the see-through gaps at kerbs and track edges](19-watertight-track-surfaces.md) | Done (2026-12-15: watertight kerbs, run-off, aprons and pit lane; the gap test; prompt 18 leftovers) |
| 20 | [The PC version, part 1: Electron app, PC settings, key rebinding and builds](20-pc-version-electron.md) | Done (parts A–D: the Electron app; PC settings, rebinding, vibration, Ultra; PC builds and the CI workflow; store preparation). The owner's Windows install and PC playtest are next |
| 21 | [Leveling, the garage, challenges and time trial](21-leveling-garage-challenges-time-trial.md) | Done (five parts, committed one by one) |
| 22 | [Fix the UI's overlaps, and make it look and feel like a game](22-game-ui-overhaul.md) | Done (2026-12-22, five parts, committed one by one: the layout test and its fixes; the 3D stage and pages; title, main menu and race flow; garage, championship, results; the race HUD). A playtest of the new UI is next |
| 23 | *(to write: playtest fixes for the new UI, the PC app and leveling, and the real-Mac smoke test; then accounts and online)* | Not written |
