import { buildTrackSpec } from "./builder.js";
import { ovalTemplatePieces } from "./oval-template.js";
import { DUSTVALE_BOWL_SPEC } from "./specs/dustvale-bowl.js";

/**
 * Dustvale Bowl: the SRL Stock short oval, a desert short track (original, fictional layout
 * and name). Half a mile: two tight, almost round turns banked 26° joined by short
 * straights. The turns are mostly spiral (100 m in and out of a 62 m arc), so they tighten
 * into the apex and open out again. At this radius full steering lock, not the grip, limits
 * the speed (`steeringLimitSpeed`): top speed into the turn runs into the wall, and the best
 * lap lifts and brakes to about 60% of top speed at the apex (target T1). Narrow (14 m), so
 * the field races nose to tail.
 *
 * `finalGateBeforeLine`: Behind the back row of a 12-car grid (47 m), so every car starts ahead of it.
 *
 * `ai`: The turns need a real brake: plan for it, or the AI lifts half a straight early.
 *
 * `tyreWear`: Tyre wear as on the Proving Oval (prompt 13). TODO(open-question #50): no factor gives W3's 1–3% here: full lock, not grip, limits the speed, so wear costs no lap time until the worn rears let go (a 15° slide on the last laps at 1.1×).
 */
const built = buildTrackSpec(DUSTVALE_BOWL_SPEC);
export const DUSTVALE_BOWL = built.def;
/** Where things are on the track, m along the centreline (tests, benches, tools). */
export const DUSTVALE_BOWL_LAYOUT = ovalTemplatePieces(
  DUSTVALE_BOWL_SPEC.id,
  DUSTVALE_BOWL_SPEC.oval as NonNullable<typeof DUSTVALE_BOWL_SPEC.oval>,
).layout;
export const DUSTVALE_BOWL_DATA = built.data;
