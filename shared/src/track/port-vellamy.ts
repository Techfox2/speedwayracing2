import { buildTrackSpec } from "./builder.js";
import { PORT_VELLAMY_SPEC } from "./specs/port-vellamy.js";

/**
 * Port Vellamy: the street circuit, SRL Open only, through the blocks of a harbour town
 * (original, fictional layout and name; prompt 14 part 4). About 3.1 km clockwise: the
 * start/finish street, a jog of three square corners down to Turn 4, the 900 m boulevard,
 * two rights into a dead-end street, a 13 m hairpin back along the parallel street, and two
 * rights onto the start/finish street. Every corner is a flat 90° city corner (22–26 m);
 * concrete walls stand 3 m behind the kerbs (8–12 m outside the corners at the ends of the
 * long streets) on paved run-off, so a mistake meets the wall (R4).
 *
 * `openLaps`: about 1.5, 3 and 5 minutes at the open car's best lap (64.7 s).
 * TODO(open-question #6): final numbers come from playtests.
 *
 * `tyreWear`: Fresh, smooth street asphalt laid for the race: tyres wear 0.7× as fast as on
 * the Proving Oval, so the longest race costs about 1.1% lap time to wear (W3).
 */
const built = buildTrackSpec(PORT_VELLAMY_SPEC);
export const PORT_VELLAMY = built.def;
/** Where things are on the track: each piece's start, end and apex, m along the lap. */
export const PORT_VELLAMY_LAYOUT = built.layout;
export const PORT_VELLAMY_DATA = built.data;
