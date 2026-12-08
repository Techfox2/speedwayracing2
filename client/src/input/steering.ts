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
 * towards full lock instead of snapping. The ramp is slower at speed, so a short tap at
 * racing speed is a lane change rather than a swerve (H3, docs/game-design/cars.md).
 * The speed-dependent turn rate that applies to every device lives in the shared physics
 * (`steeringFalloffSpeed`); this only shapes how a key press becomes a steer value.
 */
export interface SteeringSmoothing {
  /** How fast steering moves towards full lock when slow, per second (1 = full lock in 1 s). */
  readonly steerRate: number;
  /** The same rate at `highSpeed` and above. */
  readonly highSpeedSteerRate: number;
  /** Speed (m/s) from which `highSpeedSteerRate` applies; the rate blends linearly below. */
  readonly highSpeed: number;
  /** How fast steering returns to centre when released or reversed, per second. */
  readonly returnRate: number;
}

/**
 * Tuned with client/src/input/handling-tap.test.ts: at top speed a 0.5 s tap reaches half
 * lock and moves the stock car ≈ 4.2 m sideways (H3: 3–5 m). Holding a key for 1 s at
 * top speed reaches full lock, enough for the proving oval's turns.
 */
export const KEYBOARD_STEERING: SteeringSmoothing = {
  steerRate: 4,
  highSpeedSteerRate: 1,
  highSpeed: 70,
  returnRate: 7,
};

function approach(value: number, target: number, maxDelta: number): number {
  if (Math.abs(target - value) <= maxDelta) return target;
  return value + Math.sign(target - value) * maxDelta;
}

/** Steer-in rate for a car moving at `speed` (m/s, either direction). */
export function keyboardSteerRate(speed: number, smoothing: SteeringSmoothing): number {
  const t = Math.min(1, Math.abs(speed) / smoothing.highSpeed);
  return smoothing.steerRate + (smoothing.highSpeedSteerRate - smoothing.steerRate) * t;
}

/**
 * Turns held keys into a CarInput. `previousSteer` is the steer value of the last step and
 * `speed` the car's current speed; call once per physics step with the fixed step length
 * so smoothing is frame-rate free.
 */
export function digitalToCarInput(
  controls: DigitalControls,
  previousSteer: number,
  dt: number,
  speed: number,
  smoothing: SteeringSmoothing = KEYBOARD_STEERING,
): CarInput {
  const target = (controls.right ? 1 : 0) - (controls.left ? 1 : 0);
  const towardsCentre = target === 0 || Math.sign(target) !== Math.sign(previousSteer);
  const rate =
    towardsCentre && previousSteer !== 0
      ? smoothing.returnRate
      : keyboardSteerRate(speed, smoothing);
  return {
    steer: approach(previousSteer, target, rate * dt),
    throttle: controls.throttle ? 1 : 0,
    brake: controls.brake ? 1 : 0,
  };
}
