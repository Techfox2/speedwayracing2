/**
 * Braking and steering scenarios for the prompt 16 driving targets D-A1–D-A8
 * (docs/game-design/cars.md). NOT part of the public API of @game/shared: like the test
 * driver it exists to measure the physics. Pure and deterministic.
 */
import { stepCar } from "../car/physics.js";
import { createCarState } from "../car/state.js";
import type { CarInput, CarParams, CarState } from "../car/types.js";
import { abs, length2d, max, min, sign, wrapAngle } from "../math/index.js";
import { STEPS_PER_SECOND } from "../sim/timestep.js";
import { PROVING_OVAL, PROVING_OVAL_LAYOUT } from "../track/proving-oval.js";
import { buildTrack } from "../track/track.js";
import { withoutPitLane } from "./no-pit.js";
import { slipAngle } from "./spin-bench.js";

export const proving = buildTrack(withoutPitLane(PROVING_OVAL));
/** The start of the Proving Oval's front straight (it is split in two at the line). */
const STRAIGHT = proving.length - PROVING_OVAL_LAYOUT.turn1Start;
export const FULL_BRAKE: CarInput = { steer: 0, throttle: 0, brake: 1 };

export const velocity = (car: CarState) => length2d(car.speed, car.lateralSpeed);

/** A car on the front straight at `speed`, pointing along it. */
export function onStraight(speed: number, params: CarParams, lateral = 0): CarState {
  const car = { ...createCarState(proving, STRAIGHT, lateral), speed };
  // One step to settle the derived fields (velocity, surface) at that speed.
  return stepCar(car, { steer: 0, throttle: 1, brake: 0 }, params, proving);
}

/** Runs `input` until the car stops or `seconds` pass; the distance and the states. */
export function brakeRun(
  start: CarState,
  params: CarParams,
  seconds: number,
  input: (t: number) => CarInput = () => FULL_BRAKE,
): { distance: number; states: CarState[] } {
  let car = start;
  let distance = 0;
  const states: CarState[] = [];
  for (let i = 0; i < seconds * STEPS_PER_SECOND; i++) {
    car = stepCar(car, input(i / STEPS_PER_SECOND), params, proving);
    distance += velocity(car) / STEPS_PER_SECOND;
    states.push(car);
    if (velocity(car) < 0.01) break;
  }
  return { distance, states };
}

/** Distance (m) braking flat out on the straight from `from` to `to` m/s. */
export function brakingDistance(params: CarParams, from: number, to = 0): number {
  let car = onStraight(from, params);
  let distance = 0;
  for (let i = 0; i < 20 * STEPS_PER_SECOND && velocity(car) > max(to, 0.01); i++) {
    car = stepCar(car, FULL_BRAKE, params, proving);
    distance += velocity(car) / STEPS_PER_SECOND;
  }
  return distance;
}

/** The throttle that holds `speed` on the flat (drag and engine braking balanced). */
export function holdingThrottle(params: CarParams, speed: number): number {
  const v = max(0, speed);
  const drag = params.rollingResistance + params.dragCoefficient * v * v;
  const engine = params.engineBraking * min(1, v / params.topSpeed);
  return min(1, (drag + engine) / (engine + params.acceleration));
}

/** D-A7: how long after a release the car must have stopped turning, s. */
export const SETTLE_WINDOW = 0.3;

/**
 * Holding `steer` for `hold` s at `speed` on the straight, then letting go: the peak yaw rate,
 * the heading it turned the car by (what sets the sideways move), the largest yaw rate the
 * other way (overshoot), how long after the release the yaw rate fell under 0.02 rad/s, and
 * the widest slip, all within `SETTLE_WINDOW` of the release.
 */
export function steerResponse(params: CarParams, speed: number, steer: number, hold: number) {
  let car = onStraight(speed, params);
  let peakYaw = 0;
  let overshoot = 0;
  let settled = Number.POSITIVE_INFINITY;
  let worstSlip = 0;
  let turned = 0;
  const heading = car.heading;
  for (let i = 0; i < 1.5 * STEPS_PER_SECOND; i++) {
    const t = i / STEPS_PER_SECOND;
    const throttle = holdingThrottle(params, car.speed);
    car = stepCar(car, { steer: t < hold ? steer : 0, throttle, brake: 0 }, params, proving);
    if (t >= hold + SETTLE_WINDOW) continue;
    turned = abs(wrapAngle(car.heading - heading));
    peakYaw = max(peakYaw, abs(car.yawRate));
    // Steering right (positive) turns the car clockwise (negative yaw).
    overshoot = max(overshoot, car.yawRate * sign(steer));
    worstSlip = max(worstSlip, abs(slipAngle(car)));
    if (t >= hold && settled === Number.POSITIVE_INFINITY && abs(car.yawRate) < 0.02) {
      settled = t - hold;
    }
  }
  return { peakYaw, overshoot, settled, worstSlip, turned, car };
}
