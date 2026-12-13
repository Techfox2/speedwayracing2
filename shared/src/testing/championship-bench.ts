/**
 * Championship bench (prompt 16 part C, targets CH2 and CH4): races a round of a season with
 * the bench driver (the test driver that races like a good player, ./ai-bench.ts) in the
 * player's car, and whole seasons. Not part of the public API of @game/shared.
 */
import {
  isSeasonOver,
  type RoundSetup,
  recordRound,
  resolveRound,
  roundSetup,
  type Season,
  slotResults,
} from "../championship/season.js";
import { carParamsFor, playerSlot } from "../race/config.js";
import {
  createRace,
  type RaceResult,
  type RaceState,
  raceResults,
  stepRace,
} from "../race/race.js";
import { hashCarStates } from "../sim/hash.js";
import { STEPS_PER_SECOND } from "../sim/timestep.js";
import { benchDriverFor, benchTrafficInput } from "./ai-bench.js";

/** Safety limit on a round's length, s. */
const MAX_ROUND_SECONDS = 1800;

export interface RoundRun {
  readonly setup: RoundSetup;
  readonly results: readonly RaceResult[];
  /** The season with this round recorded. */
  readonly season: Season;
  /** Hash of every car at the end (CH4). */
  readonly hash: string;
  /** The race reached its end (every car took the flag or retired). */
  readonly complete: boolean;
}

/** Races the season's next round, the bench driver in the player's car. */
export function raceRound(season: Season): RoundRun {
  const setup = roundSetup(season);
  const { track, params } = resolveRound(setup);
  // SRL GT (prompt 17): the player's own make.
  const own = carParamsFor(setup.config, playerSlot(setup.config), params);
  const bench = benchDriverFor(track, own);
  let race: RaceState = createRace(setup.config, track);
  while (race.phase !== "finished" && race.step < MAX_ROUND_SECONDS * STEPS_PER_SECOND) {
    const current = race;
    const human = race.cars.flatMap((c, i) =>
      c.driver.kind === "human" ? [benchTrafficInput(current, i, track, bench, own)] : [],
    );
    race = stepRace(race, human, track, params);
  }
  const results = raceResults(race, track);
  return {
    setup,
    results,
    season: recordRound(season, setup, slotResults(results)),
    hash: hashCarStates(race.cars.map((c) => c.car)),
    complete: race.phase === "finished",
  };
}

/** Races every remaining round of a season. */
export function raceSeason(season: Season): RoundRun[] {
  const runs: RoundRun[] = [];
  let current = season;
  while (!isSeasonOver(current)) {
    const run = raceRound(current);
    runs.push(run);
    current = run.season;
  }
  return runs;
}
