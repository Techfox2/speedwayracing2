import type { CarInput } from "@game/shared";

/** Which digital controls are held. */
export interface DigitalControls {
  readonly left: boolean;
  readonly right: boolean;
  readonly throttle: boolean;
  readonly brake: boolean;
}

/**
 * Keyboard-only steering smoothing. Keys are all-or-nothing, so the steer value ramps
 * towards full lock instead of snapping, but quickly and at the same rate at every speed:
 * steering is direct (targets K1 and K4, docs/game-design/cars.md). How much the car can
 * turn at a given speed is limited in the shared physics instead (`fullLockYawRate`, the
 * same for every input device), so holding a key through a turn follows the corner (K2)
 * and a short tap at top speed is a small lane change, not a swerve (K3).
 */
export interface SteeringSmoothing {
  /** How fast steering moves towards full lock, per second (4 = full lock in 0.25 s). */
  readonly steerRate: number;
  /** How fast steering returns to centre when released or reversed, per second. */
  readonly returnRate: number;
}

/**
 * Tuned with client/src/input/handling-tap.test.ts (K1–K4): full lock in 0.25 s, and the
 * turn rate the proving oval's racing line needs (about 0.8 of full lock) in 0.2 s;
 * released, the steering is back at centre within 0.15 s. Since prompt 09 the same ramp also
 * catches slides (S4, S7 in client/src/input/spin-catch.test.ts).
 * TODO(open-question #46): a keyboard stability assist (yaw damping while sliding) is not built.
 */
export const KEYBOARD_STEERING: SteeringSmoothing = {
  steerRate: 4,
  returnRate: 7,
};

function approach(value: number, target: number, maxDelta: number): number {
  if (Math.abs(target - value) <= maxDelta) return target;
  return value + Math.sign(target - value) * maxDelta;
}

/**
 * Turns held keys into a CarInput. `previousSteer` is the steer value of the last step;
 * call once per physics step with the fixed step length so smoothing is frame-rate free.
 */
export function digitalToCarInput(
  controls: DigitalControls,
  previousSteer: number,
  dt: number,
  smoothing: SteeringSmoothing = KEYBOARD_STEERING,
): CarInput {
  const target = (controls.right ? 1 : 0) - (controls.left ? 1 : 0);
  const towardsCentre = target === 0 || Math.sign(target) !== Math.sign(previousSteer);
  const rate = towardsCentre && previousSteer !== 0 ? smoothing.returnRate : smoothing.steerRate;
  return {
    steer: approach(previousSteer, target, rate * dt),
    throttle: controls.throttle ? 1 : 0,
    brake: controls.brake ? 1 : 0,
  };
}
