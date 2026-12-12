/**
 * Test-only keyboard drivers for the handling tests (K1–K4, S4, S7: handling-tap.test.ts,
 * spin-catch.test.ts). Never import this from game code. They press keys the way a player
 * does with snap steering (./steering.ts): the steering is either the snap angle or straight,
 * so they steer more or less by tapping longer or shorter at a steady rhythm.
 */
import {
  BRAKE_RAMP_TIME,
  BRAKE_RELEASE_TIME,
  type CarInput,
  type CarState,
  FIXED_DT,
} from "@game/shared";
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
 * Pedal keys for analogue pedals: the throttle key pulses so its average matches the
 * throttle. The brake pedal builds pressure over `BRAKE_RAMP_TIME` and lets off over
 * `BRAKE_RELEASE_TIME` (prompt 16), so a key pulsed at the brake's duty would brake far
 * less than asked: the brake key is pressed or let go each step, whichever keeps the car's
 * brake pressure (`pressure`, from the car's state) closest to the wanted brake on average.
 */
export function pedalKeys(): (
  pedals: { readonly throttle: number; readonly brake: number },
  pressure?: number,
) => {
  readonly throttle: boolean;
  readonly brake: boolean;
} {
  let throttleDebt = 0;
  let brakeDebt = 0;
  const rise = FIXED_DT / BRAKE_RAMP_TIME;
  const fall = FIXED_DT / BRAKE_RELEASE_TIME;
  return ({ throttle, brake }, pressure = 0) => {
    throttleDebt += throttle;
    const throttleKey = throttleDebt >= 0.5;
    if (throttleKey) throttleDebt -= 1;
    const pressed = Math.min(1, pressure + rise);
    const released = Math.max(0, pressure - fall);
    const brakeKey =
      brake > 0 && Math.abs(brakeDebt + brake - pressed) <= Math.abs(brakeDebt + brake - released);
    brakeDebt += brake - (brakeKey ? pressed : released);
    if (brake === 0) brakeDebt = Math.min(brakeDebt, 0);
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
    const keys: DigitalControls = { ...steer(input.steer), ...pedals(input, car.brake) };
    onKeys?.(keys);
    return digitalToCarInput(keys);
  };
}
