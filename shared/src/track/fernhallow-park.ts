import { buildTrackSpec } from "./builder.js";
import { FERNHALLOW_PARK_SPEC } from "./specs/fernhallow-park.js";

/**
 * Fernhallow Park: the road course, a permanent circuit in open parkland raced clockwise by
 * both series (original, fictional layout and name; prompt 14 part 4). About 4 km: a long
 * pit straight into a heavy braking zone and a 25 m hairpin (R1), then Turn 2, three fast
 * sweepers taken at 240–290 km/h, a long back straight on the hill (9 m up, 2% at most) into
 * a chicane, the slow Turn 9, a fast right and the last turn onto the pit straight. Slow,
 * medium and fast corners (R2), red and white kerbs, wide gravel outside the corners and
 * grass elsewhere, barriers 20–45 m back.
 *
 * `laps`: about 1.5, 3 and 5 minutes for each class at its best lap (68.3 s stock, 61.3 s
 * open); a 2-lap race would be 2.3 min for SRL Stock, between the first two aims.
 * TODO(open-question #6): final numbers come from playtests.
 *
 * `tyreWear`: Smooth permanent-circuit tarmac: tyres wear 0.6× as fast as on the Proving
 * Oval, so the longest race costs about 1.1% (stock) and 1.2% (open) lap time to wear, a
 * little more every lap (W3). At 0.75 the worn open car's rears let go in Turn 6 on the last
 * lap (a 10–19° slide), so the factor stays below that.
 */
const built = buildTrackSpec(FERNHALLOW_PARK_SPEC);
export const FERNHALLOW_PARK = built.def;
/** Where things are on the track: each piece's start, end and apex, m along the lap. */
export const FERNHALLOW_PARK_LAYOUT = built.layout;
export const FERNHALLOW_PARK_DATA = built.data;
