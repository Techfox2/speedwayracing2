/**
 * Test-only keyboard drivers for the handling tests (K1–K4, S4, S7: handling-tap.test.ts,
 * spin-catch.test.ts). Never import this from game code. They press keys the way a player
 * does with snap steering (./steering.ts): the steering is either the snap angle or straight,
 * so they steer more or less by tapping longer or shorter at a steady rhythm.
 */
import type { CarInput, CarState } from "@game/shared";
import { type DigitalControls, digitalToCarInput, KEYBOARD_STEERING } from "./steering.js";

/**
 * The K2 tap rhythm, in physics steps: a new tap starts every 12 steps (0.2 s, five taps a
 * second, a brisk but human pace).
 */
export const TAP_PERIOD_STEPS = 12;
/** A faster rhythm for catching slides (S4): a tap every 6 steps (0.1 s). */
export const CATCH_TAP_PERIOD_STEPS = 6;

/** A driver: the car's state in, this step's input out. */
export type CarDriver = (car: CarState) => CarInput;

/** Which steering key is down this step. */
export interface SteeringKeys {
  readonly left: boolean;
  readonly right: boolean;
}

/**
 * Tapping at a steady rhythm: at the start of every `period` steps the player looks at how
 * much steering the moment asks for (`want`, a share of full lock, positive = right) and
 * presses that side's key for that share of the snap angle's worth of the period, rounded to
 * whole steps (`want` 0.5 with a snap angle of 1: down 6 steps, up 6), then lets go until the
 * next tap. No tap if the rounded press is 0 steps.
 */
export function rhythmTapper(
  period: number = TAP_PERIOD_STEPS,
  snapAngle: number = KEYBOARD_STEERING.snapAngle,
): (want: number) => SteeringKeys {
  let phase = 0;
  let pressSteps = 0;
  let direction = 0;
  return (want) => {
    if (phase === 0) {
      pressSteps = Math.round(Math.min(1, Math.abs(want) / snapAngle) * period);
      direction = Math.sign(want);
    }
    const down = phase < pressSteps;
    phase = (phase + 1) % period;
    return { left: down && direction < 0, right: down && direction > 0 };
  };
}

/**
 * Throttle and brake keys pulsed on and off (as a keyboard player feathers them) so that
 * they match analogue pedals on average.
 */
export function pedalKeys(): (pedals: { readonly throttle: number; readonly brake: number }) => {
  readonly throttle: boolean;
  readonly brake: boolean;
} {
  let throttleDebt = 0;
  let brakeDebt = 0;
  return ({ throttle, brake }) => {
    throttleDebt += throttle;
    brakeDebt += brake;
    const throttleKey = throttleDebt >= 0.5;
    const brakeKey = brakeDebt >= 0.5;
    if (throttleKey) throttleDebt -= 1;
    if (brakeKey) brakeDebt -= 1;
    return { throttle: throttleKey, brake: brakeKey };
  };
}

/**
 * A keyboard-only driver for a test driver's analogue input: the steering keys tap at
 * `period` towards the steering it wants, the pedal keys pulse to match its pedals, and
 * everything goes through the real key mapping (`digitalToCarInput`). `onKeys` sees the
 * keys of every step.
 */
export function keyboardOnly(
  want: CarDriver,
  period: number = TAP_PERIOD_STEPS,
  onKeys?: (keys: DigitalControls) => void,
): CarDriver {
  const steer = rhythmTapper(period);
  const pedals = pedalKeys();
  return (car) => {
    const input = want(car);
    const keys: DigitalControls = { ...steer(input.steer), ...pedals(input) };
    onKeys?.(keys);
    return digitalToCarInput(keys);
  };
}
