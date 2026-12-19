/**
 * From a finished race to its XP (prompt 21 part A): reads the race's results and the
 * player's tally and builds `raceXp`'s input and the stats summary. A server can call the
 * same functions on a race it re-ran from the submitted inputs.
 */
import type { SeriesId } from "../league.js";
import { min } from "../math/index.js";
import { COUNTDOWN_STEPS, type RaceState, raceResults } from "../race/race.js";
import { STEPS_PER_SECOND } from "../sim/timestep.js";
import type { Track } from "../track/types.js";
import type { RaceSummary } from "./profile.js";
import type { RaceTally } from "./race-tally.js";
import type { RaceXpInput } from "./xp.js";

export interface PlayerRace {
  readonly input: RaceXpInput;
  readonly summary: RaceSummary;
}

/** The XP input and the stats summary of the player in grid slot `slot`. */
export function playerRace(
  race: RaceState,
  track: Track,
  slot: number,
  tally: RaceTally,
  options: { readonly championshipRound?: boolean } = {},
): PlayerRace {
  const results = raceResults(race, track);
  const me = results.find((r) => r.carId === slot);
  const car = race.cars[slot];
  if (!me || !car) throw new Error(`no car in slot ${slot}`);
  let fastest: number | undefined;
  let fastestCar: number | undefined;
  for (const r of results) {
    if (r.bestLapSeconds === undefined) continue;
    // Equal laps go to the better-placed car (results are in race order).
    if (fastest === undefined || r.bestLapSeconds < fastest) {
      fastest = r.bestLapSeconds;
      fastestCar = r.carId;
    }
  }
  const seconds =
    car.finishStep !== undefined ? (car.finishStep - COUNTDOWN_STEPS) / STEPS_PER_SECOND : 0;
  const input: RaceXpInput = {
    difficulty: race.config.aiDifficulty,
    cars: race.cars.length,
    position: me.position,
    finished: me.finished,
    lapsCompleted: min(me.lapsCompleted, race.config.laps),
    raceLaps: race.config.laps,
    raceSeconds: seconds,
    contacts: car.contacts,
    trackLimitWarnings: me.trackLimitWarnings,
    overtakes: tally.overtakes,
    lapsLed: tally.lapsLed,
    fastestLap: race.cars.length > 1 && fastestCar === slot,
    ...(options.championshipRound ? { championshipRound: true } : {}),
  };
  const summary: RaceSummary = {
    series: race.config.carClass as SeriesId,
    position: me.position,
    finished: me.finished,
    lapsCompleted: me.lapsCompleted,
    distance: tally.distance,
    seconds,
  };
  return { input, summary };
}
