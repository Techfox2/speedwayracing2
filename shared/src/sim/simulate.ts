import { stepCar } from "../car/physics.js";
import type { CarInput, CarParams, CarState } from "../car/types.js";
import type { Track } from "../track/types.js";

/**
 * Runs one physics step per input and returns every state, starting with `initial`
 * (so the result has `inputs.length + 1` entries). Used for replays and tests; the server
 * will use the same function to re-run races.
 */
export function simulate(
  initial: CarState,
  inputs: readonly CarInput[],
  params: CarParams,
  track: Track,
): CarState[] {
  const states: CarState[] = [initial];
  let state = initial;
  for (const input of inputs) {
    state = stepCar(state, input, params, track);
    states.push(state);
  }
  return states;
}
