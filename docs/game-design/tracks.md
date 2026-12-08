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

Each track will eventually need: centre line spline, width, banking per segment, pit lane (if pit stops exist), start/finish line, checkpoints/sectors for validation, AI racing lines, spawn grid. Built with a track editor in [`tools/`](../../tools/README.md).

## Questions this doc must answer

- How many tracks at web release? (**Draft:** 3 layouts × 2 times of day.)
- Default lap counts per track type?
- Does weather appear in ranked?

## Open questions

- Pit stops: yes/no (affects track design and race length).
- Mirrored/reverse layouts to stretch content?
- Player-made tracks (track editor for players) — long-term idea?
