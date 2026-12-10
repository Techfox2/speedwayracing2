// Frozen copy of the hand-written Proving Oval of prompts 02-13, kept only so tests can
// check that its spec (../specs/proving-oval.ts) builds the same data. Do not use in game code.
import { degToRad, PI } from "../../math/index.js";
import type { TrackData, TrackDef } from "../types.js";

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
/**
 * How far a spiral pushes the arc away from the straight's line (the "shift" of a
 * transition curve, series to the second term; well under a millimetre off here). Used
 * only to centre the oval on the origin.
 */
const SPIRAL_SHIFT =
  SPIRAL_LENGTH ** 2 / (24 * TURN_RADIUS) - SPIRAL_LENGTH ** 4 / (2688 * TURN_RADIUS ** 3);
const TRACK_WIDTH = 18;
const TURN_BANKING_DEG = 18;
const STRAIGHT_BANKING_DEG = 4;
/**
 * Banking blend where a straight meets an arc directly, m. Unused here: every turn has
 * spirals, which carry the banking change themselves.
 */
const BANKING_TRANSITION = 0;
/** Paved apron inside the racing surface, m (its curved shape is in track.ts). */
const APRON_WIDTH = 4;
const WALL_HEIGHT = 1.2;

const straight = (length: number) =>
  ({ kind: "straight", length, banking: degToRad(STRAIGHT_BANKING_DEG) }) as const;
const spiral = { kind: "spiral", length: SPIRAL_LENGTH } as const;
const arc = {
  kind: "arc",
  radius: TURN_RADIUS,
  angle: ARC_ANGLE,
  banking: degToRad(TURN_BANKING_DEG),
} as const;

/** Whole turn: spiral in, arc, spiral out. */
const TURN_LENGTH = 2 * SPIRAL_LENGTH + ARC_ANGLE * TURN_RADIUS;
const HALF_STRAIGHT = STRAIGHT_LENGTH / 2;
/** Gate on the front straight this far before the line, so the last turn cannot be skipped. */
const FINAL_GATE_BEFORE_LINE = 100;

/**
 * Start/finish line plus four gates: turn 1 apex, middle of the back straight, turn 2
 * apex, and late on the front straight. Cutting across the infield misses at least one.
 */
const CHECKPOINTS = [
  0,
  HALF_STRAIGHT + TURN_LENGTH / 2,
  HALF_STRAIGHT + TURN_LENGTH + HALF_STRAIGHT,
  HALF_STRAIGHT + TURN_LENGTH + STRAIGHT_LENGTH + TURN_LENGTH / 2,
  2 * STRAIGHT_LENGTH + 2 * TURN_LENGTH - FINAL_GATE_BEFORE_LINE,
];

export const PROVING_OVAL: TrackDef = {
  id: "proving-oval",
  name: "Proving Oval",
  width: TRACK_WIDTH,
  start: { x: 0, y: -(TURN_RADIUS + SPIRAL_SHIFT), heading: 0 },
  bankingTransition: BANKING_TRANSITION,
  apronWidth: APRON_WIDTH,
  wallHeight: WALL_HEIGHT,
  segments: [
    straight(HALF_STRAIGHT),
    spiral,
    arc,
    spiral,
    straight(STRAIGHT_LENGTH),
    spiral,
    arc,
    spiral,
    straight(HALF_STRAIGHT),
  ],
  checkpoints: CHECKPOINTS,
  /** The reference surface: the other tracks' tyre wear factors are relative to it. */
  tyreWear: 1,
};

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
export const PROVING_OVAL_DATA: TrackData = {
  def: PROVING_OVAL,
  type: "practice-oval",
  series: "practice",
  // About 23 s a lap: 3 / 5 / 10 laps ≈ 1.2 / 1.9 / 3.9 minutes (prompt 02's choices).
  laps: { choices: [3, 5, 10], default: 3 },
  // SRL Open (prompt 10): about 1.5 / 3 / 5 minutes with the open-wheel car.
  openLaps: { choices: [4, 9, 15], default: 4 },
  venue: {
    environment: "parkland",
    scenery: { conifer: 5, broadleaf: 4, palm: 0, cactus: 0, rock: 0, bush: 3 },
    grandstands: { front: 11, turns: 9, back: 0, tall: false },
    sponsors: ["ZOOMBERRY", "MAPLEFLUX", "HALVIK", "KESTRAFIN", "TOVELLO", "COBALTINE"],
  },
};
