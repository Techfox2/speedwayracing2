import type { CarInput } from "@game/shared";

/** Which digital controls are held. */
export interface DigitalControls {
  readonly left: boolean;
  readonly right: boolean;
  readonly throttle: boolean;
  readonly brake: boolean;
}

export interface SteeringSmoothing {
  /** How fast steering moves towards full lock, per second (1 = full lock in 1 s). */
  readonly steerRate: number;
  /** How fast steering returns to centre when released or reversed, per second. */
  readonly returnRate: number;
}

/** Digital keys snap steering to full lock; smoothing makes it ramp instead. */
export const KEYBOARD_STEERING: SteeringSmoothing = { steerRate: 4, returnRate: 7 };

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
