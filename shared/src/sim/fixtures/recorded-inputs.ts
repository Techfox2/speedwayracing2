import type { CarInput } from "../../car/types.js";
import { STEPS_PER_SECOND } from "../timestep.js";

/**
 * A recorded-style input sequence for golden-hash tests, stored as runs of
 * [seconds, steer, throttle, brake]. Hand-written, fixed data: it drives from the start
 * line through turn 1 (scraping the wall), down the back straight, brakes, reverses,
 * cuts across the infield grass and accelerates again. Do not edit it casually: the
 * golden hash in simulate.test.ts is computed from it.
 */
const RUNS: ReadonlyArray<readonly [number, number, number, number]> = [
  [6, 0, 1, 0], // launch down the front straight
  [8, -0.42, 1, 0], // turn 1, flat out (runs wide into the wall)
  [5, 0, 1, 0], // back straight
  [2, 0, 0, 1], // brake to a stop
  [1.5, 0, 0, 1], // reverse
  [1, 0, 0, 0], // stop
  [3, -1, 0.6, 0], // turn left onto the infield grass
  [3, 0, 1, 0], // across the infield
  [4, 0.5, 1, 0], // back towards the track
];

export const RECORDED_INPUTS: readonly CarInput[] = RUNS.flatMap(
  ([seconds, steer, throttle, brake]) =>
    Array.from({ length: seconds * STEPS_PER_SECOND }, () => ({ steer, throttle, brake })),
);
