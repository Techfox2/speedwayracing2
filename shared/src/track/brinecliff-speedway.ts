import { buildTrackSpec } from "./builder.js";
import { ovalTemplatePieces } from "./oval-template.js";
import { BRINECLIFF_SPEEDWAY_SPEC } from "./specs/brinecliff-speedway.js";

/**
 * Brinecliff Speedway: the SRL Stock intermediate tri-oval, by the sea (original, fictional
 * layout and name). A mile and a half: two turns banked 22° (220 m spirals into a 143 m arc)
 * and a gentle 26° left kink banked 8° in the middle of the front stretch, with the
 * start/finish line on its apex. Flat out at top speed holds every lane, but at draft speed
 * the inside lane needs a lift (target T2): drafting and line choice decide the passes.
 *
 * `ai`: The kink is taken flat out: the AI may draft and pass through it.
 *
 * `highTyreWear`: High wear is 2.5× here (prompt 16): one well-timed stop in the longest race.
 *
 * `tyreWear`: Abrasive sea-air tarmac: tyres wear 1.8× as fast as on the Proving Oval (prompt 13), so the stock car's longest race costs about 1.2% lap time to wear (W3).
 */
const built = buildTrackSpec(BRINECLIFF_SPEEDWAY_SPEC);
export const BRINECLIFF_SPEEDWAY = built.def;
/** Where things are on the track, m along the centreline (tests, benches, tools). */
export const BRINECLIFF_SPEEDWAY_LAYOUT = ovalTemplatePieces(
  BRINECLIFF_SPEEDWAY_SPEC.id,
  BRINECLIFF_SPEEDWAY_SPEC.oval as NonNullable<typeof BRINECLIFF_SPEEDWAY_SPEC.oval>,
).layout;
export const BRINECLIFF_SPEEDWAY_DATA = built.data;
