import { buildTrackSpec } from "./builder.js";
import { COPPERBECK_RIDGE_SPEC } from "./specs/copperbeck-ridge.js";

/**
 * Copperbeck Ridge: a road course through wooded hills, raced anticlockwise; the SRL GT
 * series' home track, also raced by SRL Open (original, fictional layout and name; prompt
 * 17 part D). About 4.3 km: the valley straight with the pits into Millrace, a slow left;
 * the climb through Beckside to the ridge, 30 m up; the Ridge Sweepers, three fast bends;
 * the medium Ridge Esses and the ridge straight; the slow technical section, Quarry Hairpin
 * and Keeper's Twist, dropping into the old quarry; the fast Beck Bends down the hill;
 * Copper Corner and Valley Bend onto the straight. Grass outside the fast bends, gravel
 * outside the braking zones, barriers 18–40 m back, at most a 4.7% grade.
 *
 * Not SRL Stock: its 5 m, 1.6-tonne car has Fernhallow Park and the ovals, and on a narrow
 * hill road with a slow quarry section the stock car's soft brakes and lazy direction
 * changes make it the slowest car by far (about 9% off the open car's lap). The lighter,
 * aero GT and open cars suit it (see docs/game-design/tracks.md).
 *
 * `gtLaps` / `openLaps`: one, three and five laps, about 1.1, 3.4 and 5.6 minutes (GT best
 * laps 67.05–67.55 s, open 66.1 s).
 * TODO(open-question #6): final numbers come from playtests.
 *
 * `tyreWear`: hill tarmac, 0.8: the GT makes' longest race (5 laps) then costs 1.0–1.4% lap
 * time to wear (W3's band; 0.8–1.2% at 0.7), the open car's 0.95%. At 0.9 the mid- and
 * rear-engined makes lose 1.2% in their last lap, past W3's 1% step.
 */
const built = buildTrackSpec(COPPERBECK_RIDGE_SPEC);
export const COPPERBECK_RIDGE = built.def;
/** Where things are on the track: each piece's start, end and apex, m along the lap. */
export const COPPERBECK_RIDGE_LAYOUT = built.layout;
export const COPPERBECK_RIDGE_DATA = built.data;
