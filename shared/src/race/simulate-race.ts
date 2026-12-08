import type { CarInput } from "../car/types.js";
import { type RaceConfig, resolveRaceConfig } from "./config.js";
import { createRace, type DriverSpec, type RaceState, stepRace } from "./race.js";

/**
 * Runs a whole race from its config and the HUMAN inputs only (`inputs[step][k]` drives
 * the k-th human car); AI inputs are regenerated from the config's seed. Returns the final
 * state and stops early once every car has finished. Deterministic: the server will re-run
 * submitted races with this to check results.
 */
export function simulateRace(
  config: RaceConfig,
  inputs: readonly (readonly CarInput[])[],
  drivers?: readonly DriverSpec[],
): RaceState {
  const { track, params } = resolveRaceConfig(config);
  let race = createRace(config, track, drivers);
  for (const stepInputs of inputs) {
    if (race.phase === "finished") break;
    race = stepRace(race, stepInputs, track, params);
  }
  return race;
}
