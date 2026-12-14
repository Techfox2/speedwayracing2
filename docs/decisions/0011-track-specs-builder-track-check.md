# 0011 – Track specs, builder and `track check`

- **Status:** Accepted
- **Date:** 2026-12-10
- **Deciders:** project owner (prompt 14), Claude
- **Related:** [tracks.md](../game-design/tracks.md#how-to-add-a-track-prompt-14), [ideas/backlog/2026-12-10-track-builder.md](../../ideas/backlog/2026-12-10-track-builder.md), [ADR 0003](0003-custom-physics-in-shared.md), [ADR 0007](0007-ai-in-shared.md), [tools/README.md](../../tools/README.md)

## Context

Until prompt 14 a track was a `TrackDef` written by hand: a list of straight, arc and spiral segments plus checkpoint distances. Ovals had a helper (`ovalTrack`) that worked out the back straight so the loop closed; anything else meant guessing segment lengths until the end met the start, then running separate benches and screenshot scripts to see whether the track drove well and looked right. The SRL roster needs road courses, a street circuit, a roval, an egg-shaped oval and a flat oval, and the visual editor in prompt 14 part 3 needs a format it can read and write.

Constraints: the existing four ovals must produce **identical** data (the golden hashes in `shared/src/sim/simulate.test.ts` and `shared/src/race/multi-car.test.ts` must not move); track rules stay in `shared/` (pure, no `Math.*`, deterministic) because lap validation is checked on the server one day; no new dependencies.

## Options considered

### Option A – keep hand-written `TrackDef`s, add more helpers like `ovalTrack`
- Pros: nothing to migrate.
- Cons: one helper per track shape; closing by hand stays; no single place to check a track; the editor has nothing to save.

### Option B – JSON spec files with a JSON Schema, TypeScript types generated from the schema
- Pros: the editor reads and writes them directly; language-neutral.
- Cons: needs a schema tool or a generator (a new dependency or more scripts); JSON has no comments, so the "why" behind numbers is lost; no type checking at the place the track is written; imports need a loader in Vite and in Node.

### Option C – a typed TypeScript spec (`TrackSpec`) whose values are plain JSON data (chosen)
- Pros: type-checked where it is written, comments allowed, code review sees normal diffs, no loader; the value is JSON-compatible (numbers, strings, arrays, plain objects; no functions), so the editor serialises it with `JSON.stringify` and writes it back as a `.ts` file with the same shape.
- Cons: the editor must write TypeScript (a fixed wrapper around the JSON, see part 3); people cannot drop a `.json` file in without wrapping it.

## Decision

Tracks are described by a **`TrackSpec`** (`shared/src/track/spec.ts`), one file per track in `shared/src/track/specs/`, listed in `TRACK_SPECS`. A spec holds high-level **pieces** (`straight`, `turn` left/right with radius, angle, banking and spiral lengths, `kink`) or an **oval template** (the four ovals keep their few numbers), plus width, apron, walls, checkpoints (automatic or explicit), lap choices, AI and tyre-wear settings and the venue theme.

The **builder** (`shared/src/track/builder.ts`) turns a spec into the existing `TrackDef` and `TrackData`, so the physics, AI, laps, renderer and venue read the same data as before. Generated `TrackDef`s are build output, never edited by hand.

**Automatic closing:** a spec marks one straight `close: "along"` (and, for layouts whose end can be off sideways, one roughly perpendicular straight `close: "across"`); one turn may be marked `closesHeading` so the loop's total turning is exactly ±360°. The builder solves the straights' lengths exactly (a 1×1 or 2×2 linear solve, since moving a straight shifts every later piece by the same vector) and reports the gap before and after and how far each adjusted piece moved. A gap it cannot close (pieces nearly parallel, or a length that would go negative) is an error that says which piece to change.

**`pnpm track check <id> | --all`** (`tools/track/track.mjs`, built on `shared/src/testing/track-check.ts`) answers "is this track good?" in one run: shape (closing, self-crossing, track corridors overlapping, jumps in curvature, banking and surface height, grid room before the last gate), a corner list with predicted speed per class, a driving lap per class with the bench driver, a short AI race per class, a performance draw (draw calls and triangles from the real renderer at Low quality against the budget) and pictures: a top-down SVG map with corner numbers, speeds and checkpoints, and rendered grid, corner and wide views. It exits non-zero on shape errors, budget overruns or page errors.

The Low budget is **100 draw calls and 700,000 triangles** at the worst of the three camera views. The four accepted oval venues draw 87–90 calls and 408k–636k triangles there (the Larkmoor grandstands are the largest); [platforms.md](../technical/platforms.md) sets the Low budget as "no more than ~10% slower than the Proving Oval" in frame time, which needs a slow software-rendered run; `track check` uses the accepted venues plus about 10% headroom in draw calls and triangles as a quick proxy. A real frame-time budget waits for measurements on real GPUs (open question #32).

The existing ovals were converted: Dustvale, Brinecliff and Larkmoor use the oval template, the Proving Oval uses explicit pieces. `specs.test.ts` compares every converted track field by field with a frozen copy of the old helpers (`shared/src/track/fixtures/`) and requires exact equality; the golden hashes did not change.

## Consequences

- Adding a track is: copy a template, edit the spec, run `pnpm track check`, read the numbers and look at the pictures, adjust, repeat (documented in [tracks.md](../game-design/tracks.md#how-to-add-a-track-prompt-14)).
- New track features (right turns with banking, kerbs, run-off, elevation, pit lanes) become new optional fields on pieces or on the spec; tracks without them must keep producing identical data.
- The editor (prompt 14 part 3) reads and writes the same specs.
- Floating-point rounding is part of the contract: the builder's closing is exact only to ~1e-9 m, so the oval template keeps the old helper's own formulas for its back straight to stay bit-identical.
- `track check` takes about 15 s per track with rendering (it builds the e2e client once); `--no-render` skips pictures and the performance draw for fast loops.

## Amendment (prompt 15): pit lanes

A pit lane is **one optional field of the spec** (`TrackSpec.pit`, a `PitLaneSpec`: side, entry and exit as distances before and after the line, speed limit in km/h, boxes, and optional taper, wall gap, lane width and box spacing), not a kind of piece. Considered: pit-lane pieces running alongside the track pieces (a parallel piece list with its own straights and turns, closed like the track). Rejected for now: every pit lane in the game runs beside one stretch of track and follows it, so its geometry is fully given by distances along the centreline and offsets from the edge; parallel pieces would need their own closing and a second self-crossing check, and could drift from the track they follow. The builder copies the field into `TrackDef.pit` (km/h → m/s, defaults filled in), `buildTrack` rejects a lane whose boxes do not fit or that has no speed limit, and `pnpm track check` adds the pit-lane checks and draws the lane on the map ([tracks.md](../game-design/tracks.md#pit-lanes-prompt-15)). A track without `pit` produces identical data. If a future venue needs a pit lane that leaves the track's side (a separate pit road behind the paddock), pieces for it can be added then.

## Open questions

- A frame-time budget per device class (open question #32) should replace the draw-call/triangle proxy when real devices are measured.
- Player-made tracks remain out of scope (ideas inbox / backlog).
