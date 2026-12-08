import type { CarInput } from "../car/types.js";
import { type RaceConfig, resolveRaceConfig } from "./config.js";
import { createRace, type RaceState, stepRace } from "./race.js";

/**
 * Runs a whole race from its config and per-step inputs (`inputs[step][car]`) and returns
 * the final state. Stops early once every car has finished. Deterministic: the server
 * will re-run submitted races with this to check results.
 */
export function simulateRace(
  config: RaceConfig,
  inputs: readonly (readonly CarInput[])[],
  carCount = 1,
): RaceState {
  const { track, params } = resolveRaceConfig(config);
  let race = createRace(config, track, carCount);
  for (const stepInputs of inputs) {
    if (race.phase === "finished") break;
    race = stepRace(race, stepInputs, track, params);
  }
  return race;
}
