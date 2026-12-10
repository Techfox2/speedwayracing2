import type { CarInput } from "@game/shared";

/** Which digital controls are held. */
export interface DigitalControls {
  readonly left: boolean;
  readonly right: boolean;
  readonly throttle: boolean;
  readonly brake: boolean;
}

/**
 * Keyboard (and D-pad) steering since prompt 13: **snap steering**. A held steering key sets
 * the steering to `snapAngle` of full lock in the very step it is pressed, and letting go
 * returns it to straight in the very step it is released: no ramp either way, so holding a
 * key longer never steers harder. The player sets how much the car turns by how often and
 * how long they tap (targets K1–K4, docs/game-design/cars.md). Both keys held: straight.
 *
 * How far full lock turns the car at each speed is the shared physics' `fullLockYawRate`
 * (the same for every device and the AI), so the same key turns the car less at top speed
 * than at low speed. The two-axle tyre model takes a moment to build the turn up after a
 * snap; nothing here smooths it on top.
 */
export interface KeyboardSteering {
  /** Steering a held key gives, as a share of full lock (0..1]. */
  readonly snapAngle: number;
}

/**
 * Full lock, checked by client/src/input/handling-tap.test.ts (K1–K3) and spin-catch.test.ts
 * (K4: S4, S7). Dustvale Bowl's turns are taken close to the speed where full lock just holds
 * the line (`steeringLimitSpeed`): at 0.95 the K2 tap driver already runs wide there, and at
 * 0.8 it cannot hold the Proving Oval's inside lane at top speed. At racing speed full lock
 * asks for 1.15–1.4× what the line needs on the Proving Oval, Brinecliff and Dustvale (2.3–2.5×
 * on Larkmoor), so a held key tightens the line and tapping holds it (K2); a 0.1 s tap at top
 * speed moves the car about 0.8 m sideways by the time it stops turning (K3).
 * TODO(open-question #34): the car keeps the heading a tap gives it (3.4° for a 0.1 s tap at
 * top speed) until the player taps back.
 */
export const KEYBOARD_STEERING: KeyboardSteering = {
  snapAngle: 1,
};

/**
 * Turns held keys into a CarInput for the next physics step: the steering is the snap angle
 * towards the held key, or straight. Pure; it keeps no state between steps.
 */
export function digitalToCarInput(
  controls: DigitalControls,
  steering: KeyboardSteering = KEYBOARD_STEERING,
): CarInput {
  const direction = (controls.right ? 1 : 0) - (controls.left ? 1 : 0);
  return {
    steer: direction * steering.snapAngle,
    throttle: controls.throttle ? 1 : 0,
    brake: controls.brake ? 1 : 0,
  };
}
