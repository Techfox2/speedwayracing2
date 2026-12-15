# Tracks

> **Status: Draft.** All track layouts and venues are original and fictional. No copies of real or game tracks.

## Track types – Draft

| Type | Length (feel) | Banking | Racing style |
|---|---|---|---|
| Oval | Medium | Medium | Drafting packs, high speed |
| Tri-oval | Medium–long | Medium–high | Drafting, a kink on the front stretch |
| Superspeedway | Long | High | Big packs, constant drafting |
| Short track | Short | Low–high | Close contact, braking matters |
| Road course (prompt 14) | 3.5–4.5 km | Flat to gentle, either way | Braking zones, left and right turns, kerbs, run-off |
| Street circuit (prompt 14) | 2.5–3.2 km | Flat | Walls close by, square corners, a hairpin |
| Roval (template) | Mixed | Oval banking + flat infield | Oval speed, then braking into an infield section |
| Figure-eight (fun mode, later) | Short | Flat | Crossing traffic, chaos |

## Conditions

| Condition | Effect | Launch? |
|---|---|---|
| Day / dusk / night | Lighting, visibility, mood | Day + night at web release |
| Rain / wet | Lower grip, spray reduces visibility | Later (see ideas inbox) |
| Wind (maybe) | Changes drafting strength | Open question |

Ranked uses a **fixed rotation** of tracks and conditions so results are comparable.

## Environment themes – Draft

Desert, coastal, city at night, mountain, industrial, winter. (Built so far: parkland, desert, coastal, plains, city and, since prompt 17, woodland hills.) Themes change scenery and lighting, not the racing surface, unless the mode says so.

## SRL Stock tracks (prompt 08) – Implemented

