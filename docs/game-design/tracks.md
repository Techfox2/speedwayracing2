# Tracks

> **Status: Draft.** All track layouts and venues are original and fictional. No copies of real or game tracks.

## Track types – Draft

| Type | Length (feel) | Banking | Racing style |
|---|---|---|---|
| Oval | Medium | Medium | Drafting packs, high speed |
| Tri-oval | Medium–long | Medium–high | Drafting, a kink on the front stretch |
| Superspeedway | Long | High | Big packs, constant drafting |
| Short track | Short | Low–high | Close contact, braking matters |
| Road-course infield (later) | Mixed | Low | Turns, braking zones |
| Figure-eight (fun mode, later) | Short | Flat | Crossing traffic, chaos |

## Conditions

| Condition | Effect | Launch? |
|---|---|---|
| Day / dusk / night | Lighting, visibility, mood | Day + night at web release |
| Rain / wet | Lower grip, spray reduces visibility | Later (see ideas inbox) |
| Wind (maybe) | Changes drafting strength | Open question |

Ranked uses a **fixed rotation** of tracks and conditions so results are comparable.

## Environment themes – Draft

Desert, coastal, city at night, mountain, industrial, winter. Themes change scenery and lighting, not the racing surface, unless the mode says so.

## Track data

**Implemented (M1):** tracks are data (`TrackDef` in `shared/src/track/`): a start pose, a list of straight and arc segments with banking per segment, a width, and a banking blend distance. The placeholder **Proving Oval** (two 400 m straights, two 150 m-radius turns banked 18°, straights 4°, 18 m wide, run counter-clockwise) is the only track so far. The outer wall sits at the outer edge; inside the inner edge is grass.

**Checkpoints (prompt 02).** `TrackDef.checkpoints` lists checkpoint gates as distances along the centreline, in driving order; the first is always 0, the start/finish line. `buildTrack` rejects a track without at least one more gate, or with gates out of order. A gate spans the racing surface plus 4 m on each side (`CHECKPOINT_GATE_MARGIN`). The Proving Oval has the line plus four gates: turn 1 apex, middle of the back straight, turn 2 apex, and 100 m before the line.

Lap rules (`shared/src/race/laps.ts`):
- A lap counts only if every gate is passed **in order**, followed by the line, forwards.
- Passing a gate out of order (for example after cutting across the infield, which misses the turn gates) marks the lap. Crossing the line then records an **invalid lap** that does not count towards the race distance. The lap timer restarts.
- Driving back through a gate means it has to be passed again. Reversing over the line and driving back across it does nothing.
- Moves of more than 20 m in one step never count as crossings. These happen when the nearest centreline point flips across the infield.
- **Wrong way:** the warning shows after 1 s of moving backwards along the track faster than 3 m/s, and clears as soon as the car moves forwards.

**Visuals (prompt 04).** The racing surface, markings and trackside are swept along the shared track data at load time (`client/src/render/track-mesh.ts`), so what is drawn always matches the physics; a unit test checks the surface against `surfaceHeight`. The Proving Oval shows: asphalt with grain and a darker racing groove, white edge lines, dashed lane lines, a chequered start/finish line, a 4 m paved apron with a blue band, a padded outer wall with a cap, a catch fence with posts, a grass bank behind the wall, and a visual-only pit lane with pit wall and stalls on the infield side of the front straight. Around it: grandstands with a crowd on the front straight and in both turns, a press box, light towers, an infield paddock (garages, media centre, team trucks), a timing pylon, a start/finish gantry showing the track name, a footbridge, billboards with made-up brands, flags, a car park, trees, bushes and hills. The props come from `assets/export/models/venue_props_01.glb` ([ADR 0008](../decisions/0008-script-generated-gltf-models.md)).

Visual only, not in the physics: the apron is still grass in the physics, and the pit wall, buildings and gantry legs have no collision (open questions [#30 and #31](../../roadmap/open-questions.md)).

Each track will eventually need: centre line spline, width, banking per segment, pit lane (if pit stops exist), start/finish line, checkpoints (done), sectors, AI racing lines, spawn grid. Built with a track editor in [`tools/`](../../tools/README.md).

## Questions this doc must answer

- How many tracks at web release? (**Draft:** 3 layouts × 2 times of day.)
- Default lap counts per track type?
- Does weather appear in ranked?

## Open questions

- Pit stops: yes/no (affects track design and race length).
- Mirrored/reverse layouts to stretch content?
- Player-made tracks (track editor for players) — long-term idea?
