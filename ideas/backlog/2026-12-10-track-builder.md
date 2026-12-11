# Track builder

- **Date:** 2026-12-10
- **Status:** Backlog — layer 1 built in prompt 14 part 1 (spec, builder, templates, `pnpm track check`; see [ADR 0011](../../docs/decisions/0011-track-specs-builder-track-check.md) and [How to add a track](../../docs/game-design/tracks.md#how-to-add-a-track-prompt-14)); road-course pieces (right turns, banking either way, width, kerbs, run-off, barriers, elevation) and the AI racing line in part 2 ([Road courses](../../docs/game-design/tracks.md#road-courses-prompt-14)); the dev-only visual editor in part 3 ([Track editor](../../docs/game-design/tracks.md#track-editor-prompt-14)); the first road course and street circuit built with it, and venues for any layout, in part 4; a player editor stays a separate, later idea
- **Tags:** #tracks #tech

## Problem or opportunity

Tracks are written as TypeScript data by hand. Ovals are quick thanks to the `ovalTrack` helper (`shared/src/track/oval.ts`): a few numbers (radius, spiral length, banking, straight length, optional kink) give a closed loop with checkpoints. Anything else (road courses, street circuits, rovals, egg-shaped ovals) means writing segment lists by hand, guessing until the loop closes, then running separate benches and screenshot scripts to find out whether it drives well and looks right. That is slow for a person and slow for Claude: each change is a code edit followed by several tools and no picture of the result.

The SRL plan (`2026-12-08-srl-series-and-track-roster.md`) needs many more tracks, so making tracks faster and safer pays off on every one of them.

## The idea

A **track builder** in two layers that share one track format.

### 1. A track spec and a `track` command (for Claude and for people who like text)

- **One readable spec file per track** (for example `tracks/<id>.track.json` or a typed `.ts` spec): high-level pieces such as "straight 280 m", "left turn radius 150 m, 180°, banked 22°, spirals 120 m", "right hairpin", "chicane", plus width, apron, walls, kerbs, run-off and, once supported, elevation. The builder turns it into the existing `TrackDef` (segments and checkpoints), so the game, physics, AI and venue keep reading the same data.
- **Automatic closing**: the builder can adjust one chosen piece (for example the back straight, as `ovalTrack` does now) so the loop closes exactly, and reports how far off it was.
- **One command that answers "is this track good?"**, for example `pnpm track check <id>`, printing a report:
  - closes, no overlaps or self-crossing, no kinks in curvature or banking (the surface continuity rules from prompt 05);
  - length, turn list with radius, banking and predicted corner speed per class;
  - predicted lap time per class (the handling bench), AI race summary (finish, overtakes, contact, spins), and the per-track targets it meets;
  - performance estimate for the venue (draw calls, triangles) against the Low budget;
  - **pictures**: a top-down map (SVG) with corner numbers, speeds and checkpoints, plus a few rendered views (grid, a corner, wide venue) from the real game renderer.
- **Claude's workflow becomes a tight loop**: write or change the spec → run `track check` → read the numbers and look at the pictures → adjust → repeat. No hand-editing of segment code, no guessing why the loop doesn't close, and every track is checked the same way before it's committed.
- **Templates** for each track type in the roster (short oval, tri-oval, superspeedway, flat oval, egg-shaped oval, roval, road course, street circuit), so a new track starts from sensible numbers.

### 2. A visual editor (for people)

- A dev-only page in `tools/` (like the model viewer and style board): draw the centreline with drag handles, set each piece's radius, banking, width and kerbs, see the map and the 3D track update live, **drive it immediately** with the real physics, and save to the same spec file.
- Shows the same report as `track check` (warnings for loops that don't close, banking jumps, corners too tight for a class).
- Later, perhaps: a **player track editor** and track sharing. That brings moderation, validation and server costs, and custom tracks would stay out of ranked. Record as a separate idea when it's time.

### What the track system needs first or alongside

- Right-hand turns, elevation changes, width changes, kerbs and run-off, chicanes, and more surface types (already listed as step 1 of the SRL plan). The builder and these features grow together: each new feature becomes a new piece type in the spec.
- Venue layout that works for road courses (prompt 08 generalised it for ovals only).
- AI racing lines and braking points derived from any layout (road courses need braking zones).

## How it fits the design pillars

- **Close racing / Always something to chase**: more and better tracks, faster.
- **Runs everywhere**: every track is checked against the performance budget before it ships.
- **Fair competition**: every track passes the same handling and AI checks.
- No pillar is hurt; it's a tool, not a player-facing feature (until a player editor exists).

## Effect on ranked / leveling / economy

- Ranked: none directly; ranked tracks would only come from the official, checked set.
- Leveling / economy: none (a future player editor could tie into cosmetics or creator rewards).

## Effort guess

**L.** The spec format, builder and `track check` report for ovals is M (it reuses `ovalTrack`, the benches and the screenshot scripts). Road-course pieces depend on the track system work. The visual editor is another M–L.

## Risks

- **Two sources of truth**: the spec must be the only place a track is defined; generated `TrackDef`s are build output, never edited by hand.
- **Golden hashes**: changing how specs become segments must not change existing tracks; existing tracks get converted to specs and must produce identical data (tests compare them).
- **Originality**: the editor must not import real circuit maps or trace real tracks (see the SRL idea's notes on real names and layouts).

## Open questions

- Spec as JSON (easy for the editor) or typed TypeScript (easy for code review and type checks)? Possibly JSON with a schema and a TypeScript type generated from it.
- Should it come before road courses (so road courses are built with it) or alongside them? Probably the oval version first, then road-course pieces as the track system grows.
- Player track editor: ever, and if so when?

## Related ideas / docs

- `ideas/backlog/2026-12-08-srl-series-and-track-roster.md` (track roster and track system steps).
- `docs/game-design/tracks.md` ("How to add a track"), `shared/src/track/oval.ts`, `shared/src/track/types.ts`.
- The benches in `shared/src/testing/` and the screenshot scripts in `tests/e2e/`.

## Decision (when moved to planned/shipped/rejected)

Prompt 14 part 1 (2026-12-10): spec as typed TypeScript whose values are plain JSON data (ADR 0011), built before the road courses so they are built with it.
