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
const BANKING_TRANSITION = 60;
const WALL_HEIGHT = 1.2;

const straight = (length: number) =>
  ({ kind: "straight", length, banking: degToRad(STRAIGHT_BANKING_DEG) }) as const;
const turn = {
  kind: "arc",
  radius: TURN_RADIUS,
  angle: PI,
  banking: degToRad(TURN_BANKING_DEG),
} as const;

export const PROVING_OVAL: TrackDef = {
  id: "proving-oval",
  name: "Proving Oval",
  width: TRACK_WIDTH,
  start: { x: 0, y: -TURN_RADIUS, heading: 0 },
  bankingTransition: BANKING_TRANSITION,
  wallHeight: WALL_HEIGHT,
  segments: [
    straight(STRAIGHT_LENGTH / 2),
    turn,
    straight(STRAIGHT_LENGTH),
    turn,
    straight(STRAIGHT_LENGTH / 2),
  ],
};
