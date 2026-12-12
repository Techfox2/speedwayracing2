import { cos, sin } from "../math/index.js";
import { poseAt } from "../track/track.js";
import type { Track } from "../track/types.js";
import { type CarState, Surface, type WheelSlip } from "./types.js";
import { FRESH_TYRES } from "./tyres.js";

/** Wheels rolling with the ground (`CarState.wheelSlip`). */
export const ROLLING: WheelSlip = { front: 0, rear: 0 };

/** A stationary car on the track at distance `s`, offset `lateral` metres to the right. */
export function createCarState(track: Track, s: number, lateral = 0): CarState {
  const pose = poseAt(track, s);
  const { heading } = pose;
  // Right of travel direction: rotate the heading vector by -90 degrees.
  const rightX = sin(heading);
  const rightY = -cos(heading);
  return {
    x: pose.x + rightX * lateral,
    y: pose.y + rightY * lateral,
    heading,
    speed: 0,
    lateralSpeed: 0,
    vx: 0,
    vy: 0,
    yawRate: 0,
    surface: Surface.Track,
    wallContact: false,
    tyreWear: FRESH_TYRES,
    brake: 0,
    reverseHold: 0,
    wheelSlip: ROLLING,
  };
}