Three original ovals for the SRL Stock series, built from one shared oval template (since prompt 14 the `oval` field of a track spec, see [How to add a track](#how-to-add-a-track-prompt-14); `ovalTrack` in `shared/src/track/oval.ts` still builds one from the same numbers): a front stretch, two turns made of spiral → arc → spiral, an optional tri-oval kink in the middle of the front stretch (the start/finish line sits on its apex), and checkpoints placed by the Proving Oval rules (line, each turn apex, middle of the back stretch, and a final gate behind the back row of a 12-car grid). All names and layouts are made up.

| | Dustvale Bowl | Brinecliff Speedway | Larkmoor Superspeedway |
|---|---|---|---|
| Type | Short oval | Tri-oval | Superspeedway |
| Lap | 805 m (0.50 mi) | 2412 m (1.50 mi) | 4025 m (2.50 mi) |
| Width | 14 m | 20 m | 24 m |
| Turns | 26°; 100 m spirals into a 62 m arc | 22°; 220 m spirals into a 143 m arc | 31°; 300 m spirals into a 290 m arc |
| Kink | – | 26° left, 8°, 500 m radius | 24° left, 9°, 1100 m radius |
| Straights | 4° | 5° | 4° |
| Best lap (bench) | ≈ 14.5 s | ≈ 31.6 s | ≈ 53.0 s |
| Laps (default first) | **6** / 12 / 20 | **3** / 6 / 10 | **2** / 3 / 6 |
| Tyre wear factor (prompt 13) | 1 | **1.8** | 1 |
| Venue | Desert bowl, stands all round | Coastal, beach and sea behind the back stretch | Plains, one huge two-tier main stand |

Each track is a `TrackData` record (`shared/src/track/types.ts`): the `TrackDef`, its type, its series, its lap choices and default, and a **venue theme** (environment, scenery mix, grandstand sizes, six made-up sponsors, an optional shore distance). Nothing in the code branches on a track id: the renderer, the AI tuning (`TrackDef.ai`), the benches, the start screen and the golden tests all read the data. `TRACK_LIST` holds every track (six since prompt 14), `TRACK_DATA` looks one up by id.

**How each should drive (targets T1–T3, checked by `shared/src/testing/tracks-handling.test.ts` and `pnpm bench:handling`):**
- **Dustvale (T1):** top speed into the turn hits the wall in every lane. At 62 m radius the steering lock, not the grip, sets the turn speed, so the best lap lifts and brakes to about 60% of top speed at the apex (159 km/h). The best clean lap is **14.72 s** (inside lane, slip 0.94°; 14.52 s before prompt 12's cornering drag), not the 18–24 s first asked for: half a mile at this car's speed can't take longer without a slower car. Accepted in prompt 09 (open question #43 answered): real half-mile ovals have laps of about that length, so the target was wrong, not the car. Since prompt 09 leaning on the outside wall is always slower than a clean lap (H9: flat into the wall 15.32 s, riding it 16.6 s; #42 answered).
- **Brinecliff (T2):** flat out at top speed holds every lane (since prompt 12 the cornering drag costs 3.5–4.5% of top speed through each turn, C2 in [cars.md](cars.md); laps 32.18–33.17 s, inside the 30–36 s window). Before prompt 09 the inside lane at draft speed (80 m/s) ran 2.7 m wide; with the two-axle tyres it holds (0.1 m), because without the 3° slip cap the tyres can use a slightly larger slip angle there. The test now checks that every lane holds; whether Brinecliff should ask for a lift in a draft is open question #45.
- **Larkmoor (T3):** flat out in every lane at 75, 80 and 85 m/s, alone, in a draft and in a pack. A line of 2 drafting cars gains ≈ 1.4 s a lap (53.63 → 52.25 s), a line of 3 ≈ 1.9 s (51.73 s): since prompt 09 a pack draft makes longer lines faster (#44 answered).
- **B2, S1 and H9 (T4)** and **A1–A4 (T5)** hold on every track (`tracks-handling.test.ts`, `tracks-ai-*.test.ts`).

**Tyre wear per track (prompt 13, open question #50).** Each `TrackDef` has a tyre wear factor, `tyreWear` (default 1), a property of its surface like rougher or smoother tarmac. `stepCar` multiplies the race's `tyreWear` setting by it (`trackTyreWear(track)`), so the AI, the benches, replays and the server all wear tyres the same way; `buildTrack` rejects a negative factor. The Proving Oval is the reference surface (**1**). Brinecliff's sea-air tarmac is **1.8**: the stock car's longest race (10 laps) then costs 1.2% lap time to wear, within W3's 1–3% (0.4% at 1). Dustvale and Larkmoor stay at **1**, because no factor brings them into the band: Larkmoor is flat out with grip to spare, so wear costs no lap time even past the tyres' cliff, and Dustvale's speed is set by the steering lock, not the grip, so wear costs nothing until the worn rears let go (a slide at 1.1×). The open car on Brinecliff loses 0.4% at 1.8. Details and numbers: W3 in [cars.md](cars.md#tyre-wear-prompt-12-w1w6); still open in #50.

Golden hashes per track (solo and 12-car race) are in `shared/src/track/track-golden.test.ts` (and the open car's in `open-golden.test.ts`). The Proving Oval hashes in `shared/src/sim/simulate.test.ts` did not change. Brinecliff's (both classes) changed in prompt 13 with its wear factor.

**Venues from data.** The venue is laid out from the track and its theme (`client/src/render/venue-layout.ts`, pure and unit-tested): pit road length from turn 1, grandstand sections along the front stretch, turn entries and back stretch, light towers, billboards, an infield paddock fitted where there is room, the car park behind the main stand, scenery and bushes scattered by the theme's mix, hills outside the venue and, at a coastal venue, a beach and the sea. `PROVING_OVAL_LAYOUT` is no longer used by the renderer.

## Which series each track hosts (prompt 10)

| Track | SRL Stock laps (default first) | SRL Open laps (default first) | SRL GT laps (default first, prompt 17) |
|---|---|---|---|
| Proving Oval (practice) | **3** / 5 / 10 | **4** / 9 / 15 | **4** / 8 / 14 |
| Dustvale Bowl | **6** / 12 / 20 | – (no SRL Open races) | – |
| Brinecliff Speedway | **3** / 6 / 10 | **3** / 6 / 11 | **3** / 6 / 10 |
| Larkmoor Superspeedway | **2** / 3 / 6 | **2** / 4 / 6 | – |
| Fernhallow Park (road course, prompt 14) | **1** / 3 / 4 | **1** / 3 / 5 | **1** / 3 / 5 |
| Port Vellamy (street circuit, prompt 14) | – (SRL Open only) | **1** / 3 / 5 | **1** / 3 / 4 |
| Copperbeck Ridge (road course, prompt 17) | – | **1** / 3 / 5 | **1** / 3 / 5 |

A track hosts SRL Open when its `TrackData` has `openLaps` (`hostsCarClass(trackId, "open")`); `lapChoices(trackId, carClass)` and `defaultLapCount(trackId, carClass)` read the class's list. The open lap counts aim at the same race lengths (about 1.5, 3 and 5 minutes) with the open car's faster laps: Proving ≈ 19.8 s, Brinecliff ≈ 27.6 s, Larkmoor ≈ 46.2 s. Dustvale Bowl has no SRL Open races: the half-mile bowl suits the stock car, as in the [SRL roster idea](../../ideas/backlog/2026-12-08-srl-series-and-track-roster.md). TODO(open-question #6): race length is still a placeholder.

**SRL GT (prompt 17 part C)** races where `TrackData.gtLaps` is set (`lapsFor(data, carClass)` picks a class's list): mainly the road courses (Fernhallow Park, Port Vellamy and, since part D, its home track [Copperbeck Ridge](#copperbeck-ridge-prompt-17-part-d--implemented), which SRL Open races too), plus Brinecliff and the Proving Oval. The lap counts aim at the same 1.5 / 3 / 5 minutes with the GT cars' best laps (Proving ≈ 21.8 s, Brinecliff ≈ 29.9 s, Fernhallow ≈ 63.1 s, Port Vellamy ≈ 67.0 s). Not on Dustvale Bowl (a half-mile bowl is no place for a 5 m GT car) or Larkmoor Superspeedway (a superspeedway is drafting at full throttle, which shows none of the makes' differences in corners); both are left to the series they suit, as in the SRL roster idea. Port Vellamy's longest GT race is 4 laps (4.5 min). The tracks' tyre wear factors are unchanged for the GT cars: at 1× their wear costs 1.0–2.0% of a lap by the end of the longest race on the Proving Oval and Fernhallow Park (W3's band) and 0–0.6% on Brinecliff and Port Vellamy (like the open car there: grip to spare on the tri-oval, the street corners set by the walls), never past the cliff ([cars.md](cars.md#the-gt-class-srl-gt-prompt-17), open question #50).

## Track data

**Implemented (M1):** tracks are data (`TrackDef` in `shared/src/track/`): a start pose, a list of straight, arc and spiral segments with banking per segment, a width, a banking transition length and an apron width. The placeholder **Proving Oval** (two 280 m straights, two 180° turns banked 18° with a 150 m-radius middle part and 120 m spirals in and out, straights 4°, 18 m wide, run counter-clockwise; 1742.5 m a lap) is the only track so far. The outer wall sits at the outer edge; inside the inner edge is grass.

**Spiral turn entries (prompt 06, open question #35).** A `{ kind: "spiral", length }` segment is a clothoid: its curvature changes linearly from the segment before it to the segment after it, and its banking eases (smootherstep) from one to the other over its whole length. Before prompt 06 the turns started at full curvature with the banking still rising, so the car met the whole corner at once on half the banking. Now curvature and banking arrive together and the car turns in progressively: at top speed the grip needed stays below the grip available all the way in (`pnpm trace:turn`).
- The Proving Oval's turns are spiral (120 m) → arc (150 m radius, 134.2°) → spiral (120 m). The arcs keep their centres 400 m apart, so the lap length and the distances of the apexes (435.6 m and 1307.2 m) are as before; the straight parts are 280 m. Turn 1 spans 140–731 m (arc 260–611 m). `PROVING_OVAL_LAYOUT` in `proving-oval.ts` gives these distances to tests and tools.
- `buildTrack` takes the curvature and banking at each end of a spiral from its neighbours, rejects two spirals in a row or a spiral at either end of the list, and integrates the spiral's positions (1 m samples, 3-point Gauss–Legendre between them). `poseAt`, `curvatureAt`, `bankingAt` and `projectToTrack` work on spirals (projection: nearest sample, then a few Newton steps), so the physics, the mesh, the checkpoints, the AI and the camera need no special cases.
- Where a straight meets an arc with no spiral, the eased banking transition below still applies; next to a spiral it is skipped (the spiral carries the change). The Proving Oval sets `bankingTransition` to 0.

**The ground surface (prompt 05).** One function in `shared/src/track/track.ts` describes the ground for the physics, the track mesh and the car's pose, so they always agree:
- **Banking transition:** where two segments meet without a spiral, banking blends over `bankingTransition` metres centred on the boundary, along an eased "smootherstep" curve (zero slope and zero curvature at both ends, no kink). A transition may not be longer than any segment (`buildTrack` checks). Prompt 05 gave the Proving Oval 120 m (11° at the turn entry, full banking 60 m in); since prompt 06 its spirals carry the banking instead: 4° to 18° along the same eased curve over the 120 m spiral, full banking where the arc starts.
- **Across the track:** the racing surface is a plane at the banking angle; the **apron** (`apronWidth`, 4 m) curves from flat at the infield up to the banking slope at the inner edge, so there is no step in height or slope; the infield is flat at height 0. The racing surface sits `tan(banking) × apronWidth / 2` above the infield (0.65 m in the turns, 0.14 m on the straights) so the pieces meet.
- `surfaceHeight(track, s, lateral)` gives the height, `surfaceBankAt` the sideways slope (the physics uses it for the banking grip bonus, which therefore fades across the apron instead of switching off at the edge), and `surfacePose` the height, roll and pitch of a car resting on its four wheels (the renderer uses it; the chase camera leans with 35% of the roll, smoothed).
- `shared/src/track/surface.test.ts` drives across every transition and across the apron at several lateral positions and fails on any jump in height, roll, pitch or grip bonus; a client test checks the drawn mesh is within 1 cm of the surface between its vertices.

**Checkpoints (prompt 02).** `TrackDef.checkpoints` lists checkpoint gates as distances along the centreline, in driving order; the first is always 0, the start/finish line. `buildTrack` rejects a track without at least one more gate, or with gates out of order. A gate spans the racing surface plus 4 m on each side (`CHECKPOINT_GATE_MARGIN`). The Proving Oval has the line plus four gates: turn 1 apex, middle of the back straight, turn 2 apex, and 100 m before the line (unchanged by the spirals: the apexes did not move).

Lap rules (`shared/src/race/laps.ts`):
- A lap counts only if every gate is passed **in order**, followed by the line, forwards.
- Passing a gate out of order (for example after cutting across the infield, which misses the turn gates) marks the lap. Crossing the line then records an **invalid lap** that does not count towards the race distance. The lap timer restarts.
- Driving back through a gate means it has to be passed again. Reversing over the line and driving back across it does nothing.
- Moves of more than 20 m in one step never count as crossings. These happen when the nearest centreline point flips across the infield.
- **Wrong way:** the warning shows after 1 s of moving backwards along the track faster than 3 m/s, and clears as soon as the car moves forwards.

**Visuals (prompt 04).** The racing surface, markings and trackside are swept along the shared track data at load time (`client/src/render/track-mesh.ts`), so what is drawn always matches the physics; a unit test checks the surface against `surfaceHeight`. The Proving Oval shows: asphalt with grain and a darker racing groove, white edge lines, dashed lane lines, a chequered start/finish line, a 4 m paved apron with a blue band, a padded outer wall with a cap, a catch fence with posts, a grass bank behind the wall, and a pit lane with pit wall and stalls on the infield side of the front straight (real since prompt 15, [Pit lanes](#pit-lanes-prompt-15)). Around it: grandstands with a crowd on the front straight and in both turns, a press box, light towers, an infield paddock (garages, media centre, team trucks), a timing pylon, a start/finish gantry showing the track name, a footbridge, billboards with made-up brands, flags, a car park, trees, bushes and hills. The props come from `assets/export/models/venue_props_01.glb` ([ADR 0008](../decisions/0008-script-generated-gltf-models.md)).

Visual only, not in the physics: the apron is still grass in the physics (only its shape is shared, see above; open question [#30](../../roadmap/open-questions.md)). Since prompt 15 the pit wall and the garage wall are in the physics (#31 closed); the buildings behind the garage wall and the gantry legs stand where no car can reach.

Each track will eventually need: centre line spline, width, banking per segment, pit lane (done, prompt 15), start/finish line, checkpoints (done), sectors, AI racing lines, spawn grid. Built from a spec and checked with `pnpm track check` ([How to add a track](#how-to-add-a-track-prompt-14)).

## How to add a track (prompt 14)

Every track is a **spec** (`TrackSpec`, `shared/src/track/spec.ts`), one file per track in `shared/src/track/specs/`, listed in `TRACK_SPECS` (menu order). The **builder** (`buildTrackSpec`, `shared/src/track/builder.ts`) turns it into the `TrackDef` and `TrackData` the game reads; a generated `TrackDef` is never edited by hand. Why a typed spec and not JSON: [ADR 0011](../decisions/0011-track-specs-builder-track-check.md).

**The loop: spec → `track check` → adjust.**
1. **Start from a template.** `TRACK_TEMPLATES` (`shared/src/track/templates.ts`) has one for each roster type: short oval, tri-oval, superspeedway, flat oval, egg-shaped oval, roval, road course and street circuit. Copy one into `shared/src/track/specs/<id>.ts`, give it an original made-up name and id, and add it to `TRACK_SPECS` and to the track file that exports its `TrackDef`/`TrackData` (see `dustvale-bowl.ts`).
2. **Describe the pieces.** A spec is either an oval template (`oval`: front straight, turn radius, spiral length, banking, optional kink; the builder works out the back straight) or a list of `pieces`:
   - `straight` with a `length` and optional `bankingDeg`;
   - `turn` with a `direction` (`left`/`right`), `radius`, `angleDeg`, `bankingDeg` and optional `spiralIn`/`spiralOut` (clothoid entry and exit lengths, metres); two turns in a row share one spiral between them (the first turn's `spiralOut` plus the second's `spiralIn`), which is how esses and chicanes flow;
   - `kink`: a gentle turn, listed as K1, K2… in reports instead of a corner number.
3. **Let the builder close the loop.** Mark one straight `close: "along"` and, if the end can also be off sideways, one roughly perpendicular straight `close: "across"`; mark one turn `closesHeading: true` so the turns add up to exactly 360°. The builder sets those straights' lengths exactly and reports how far off the loop was and how much each piece changed. If it can't close (the two straights nearly parallel, or a length would go negative) the error names the piece to change.
4. **Run `pnpm track check <id>`** (or `--all`). It prints and writes to `tests/e2e/output/track-check/<id>/`:
   - **shape:** closing gap before and after, self-crossing, track corridors closer than 3 m to each other, jumps in curvature, banking or surface height, room for a 12-car grid behind the line;
   - **corners:** number, direction, radius, angle, banking and the predicted speed per class on the centreline;
   - **driving:** the best clean lap per class with the handling bench driver, average speed, and the race lengths of the lap choices;
   - **AI:** one 8-car race per class at the shortest lap choice: finishers, invalid laps, overtakes, contacts per car per lap, spins;
   - **targets:** the general targets every track should meet, each marked met or MISS: race lengths of the lap choices per class (≈ 1.5 / 3 / 5 min, within 1–2, 2.3–3.7 and 4–6 min at the best lap), and in the AI race A1 (all finish, valid laps), A2 (at least 5 overtakes in the short race) and A6 (at most 0.25 spins per car). The track's own targets (T1–T5, O8, R1–R6…) are tests next to it;
   - **performance:** draw calls and triangles of the real renderer at Low quality in three views against the Low budget (100 draw calls, 700k triangles);
   - **pictures:** `map.svg` (top-down, corner numbers and speeds, checkpoints, start line) and `grid.png`, `corner.png` (slowest corner), `wide.png` rendered by the game.
   `--no-render` skips the pictures and the performance draw (a few seconds a track); `--no-ai` skips the race. It exits with an error on shape problems, an over-budget venue or page errors.
5. **Adjust and repeat** until the shape is clean, the lap times and race lengths fit the [targets](#srl-stock-tracks-prompt-08--implemented) for its type, the AI finishes cleanly and the pictures look right. Then add the track's targets as tests, as for the existing tracks.

The four existing ovals were converted to specs without changing a single number: `shared/src/track/specs.test.ts` compares them with a frozen copy of the old helpers (`shared/src/track/fixtures/`), and the golden hashes are unchanged.

## Track editor (prompt 14)

**Implemented (prompt 14, part 3):** a **dev-only visual editor** for the same specs, for people who prefer dragging to typing. It is a page of the client's dev server (`client/editor.html`, code in `client/src/editor/`) and is not part of the game: `pnpm build` builds only `index.html`, and Save exists only on the dev server.

**Run it:** `pnpm dev`, then open `http://localhost:5173/editor.html`. `?spec=<id>` opens a track, `?template=<kind>` starts from a template (`road-course`, `street-circuit`, `roval`, `short-oval`…).

**What it does:**
- **Open** a track from `TRACK_SPECS` or start **from a template**. Oval templates (`oval` specs) show their numbers and a **Convert to pieces** button, which turns them into a piece list with the same shape.
- **Top-down plan** (left): asphalt by width, kerbs, run-off coloured by surface, barriers, gates, the start line, piece numbers and the AI racing line (cyan). Click a piece to select it (yellow); the wheel zooms and dragging empty space pans.
- **Drag handles** on the selected piece: yellow changes a straight's length, pink a turn's radius, teal a turn's angle. Values are rounded (1 m, 1°) and clamped (length ≥ 5 m, radius ≥ 10 m, angle 5–270°).
- **Piece fields** (panel): type, direction, length, radius, angle, banking (+ = outside higher), spirals in and out, and for road specs width, elevation at the end of the piece, kerbs and run-off per side (surface and width). Spec fields: id, name, width and the road block (kerb width, default run-off). **Insert** a straight, left or right turn after the selected piece, **move** it up or down, **delete** it; **Undo** (Ctrl+Z) keeps the last 200 edits.
- **Auto close** marks the longest straight `close: "along"`, the straight most nearly perpendicular to it `close: "across"` and the last turn `closesHeading`, so the builder closes the loop exactly ([step 3 above](#how-to-add-a-track-prompt-14)). Marks the spec already has are kept.
- **Live track check** (panel): the builder's problems and how far it had to move the closing pieces, the shape checks of `pnpm track check` (closing, crossing, corridors, curvature, banking and height jumps, grid room, and on road specs barrier corridors, width changes, grades and crests), the road summary (width, elevation, steepest grade, barrier distances) and whether the AI line stays inside the track. Lap times, the AI race and the render budget stay in `pnpm track check`, which is still the check before a track is committed.
- **3D preview** (right) in the game look, rebuilt 0.4 s after an edit with the real renderer at a chosen graphics quality (ovals with their venue; road specs get a venue in part 4); the camera parks behind the selected piece. **Drive** puts SRL Stock or SRL Open on the track with the real physics and the keyboard controls (click the preview first); **AI race** runs 8 mixed AI cars; **Stop** goes back to editing. The HUD shows speed, lap, surface and track-limit warnings.
- **Save** writes `shared/src/track/specs/<id>.ts` through the dev server (a small Vite plugin, `client/src/editor/save-plugin.mjs`) and formats it with Biome. The id must be lowercase letters, digits and dashes. Saving an existing id replaces that file; a **new** id is written but not added to the game: add it to `TRACK_SPECS` (`shared/src/track/specs/index.ts`) and give it a track file as in step 1, then run `pnpm track check <id>`.

**Not in the editor, on purpose:** importing or tracing real circuits (every layout is built from pieces and must be original, see the status note at the top), venue editing (venues come from the track data), and anything for players: a player-facing editor is a separate long-term idea.

## Road courses (prompt 14)

**Implemented (prompt 14, part 2):** the track system takes road courses and street circuits as well as ovals. A spec with a `road` block (`RoadSpec`: kerb width, default run-off, and how far width changes and barrier moves are eased) builds a `TrackDef` with `road` data (`RoadDef` in `shared/src/track/types.ts`, read through `shared/src/track/road.ts`). Ovals have no `road` data and take exactly the old code paths, so their golden hashes are unchanged.

**Turns both ways.** Turns go `left` or `right`; chicanes are two short opposite turns joined by one spiral. Banking is in degrees with the **outside always higher** for positive values, so a right turn banks the other way to a left turn; 0 is flat and a small negative value is off-camber (the outside lower). The physics treats banking either way: grip gains on the side that leans into the turn and loses where the slope leans away (`availableGrip`'s against-camber term).

**Per piece** (`RoadPieceFields`):
- `width`: the racing-surface width along the piece; it eases (smootherstep, `widthBlend`, default 40 m) from the neighbouring width, never a step.
- `elevation`: the centreline height at the end of the piece; heights ease from knot to knot along the lap.
- `kerbs`: `none`, `inside`, `outside` or `both` (default `both` on turns, `none` on straights).
- `runoff`: per side (`left`/`right`) or per turn side (`inside`/`outside`, which wins): `grass`, `gravel` or `paved`, and its width, which is where the barrier stands.

**Across the road** (`roadSurfaceAt`): racing surface → kerb (`kerbWidth`, e.g. 1.5 m) → run-off → barrier. The whole cross-section is one plane at the road's banking and elevation (`surfaceHeight`), so the physics, the mesh and the car's pose agree (the drawn kerb is a solid 3 cm block standing on that plane, for looks only: the physics reads the plane; see [watertight ground](../art-and-audio/design-language.md#watertight-ground-prompt-19)). Barrier distances ease over `barrierBlend` (default 40 m) where they change.

| Surface | Grip | Drag | Feel |
|---|---|---|---|
| Track | full | none | — |
| Kerb | loses 30% of the grass grip loss (`KERB_GRIP_SHARE`) | 15% of grass drag (`KERB_DRAG_SHARE`) | a camera rumble in the client; drawn red and white |
| Grass | as the oval grass | as the oval grass | — |
| Gravel | loses 1.2× the grass grip loss (`GRAVEL_GRIP_SHARE`) | 2.25× grass drag (`GRAVEL_DRAG_SHARE`; 4× in part 2, eased in part 4 so a car that stops in a trap can drive out) | slows hard: about 1.6× what grass costs at 100 km/h (R3) |
| Paved run-off | full | none | street circuits: no penalty but the wall is close |

**Barriers** on both sides use the oval wall's rules (impact loss, brush loss, scrape, turning parallel), so a barrier never needs new physics. Road courses put them far (20–35 m behind the kerb in the template), street circuits close (3 m, more at the hairpin).

**Elevation** is gentle: gravity acts along the slope (`g × slope` on the drive force, in the shared physics), and there are no jumps or crests: the car never leaves the ground. `pnpm track check` fails a grade over 8% (`ROAD_MAX_GRADE`) or a crest or dip tighter than 1500 m (`ROAD_MIN_VERTICAL_RADIUS`).

**Track limits** (rules in `shared/src/race/track-limits.ts`): a car is beyond the limits when the whole car is past the kerb. Gaining at least 5 m of lap distance (`TRACK_LIMIT_MIN_CUT`) beyond the limits on the inside of a turn is a **corner cut**: a warning when the car comes back. Every third warning (`TRACK_LIMIT_WARNINGS_PER_PENALTY`) adds **3 s** (`TRACK_LIMIT_PENALTY_SECONDS`) to the car's race time; the finishing order counts the penalty, and the results show the warnings and the penalty. Running wide on the outside is not a cut (it costs time by itself). Ovals have no track-limit rules yet (`TODO(open-question #54)`); ranked rules are open question #53.

**AI racing line** (`shared/src/ai/racing-line.ts`): worked out once per track from its data alone: a blend of the minimum-curvature line and the shortest path, kept 1.6 m inside each edge (`LINE_EDGE_MARGIN`). The blend leaves straight braking zones, which this car needs: it can brake only a little while turning (`maxTurnDecel`). Corner speeds and braking points come from each class's grip (`lineCornerSpeed`). No track has its own AI code. Between two turns the same way the line can stay on the inside rather than swing out (see `ideas/inbox.md`).

**Track check on road courses** adds a **Road** section (width range, elevation range and steepest grade, kerb and run-off lengths per surface, barrier distances, whether the AI line stays inside the track) and these shape checks: a barrier nearer to another part of the track than to its own, width changing by more than 0.2 m per metre, grades and crests as above.

**Visuals.** `client/src/render/road-mesh.ts` sweeps the road from the same data: asphalt as wide as the data says, white edge lines, red and white kerbs (`ENV.kerbRed`, `ENV.kerbWhite`, 2 m blocks), run-off coloured by surface, padded barriers with an ink cap both sides, a grass bank behind them and the venue's flat ground under the whole circuit (part 4).

## The road courses (prompt 14, part 4) – Implemented

Two original courses built with the builder (`shared/src/track/specs/fernhallow-park.ts`, `port-vellamy.ts`). Both names are made up; a web search (December 2026) found no circuit, venue or racing event called "Fernhallow" or "Port Vellamy", and the layouts are drawn from the template pieces, not traced from any real circuit.

| | Fernhallow Park | Port Vellamy |
|---|---|---|
| Type, series | Road course; SRL Stock and SRL Open | Street circuit; SRL Open only |
| Lap, width | 4057 m, 14 m, raced clockwise | 3131 m, 12 m |
| Corners | 11: Hairpin (r 25 m, 135°) at the end of the 705 m pit straight, Turn 2, the Sweepers (three linked bends, 170–180 m, banked 3°), Turn 6, a chicane (two 32 m bends), Turn 9 (90°), a fast right, the last turn | 9: eight 90° city corners (r 22–26 m) and a 180° hairpin (r 13 m); a 544 m boulevard straight |
| Elevation | 0–9 m, steepest grade 2% | flat |
| Run-off | grass, gravel on the outside of every turn (both sides at the chicane), 1328 m of gravel; barriers 4–45 m from the edge; 2524 m of kerbs | paved, barriers 3–12 m from the edge; 858 m of kerbs |
| Bench lap | stock **67.82 s**, open **61.10 s** | open **64.18 s** |
| Laps (default first) | stock **1** / 3 / 4 (≈ 1.1 / 3.4 / 4.5 min), open **1** / 3 / 5 (≈ 1.0 / 3.1 / 5.1 min) | open **1** / 3 / 5 (≈ 1.1 / 3.2 / 5.3 min) |
| Tyre wear factor | **0.6** | **0.7** |
| Venue | parkland | city |
| Performance, Low (worst view) | 82 draw calls, 480k triangles | 81 draw calls, 581k triangles |

**Lap choices** aim at about 1.5, 3 and 5 minutes like the ovals'; a 1.5-minute race does not fit a 61–68 s lap, so the shortest is 1 lap (≈ 1 min) rather than 2 (≈ 2.2 min), the nearer of the two. TODO(open-question #6): race length is still a placeholder.

**Tyre wear (W3).** The longest race costs 1–3% lap time to wear at 1× with the factors above, for all three course and class pairs (`shared/src/testing/tyres.test.ts`). On a road course the test driver already slides a little out of a hairpin on unworn tyres (power on at low speed), so the "no slide" check there asks that wear adds no more than SPIN_ANGLE/10 to the unworn slide. #50 stays open for the ovals.

**Targets R1–R6** (`shared/src/track/road-courses.test.ts`; R5 in the AI tests):

| # | Result |
|---|---|
| R1 | Braking at 90% of the stock car's brakes laps Fernhallow in **68.93 s**; braking at 30% takes **72.38 s** (3.5 s slower); planning on 130% never completes a clean lap (off the track at the hairpin, into the barrier). The open car stops from 250 to 70 km/h in **35.6 m**, 58% of the stock car's **61.5 m** (O4). |
| R2 | Predicted on the centreline (stock / open): slow — Hairpin 92 / 97 km/h, both chicane bends 104 / 110; medium — Turn 9 136 / 146, last turn 164 / 179, Turns 2 and 6 178 / 196; fast — Turn 4 241 / 278, the Sweepers and the fast right 248 / 289, Turn 5 255 / 300. The open car's gain is largest in the fast corners (about +16%, against +9% in the medium and +6% in the slow ones). |
| R3 | Using the kerbs is **1.4%** faster than a course without kerbs for the stock car (67.82 against 68.80 s), **2.2%** for the open car (61.10 against 62.45 s). A straight line across the inside of Turn 9 gets exactly one track-limits warning. Coasting one half second from 100 km/h, gravel (the hairpin's trap) costs **33.4 km/h**, grass **20.4 km/h**. |
| R4 | On Port Vellamy, running along the outside kerb of Turn 3 costs nothing measurable against the line (−0.3 km/h over a second); a 10° hit on the boulevard's barrier at 100 km/h costs **39 km/h** in a second. A 10° hit at 250 km/h with opposite lock after it spins the open car (slip 88°). |
| R5 | A1, A3 and A6 hold on both courses for each class, except A1 for open-wheel races at Fernhallow (the bench driver); A2 does not hold on either, A4 holds for the stock car only: open question #55, numbers in [ai-opponents.md](ai-opponents.md#road-courses-prompt-14). |
| R6 | The open car laps Fernhallow **9.9%** faster than the stock car (61.10 against 67.82 s); the test asks for at least 6%. |

**Gravel.** Part 2's gravel (4× grass drag) stopped a car that ran in so dead that it could not drive out at low speed; at **2.25×** (`GRAVEL_DRAG_SHARE`) gravel still costs clearly more than grass (R3) and a stopped car drives out (`road.test.ts`).

**Venues for any layout** (`client/src/render/road-venue-layout.ts`, pure and unit-tested, and `road-venue.ts`), laid out from the track and its theme:
- **Pit straight**: the longest straight through the line. Pit garages (10 stalls, `ROAD_VENUE.pitStalls`) on the inside of the lap, in one row at the farthest barrier along it, with the paddock (garages, team trucks) behind them; the main grandstands opposite, centred on the line, with a press box and flags; the timing pylon; a start/finish gantry over both barriers (`gantry_road_lL_rR`, one model per span from `startGantrySpan`) carrying the track name. Since prompt 15 the garages stand behind the pit lane's boxes (one per box, from the shared lane data) and the barrier on the pit side gives way to the pit wall and the garage wall, which cars collide with.
- **Key corners**: grandstands at the two slowest corners (`cornerStandCorners`), a marshal post at the outside of every corner entry (`marshal_post`, orange `PROP_COLOURS.marshal`), billboards along the longest back straight and two by the main stands (the series' made-up brands).
- **Scenery**: parkland clumps of trees and bushes, scaled with the venue's area; hills outside.
- **Street circuit** (`environment: "city"`): city blocks (`city_block_low/mid/tall`, eight light tints from `CITY_TINTS`) along the streets, each with a shop front showing one of 16 made-up shop names (`SHOP_NAMES` in `signage.ts`, an atlas texture), a grid of blocks filling the rest of the view, and catch fences (3.2 m) along every barrier closer than 5 m to the road.
- Every prop is placed clear of the track and apart from the others (exact rectangle overlap, `road-venue-layout.test.ts`); the ovals' venues are unchanged.

**Start screen**: the track cards show both road courses, filtered by series (Port Vellamy only under SRL Open), with the map drawn from the track data and the type ("Road course", "Street circuit") and facts ("11 corners · 9 m climb", "9 corners · flat"). Five cards now share one row and shrink to fit it; in a window under 700 px tall the maps and padding get smaller, so the start screen still fits 800 × 600 without scrolling (hud-slant e2e checks this).

**Track limits in the HUD**: a corner cut shows a yellow banner, "⚠ TRACK LIMITS · WARNING 1/3", for 3 s (`TRACK_LIMIT_BANNER_SECONDS`), or "⚠ TRACK LIMITS · +3 S PENALTY" when the third warning adds the penalty; the HUD's timing panel then shows a "Penalty" row with the seconds added.

## Copperbeck Ridge (prompt 17 part D) – Implemented

SRL GT's home track: an original road course through wooded hills (made-up name; a search found no real circuit of that name), built with the track builder like the others (`shared/src/track/specs/copperbeck-ridge.ts`; spec → `pnpm track check copperbeck-ridge` → adjust). Raced **anticlockwise** (the first anticlockwise road course).

| | Copperbeck Ridge |
|---|---|
| Length | **4.28 km** (2.66 mi), 13 m wide, kerbs 1.5 m |
| Corners | 15 turns in nine named corners (Millrace, Beckside, Ridge Sweepers, Ridge Esses, Quarry Hairpin, Keeper's Twist, Beck Bends, Copper Corner, Valley Bend); the start screen counts 8 corners (it leaves out the flat-out bends) |
| Elevation | **30 m** from the valley to the ridge; at most a 4.7% grade, no crest tighter than 1500 m |
| Fast section | the climb through Beckside (about 215 km/h in a stock car's terms) and the **Ridge Sweepers**, three long bends at 240–290 km/h; the **Beck Bends** down the hill are flat out |
| Slow technical section | **Quarry Hairpin** (22 m, about 85 km/h, the slowest corner) dropping into the old quarry, then **Keeper's Twist**, a tight right-left (50 m, about 130 km/h) |
| Long straight | the **valley straight**, 650 m, with the pit lane on the inside (left) |
| Run-off | grass outside the fast bends, gravel outside the braking zones, barriers 4–40 m back (a 4 m verge inside the 22 m hairpin, whose barrier would otherwise stand past the turn's centre) |
| Pit lane | left side, 580 m: in 110 m before the line, after Valley Bend (an entry 230 m before the line branched off at the bend's apex, where the racing line runs, and changed a passing open car's lap), out at 470 m, 80 km/h, 12 boxes |
| Tyre wear factor | **0.8** (hill tarmac, between Fernhallow Park's 0.6 and Port Vellamy's 0.7 and the ovals' 1) |
| Venue | `woodland` environment: moss-green ground, dark pines and copper beeches (1.4× the trees of an open venue, a little closer to the track), grey rock outcrops, grey-blue ridges behind; 6 front grandstand sections and 3 per turn group; six of the made-up decal sponsors (TORQMOSS, MAPLEFLUX, KESTRAFIN, GLIMMERJAR, HALVIK, COBALTINE) |

**Which series:** **SRL GT** (home series, `series: "gt"`) and **SRL Open**, not SRL Stock. The narrow hill road with a slow quarry section suits the lighter cars with downforce; the 1.6-tonne stock car would be by far the slowest there (72.5 s against 66.1–67.6 s) with its soft brakes and lazy direction changes, and it already has Fernhallow Park as its road course.

**Lap choices** (`gtLaps`, `openLaps`): **1** / 3 / 5 for both (about 1.1, 3.4 and 5.6 minutes). **Best clean laps** (handling bench): open **66.10 s**, GT **67.05 (CFT Racing) / 67.38 (Brennvik) / 67.10 (Ostvald) / 67.55 (Ilvane)** (G2: 0.75%), stock 72.48 s (not raced). The quarry section was tuned for the GT balance: a 28 m hairpin and a 38 m twist put the makes 1.6% apart (the rear-heavy makes lost time in the tight direction changes); a 22 m hairpin and a 50 m twist bring them within 0.75%. A wider Millrace (42–44 m, which the bench driver gets the open car round on a solo lap) cost other targets: open question #68.

**Targets on Copperbeck Ridge** (`shared/src/track/copperbeck-ridge.test.ts` for both classes):
- **R1** braking matters: braking 10 m late for every corner runs off the track; braking timidly (30% for the GT car, 20% for the open car, whose brakes are much stronger) costs over 3 s a lap. The open car's reference plan is 85% of its grip at 70% braking: the plan's 94% / 90% spins it here and at Fernhallow Park (#68; the pit-lane check uses the same gentler plan for the open car here).
- **R2** at least two slow, medium and fast corners (by the stock car's predicted speed, the yardstick of every road course): slow Millrace (116 km/h) and Quarry Hairpin (84); medium the Esses (197), Keeper's Twist (130) and Valley Bend (183); fast Beckside, the Sweepers, the Beck Bends and Copper Corner. The GT and open cars' advantage is largest in the fast corners.
- **R3** kerbs are a little faster than no kerbs (restated: under 3.5% here, against Fernhallow Park's 3%; on this 13 m road with 15 kerbed turns the GT car gains 3.0%, the open car 2.2%, whatever the kerb width), cutting Millrace's inside gives a warning, gravel slows a car clearly more than grass.
- **R4** (street-circuit walls) does not apply.
- **R5** the AI targets for each class (`tracks-ai-gt-copperbeck.test.ts`, `tracks-ai-open-copperbeck.test.ts`): A1, A3 and A6 hold for both; A2 (passes after lap 1: none among Easy GT cars, 1.75 per race among Easy open cars, 3 asked) and A4 (Medium ahead of Easy in every seed) do not yet, as on the other road courses (#55; #65 for GT). The narrow hill road with few braking zones besides Millrace and the quarry leaves little room to pass.
- **R6** the classes in order: open fastest, every GT make next, the stock car (not raced) far behind.
- **W1** with the home series' GT car (the stock car is not raced here), **W3** at 1×: every GT make's 5-lap race costs 1.0–1.4% (in the band), the open car's 0.95% (at most 3%; at a factor of 0.9 the mid- and rear-engined makes lost 1.2% in their last lap, over W3's 1% step).
- **G1/G2:** every GT make between the open and stock cars, within 0.75% of each other (`gt-balance-copperbeck.test.ts`).
- **Start gantry:** its span at the line is 21.5 m and 25.5 m (pit lane on the left); three.js drops "." from node names when it loads a model, so a half metre is written `p5` in the gantry's name (`gantry_road_l21p5_r25p5`, `roadGantryName`).
- **Pit stops:** a four-tyre stop costs 23.0 s (GT) and 23.4 s (open); at High wear the 5-lap GT race runs on one set (a stop after lap 2 costs 17.6 s more).

## Pit lanes (prompt 15)

Every track has a pit lane: **track data** (`TrackDef.pit`, a `PitLaneDef`, built from a spec's `pit` field; read through `shared/src/track/pit.ts`), so the physics, the surface, the lap rules, the pit rules, the AI, the venue mesh, `track check` and the editor all use the same numbers. A track without `pit` behaves exactly as before.

**Shape** (along the lane, `u` from its entry; sideways from the track edge on the pit side):

    entry ── taper (open, eases out) ── pit-in line (wall starts, limiter on) ── 15 m ── 12 boxes × 13 m ── 15 m ── pit-out line (limiter off) ── … ── exit taper (eases back in) ── exit

- The lane is on the **inside** of the lap: an oval's infield (left), a clockwise road course's right. It leaves the track at `entry` (m before the line), runs over the start/finish line and is back on the track at `exit` (m after it), so a lap driven through it counts like any other.
- **Entry** (`taper`, default 60 m): the lane eases out from the track edge; it is open to the track, the only way in, and paved from the track edge.
- **Pit wall** (`wallGap` from the track edge, 0.8 m thick): from the pit-in line on, and through the exit until it meets the track edge, so a car on the track cannot get into the exit and a car in the lane can only leave at its end. **Garage wall** `laneWidth` (default 12 m) beyond the pit wall, the whole length. Both are **two-sided walls in the physics** (`shared/src/car/walls.ts`): a car stays on the side it was on (P1, `shared/src/race/pit.test.ts`). On a road course they replace the barrier on the pit side along the lane.
- **Inside the lane:** the boxes in a row 2.5 m from the garage wall (`PIT_BOX_WALL_GAP`), the fast lane 3.5 m inside them (`PIT_FAST_LANE_GAP`). A car turns into its box after the box before it (`pitTurnIn` = box spacing − 3 m), so it never cuts across a car being serviced there.
- **Surface:** the lane is paved and drives like the track (`Surface.Pit`); lap times of a car that never uses the lane are the same to the bit with and without it on every track (`shared/src/testing/pit-stops.test.ts`).

| | Side | Entry / exit (m from the line) | Lane | Speed limit | Wall gap | Taper |
|---|---|---|---|---|---|---|
| Proving Oval | left | 230 / 210 | 440 m | **120 km/h** | 6 m | 60 m |
| Dustvale Bowl | left | 150 / 150 | 300 m | 80 km/h | 5 m | 50 m |
| Brinecliff Speedway | left | 300 / 420 | 720 m | 120 km/h | 7 m | 70 m |
| Larkmoor Superspeedway | left | 350 / 500 | 850 m | 130 km/h | 8 m | 80 m |
| Fernhallow Park | right | 250 / 450 | 700 m | 80 km/h | 6 m | 60 m |
| Port Vellamy | right | 110 / 380 | 490 m | 60 km/h | 1 m | 40 m, lane 10 m |

- The **speed limits** follow the track's size (a short bowl and the road courses slow, the big ovals faster), and set what a stop costs. The Proving Oval's went from 100 to **120 km/h** in this prompt: its lane is long for a short lap, and at 100 km/h a well-timed stop at High wear only broke even with no stop (P3).
- **Fernhallow Park:** the lane runs inside the main (pit) straight on the right, the inside of the clockwise lap: in from the last straight, out well before the hairpin's braking zone.
- **Port Vellamy (the compromise):** a street circuit has no room for a full pit lane, so its lane is narrow (10 m instead of 12), its wall only 1 m from the track edge (a concrete block line, like a temporary street pit), its entry and exit short (40 m tapers) and its limit low (60 km/h). It still holds 12 boxes along the start straight, in just after Turn 9. The garage wall stands where the street's barrier was, so the buildings behind did not move.
- **What a stop costs** (P2; the test driver, a 4-lap race with a stop after lap 2 against the same race without, no tyre wear; `pitStopCost` in `shared/src/testing/pit-bench.ts`):

| | Four tyres | Right side (ovals) | Of which in the lane |
|---|---|---|---|
| Proving Oval, stock / open | 22.1 / 22.6 s | 18.1 / 18.6 s | 25.2 / 24.3 s with the service |
| Dustvale Bowl, stock | 21.9 s | 17.9 s | 23.8 s |
| Brinecliff Speedway, stock / open | 22.4 / 23.0 s | 18.4 / 19.0 s | 29.2 / 27.8 s |
| Larkmoor Superspeedway, stock / open | 22.5 / 22.6 s | 18.5 / 18.6 s | 30.7 / 29.1 s |
| Fernhallow Park, stock / open | 23.3 / 23.9 s | – | 31.1 / 29.7 s |
| Port Vellamy, open | 23.6 s | – | 29.6 s |

  The right-side stop is always exactly 4 s cheaper (the service time). "In the lane" is entry to exit including the service; the rest of the lane time is what racing those metres would take anyway.
- **When a stop pays** (P3/P4, the test driver, 10 laps, `shared/src/testing/pit-stops.test.ts`): on the **Proving Oval at High wear** no stop takes 275.1 s; a four-tyre stop after lap 3/4/5/6/7 changes that by +5.7 / +0.4 / **−1.3** / −0.6 / +3.4 s, right side only +6.7 / +3.0 / +0.8 / +0.4 / +2.7 s (late in the race the right-side stop is as good as four tyres, P4). On **Brinecliff at High wear** (its surface wears 1.8× faster) a stop after lap 3/4/5 saves 14 / 26 / 29 s, the right side only after lap 4 about 10 s; the test driver, which does not slow for worn tyres, cannot finish stops after lap 5. At **Normal wear** every stop costs 17–23 s on both (no stop ever pays).
- **Fernhallow Park at High wear** (measurement only, the longest races): with the stock car (4 laps) no stop takes 289.1 s and a stop after lap 1/2/3 costs 20.5 / 19.5 / 20.4 s, so no stop is faster. With the open car (5 laps) the test driver cannot finish without a stop (it spins on the worn rears and stops, it does not slow for them); with one stop after lap 2 or 3 it finishes in 335.8 s (310.1 s at Normal wear, no stop). On Port Vellamy (open, 5 laps, High wear) a stop after lap 3 saves 47.5 s (449.2 s without). Whether High wear should mean the same on every track was open question #59; prompt 16 answered it per track (below).
- **High wear per track (prompt 16, open question #59).** High wear should make a stop worth considering in each track's longest race, and the surfaces wear differently, so a track may set its own High multiplier (`TrackData.highTyreWear`, read with `tyreWearFor(choice, trackId)`; the start screen shows the track's number on the High button). Normal stays 1× everywhere.

  | Track (longest race) | High | What it means (test driver, P3) |
  |---|---|---|
  | Proving Oval (10) | 3× | a stop after lap 5 beats none by 1.3 s: a close call |
  | Dustvale Bowl (20) | 3× | most AI cars stop once (P5 measured at prompt 15) |
  | Brinecliff Speedway (10) | **2.5×** (was 3×) | no stop 383.9 s; one stop after lap 4/5/6 saves 24.5 / 26.5 / 24.8 s. At 3× (5.4× on its abrasive surface) a set was dead in about 3 laps and two AI cars stalled on the banking after their stop; at 2.5× all 12 AI cars stop once and finish, with no touches in the lane. 2× was a coin toss (a stop after lap 5 saves 1.5 s) |
  | Larkmoor Superspeedway (6) | 3× | **no stop ever pays**: flat out with grip to spare, even 10× wear costs no lap time (no stop 326.8 s, any stop +22.3 s). Still open in #59: a per-track factor cannot help; a wear model where worn tyres need more slip angle for the same grip (more cornering drag on the banking) might |
  | Fernhallow Park (stock 4, open 5) | 3× | since prompt 16's brakes the test driver cannot finish 4 laps without a stop (it spins on the worn rears); one stop after lap 1/2/3 finishes in 312.1 / 310.7 / 311.9 s. A stop is needed with both cars |
  | Port Vellamy (5) | 3× | a stop after lap 3 saves about 47 s |

**Venue props stay off the track and out of the pit lane (prompt 16, open question #60).** Until prompt 16 the oval start/finish gantry stood its inner leg 8 m inside the track edge, which on every oval with a pit lane was inside the lane. Its legs now come from the track data (`ovalGantryLegs` in `shared/src/track/pit.ts`): the inner leg stands on the pit wall at the line, its footing as wide as the wall (0.8 m), and the model build makes each oval's gantry from those numbers (`gantry_wW`). A test (`client/src/render/venue-layout.test.ts`) samples the footprint of every prop the oval venue places (gantry legs, footbridge towers, light towers, billboards, grandstands, pit garages, the paddock) every half metre and checks that none stands on the racing surface (apron included) or the paved pit lane; with the old leg it fails on three ovals.

**Checks.** `pnpm track check` checks each lane (`pitIssues` in `shared/src/testing/track-check.ts`): the data is sound (speed limit set, the boxes fit between the pit-in line and the exit, `pitProblems`, which `buildTrack` also enforces), the garage wall keeps 3 m from every other part of the track, the lane never crosses the racing surface, on a road course the AI racing line keeps 1.5 m from the pit wall and the exit does not merge on the inside of a bend tighter than 250 m (where the line clips the apex). An oval's exit blends onto the apron at the entry of turn 1 by design. The SVG map draws the lane, its wall, the pit-in and pit-out lines and the boxes. All six tracks pass. The [editor](#track-editor-prompt-14) shows the lane and edits it (on/off, side, entry, exit, boxes, limit, taper, wall gap) with live warnings.

## Questions this doc must answer

- How many tracks at web release? (**Draft:** 3 layouts × 2 times of day. Built so far: the three SRL Stock ovals, the Proving Oval and, since prompt 14, the Fernhallow Park road course and the Port Vellamy street circuit, daytime only.)
- Default lap counts per track type? (**Set for now:** about 1.5 minutes by default, with about 3 and 5 minutes on offer; still open question #6.)
- Does weather appear in ranked?

## Open questions

- Pit stops: yes (prompt 15, [Pit lanes](#pit-lanes-prompt-15)); their rules in ranked are open question #57.
- Mirrored/reverse layouts to stretch content?
- Player-made tracks (track editor for players) — long-term idea?
