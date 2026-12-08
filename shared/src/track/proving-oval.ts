import { degToRad, PI } from "../math/index.js";
import type { TrackDef } from "./types.js";

// Placeholder oval for the M1 prototype. Original, fictional layout: two 400 m straights
// joined by two 180-degree banked turns of 150 m radius, run counter-clockwise.
// The front straight is split in two segments so the start/finish line sits at its middle.
const STRAIGHT_LENGTH = 400;
const TURN_RADIUS = 150;
const TRACK_WIDTH = 18;
const TURN_BANKING_DEG = 18;
const STRAIGHT_BANKING_DEG = 4;
/**
 * Banking transition length, m: about 1.7 s at racing speed, so the car is felt rolling up
 * onto the banking. Half of it lies on the straight, half in the turn.
 */
const BANKING_TRANSITION = 120;
/** Paved apron inside the racing surface, m (its curved shape is in track.ts). */
const APRON_WIDTH = 4;
const WALL_HEIGHT = 1.2;

const straight = (length: number) =>
  ({ kind: "straight", length, banking: degToRad(STRAIGHT_BANKING_DEG) }) as const;
const turn = {
  kind: "arc",
  radius: TURN_RADIUS,
  angle: PI,
  banking: degToRad(TURN_BANKING_DEG),
} as const;

const TURN_LENGTH = PI * TURN_RADIUS;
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
  start: { x: 0, y: -TURN_RADIUS, heading: 0 },
  bankingTransition: BANKING_TRANSITION,
  apronWidth: APRON_WIDTH,
  wallHeight: WALL_HEIGHT,
  segments: [
    straight(STRAIGHT_LENGTH / 2),
    turn,
    straight(STRAIGHT_LENGTH),
    turn,
    straight(STRAIGHT_LENGTH / 2),
  ],
  checkpoints: CHECKPOINTS,
};
