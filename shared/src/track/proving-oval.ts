import { PI } from "../math/index.js";
import { buildTrackSpec } from "./builder.js";
import { PROVING_OVAL_SPEC } from "./specs/proving-oval.js";
import type { TrackData, TrackDef } from "./types.js";

// Placeholder oval for the M1 prototype. Original, fictional layout: two straights joined
// by two 180-degree banked turns, run counter-clockwise. Each turn eases in and out with a
// spiral (curvature rising linearly from 0 to the 150 m arc), so curvature and banking
// build up together. The turns' arcs keep their centres 400 m apart, so the lap length and
// the distances of the turn apexes are the same as before the spirals (prompt 06).
// The front straight is split in two segments so the start/finish line sits at its middle.
const TURN_RADIUS = 150;
/**
 * Length of each spiral, m: about 1.6 s at racing speed. The banking rolls from 4° to 18°
 * over the same 120 m as the eased transition it replaces (prompt 05), so the car is
 * still felt rolling up onto the banking, but now the curvature arrives with it.
 */
const SPIRAL_LENGTH = 120;
/** Distance between the two turns' arc centres along the straights, m. */
const CENTRE_DISTANCE = 400;
/** Straight part between two spirals, m. */
const STRAIGHT_LENGTH = CENTRE_DISTANCE - SPIRAL_LENGTH;
/** Each spiral turns by half its length over the radius, so the arc turns the rest. */
const ARC_ANGLE = PI - SPIRAL_LENGTH / TURN_RADIUS;
/** Whole turn: spiral in, arc, spiral out. */
const TURN_LENGTH = 2 * SPIRAL_LENGTH + ARC_ANGLE * TURN_RADIUS;
const HALF_STRAIGHT = STRAIGHT_LENGTH / 2;

/**
 * Built from its spec (./specs/proving-oval.ts, ADR 0011). The start sits below the origin by
 * the turn radius plus the spirals' shift (how far a spiral pushes the arc away from the
 * straight's line), so the oval is centred; the five gates are the line, both turn apexes,
 * the middle of the back straight and a gate 100 m before the line.
 */
const built = buildTrackSpec(PROVING_OVAL_SPEC);
export const PROVING_OVAL: TrackDef = built.def;

/** Where things are on the Proving Oval, m along the centreline (for tests and benches). */
export const PROVING_OVAL_LAYOUT = {
  turnRadius: TURN_RADIUS,
  spiralLength: SPIRAL_LENGTH,
  turnLength: TURN_LENGTH,
  /** Turn 1: spiral in starts, arc starts, apex, arc ends, spiral out ends. */
  turn1Start: HALF_STRAIGHT,
  turn1ArcStart: HALF_STRAIGHT + SPIRAL_LENGTH,
  turn1Apex: HALF_STRAIGHT + TURN_LENGTH / 2,
  turn1ArcEnd: HALF_STRAIGHT + TURN_LENGTH - SPIRAL_LENGTH,
  backStraightStart: HALF_STRAIGHT + TURN_LENGTH,
  backStraightEnd: HALF_STRAIGHT + TURN_LENGTH + STRAIGHT_LENGTH,
  turn2Apex: HALF_STRAIGHT + TURN_LENGTH + STRAIGHT_LENGTH + TURN_LENGTH / 2,
} as const;

/** The Proving Oval as a race venue: the practice track (not part of a series). */
// About 23 s a lap: 3 / 5 / 10 laps ≈ 1.2 / 1.9 / 3.9 minutes (prompt 02's choices); SRL Open
// (prompt 10): 4 / 9 / 15 laps ≈ 1.5 / 3 / 5 minutes with the open-wheel car.
export const PROVING_OVAL_DATA: TrackData = built.data;
