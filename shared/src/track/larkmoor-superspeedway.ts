import { buildTrackSpec } from "./builder.js";
import { ovalTemplatePieces } from "./oval-template.js";
import { LARKMOOR_SUPERSPEEDWAY_SPEC } from "./specs/larkmoor-superspeedway.js";

/**
 * Larkmoor Superspeedway: the SRL Stock superspeedway, out on the plains (original,
 * fictional layout and name). Two and a half miles and 24 m wide: very long, sweeping turns
 * banked 31° (300 m spirals into a 290 m arc), long straights and a 24° tri-oval kink banked
 * 9° on the front stretch. Flat out everywhere in every lane, even in a draft (target T3):
 * the race is decided by drafting in packs and lines.
 *
 * `ai`: The kink is taken flat out: the AI may draft and pass through it.
 *
 * `tyreWear`: Tyre wear as on the Proving Oval (prompt 13). TODO(open-question #50): no factor gives W3's 1–3% here: the car is flat out with grip to spare, so even tyres worn past the cliff (10× stock, 20× open) cost no lap time.
 */
const built = buildTrackSpec(LARKMOOR_SUPERSPEEDWAY_SPEC);
export const LARKMOOR_SUPERSPEEDWAY = built.def;
/** Where things are on the track, m along the centreline (tests, benches, tools). */
export const LARKMOOR_SUPERSPEEDWAY_LAYOUT = ovalTemplatePieces(
  LARKMOOR_SUPERSPEEDWAY_SPEC.id,
  LARKMOOR_SUPERSPEEDWAY_SPEC.oval as NonNullable<typeof LARKMOOR_SUPERSPEEDWAY_SPEC.oval>,
).layout;
export const LARKMOOR_SUPERSPEEDWAY_DATA = built.data;
