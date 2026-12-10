/**
 * Cornering speed loss (prompt 12, targets C1–C5): how much speed a car flat out on a lane
 * loses through a turn to cornering drag, and how much a sawing driver or a keyboard tap
 * costs. A test tool (not exported from src/index.ts), pure and deterministic.
 */
import { stepCar } from "../car/physics.js";
import { createCarState } from "../car/state.js";
import type { CarInput, CarParams } from "../car/types.js";
import { abs, clamp, max, min } from "../math/index.js";
import { STEPS_PER_SECOND } from "../sim/timestep.js";
import { curvatureAt, projectToTrack, startLineCrossing } from "../track/track.js";
import type { Track } from "../track/types.js";
import { driverInput, type Lane, laneLateral, laneSetup } from "./driver.js";

/**
 * C2: flat out at top speed through a turn of the Proving Oval or Brinecliff, the stock car
 * drops by this share of top speed at the apex, at least and at most. B1 and O3 (restated in
 * prompt 12) allow a car holding its lane to lose up to `C2_MAX_LOSS` through the turn.
 */
export const C2_MIN_LOSS = 0.03;
export const C2_MAX_LOSS = 0.08;

export interface CornerLoss {
  /** Highest speed on the lap (where the straight has given back the speed), m/s. */
  readonly entrySpeed: number;
  /** Lowest speed in the turns (at or after the apex), m/s. */
  readonly apexSpeed: number;
  /** (top speed − apex speed) / top speed. */
  readonly lossShare: number;
  /** Mean flying-lap time, s (undefined if the laps did not finish). */
  readonly lapTime: number | undefined;
  readonly wallSteps: number;
  /** Furthest outside the lane, m. */
  readonly maxWide: number;
}

/** A change to the test driver's input (e.g. sawing), given the step and track distance. */
export type InputModifier = (input: CarInput, step: number, s: number) => CarInput;

/** Sawing at the wheel in the turns: ± `amount` of lock, swapped every `period` steps. */
export function sawing(track: Track, amount = 0.3, period = 24): InputModifier {
  return (input, step, s) =>
    curvatureAt(track, s) !== 0
      ? {
          ...input,
          steer: clamp(input.steer + (step % period < period / 2 ? amount : -amount), -1, 1),
        }
      : input;
}

/**
 * Flat out on `lane` from top speed: one warm-up lap from the start line at top speed,
 * then `laps` flying laps measured.
 */
export function cornerLoss(
  track: Track,
  params: CarParams,
  lane: Lane,
  modify: InputModifier = (input) => input,
  laps = 1,
): CornerLoss {
  const lateral = laneLateral(track, lane);
  const setup = laneSetup(lane, { kind: "flat" }, track);
  let state = { ...createCarState(track, 0, lateral), speed: params.topSpeed };
  let prevS = 0;
  let crossings = 0;
  let start = 0;
  let entrySpeed = 0;
  let apexSpeed = Number.POSITIVE_INFINITY;
  let wallSteps = 0;
  let maxWide = 0;
  for (let step = 1; step < 300 * STEPS_PER_SECOND; step++) {
    const input = modify(driverInput(state, track, setup, params), step, prevS);
    state = stepCar(state, input, params, track);
    const p = projectToTrack(track, state.x, state.y);
    if (startLineCrossing(track, prevS, p.s) === 1) {
      crossings++;
      if (crossings === 1) start = step;
      if (crossings === laps + 1) {
        return {
          entrySpeed,
          apexSpeed,
          lossShare: (params.topSpeed - apexSpeed) / params.topSpeed,
          lapTime: (step - start) / STEPS_PER_SECOND / laps,
          wallSteps,
          maxWide,
        };
      }
    }
    prevS = p.s;
    if (crossings >= 1) {
      entrySpeed = max(entrySpeed, state.speed);
      if (curvatureAt(track, p.s) !== 0) apexSpeed = min(apexSpeed, state.speed);
      if (state.wallContact) wallSteps++;
      maxWide = max(maxWide, p.lateral - lateral);
    }
  }
  return {
    entrySpeed,
    apexSpeed,
    lossShare: (params.topSpeed - apexSpeed) / params.topSpeed,
    lapTime: undefined,
    wallSteps,
    maxWide,
  };
}

/**
 * Speed lost to a steering input on the back straight at top speed (C1): the car's speed
 * `settle` seconds after the input starts, against the same car driven straight. `input(t)`
 * gives the steering at time t (s).
 */
export function straightInputCost(
  track: Track,
  params: CarParams,
  s: number,
  steer: (t: number) => number,
  settle = 1,
): number {
  let a = { ...createCarState(track, s, 0), speed: params.topSpeed };
  let b = a;
  const steps = settle * STEPS_PER_SECOND;
  for (let i = 0; i < steps; i++) {
    const t = i / STEPS_PER_SECOND;
    a = stepCar(a, { steer: steer(t), throttle: 1, brake: 0 }, params, track);
    b = stepCar(b, { steer: 0, throttle: 1, brake: 0 }, params, track);
  }
  return abs(b.speed) - abs(a.speed);
}
