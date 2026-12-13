/**
 * The pit bench (prompt 15, targets P2–P4): a lone test driver races a track with or without
 * pit stops, and the bench compares race times. Also the pit-stop driver the e2e autopilot
 * uses. Not part of the public API of @game/shared.
 */
import {
  pitApproachLateral,
  pitApproachSpeed,
  pitDriveInput,
  usesPitPlan,
} from "../ai/pit-driver.js";
import { lineOffsetAt } from "../ai/racing-line.js";
import { GT_CLASS_ID, type GtMakeId } from "../car/gt.js";
import type { CarInput, CarParams, PitService } from "../car/types.js";
import { carWearGrip } from "../car/tyres.js";
import { max, min, wrapPositive } from "../math/index.js";
import {
  CAR_CLASSES,
  DEFAULT_RACE_CONFIG,
  gtGridMakes,
  lapChoices,
  type RaceConfig,
  resolveRaceConfig,
  SOLO_RACE_CONFIG,
} from "../race/config.js";
import { createRace, type RaceState, raceResults, stepRace } from "../race/race.js";
import { hashCarStates } from "../sim/hash.js";
import { STEPS_PER_SECOND } from "../sim/timestep.js";
import { inPitLane, pitLayout } from "../track/pit.js";
import type { Track } from "../track/types.js";
import { benchDriverFor } from "./ai-bench.js";
import { type DriverSetup, driverInput } from "./driver.js";
import { isSpinning } from "./spin-bench.js";

/** The make the P5 bench's GT field is spread from (all four race). */
const DEFAULT_GT_MAKE: GtMakeId = "cft";

/** A driver heading for the pits moves over this far before the entry, m. */
export const PIT_DRIVER_APPROACH = 300;
/** It keeps this far inside the track edge on the way, m. */
const APPROACH_MARGIN = 2;

/**
 * The test driver's input for car `index` of `race`: its usual `setup` on the track; when
 * `wantStop`, over to the pit side before the entry and then the pit-lane plan
 * (../ai/pit-driver.ts) through the lane, choosing `service`.
 */
export function pitStopDriverInput(
  race: RaceState,
  index: number,
  track: Track,
  params: CarParams,
  setup: DriverSetup,
  wantStop: boolean,
  service: PitService = "four",
): CarInput {
  const rc = race.cars[index];
  if (!rc) throw new Error(`no car ${index}`);
  const layout = pitLayout(track);
  if (layout && usesPitPlan(track, rc.point, rc.pit.phase, wantStop)) {
    const views = race.cars.map((c) => ({ car: c.car, point: c.point, pitPhase: c.pit.phase }));
    return { ...pitDriveInput(track, params, index, views, rc.pit.phase), pitService: service };
  }
  if (layout && wantStop && !isSpinning(rc.car)) {
    const toEntry = wrapPositive(layout.def.entry - rc.point.s, track.length);
    const approach = PIT_DRIVER_APPROACH;
    if (toEntry < approach) {
      // Ease over during the first half of the approach, not in one step.
      const blend = (approach - toEntry) / (approach / 2);
      const lat =
        (pitApproachLateral(track, layout.def.entry, APPROACH_MARGIN) ?? 0) * min(1, blend);
      const lane: DriverSetup = setup.racingLine
        ? {
            ...setup,
            straightLateral: lat - lineOffsetAt(track, rc.point.s),
            turnLateral: lat - lineOffsetAt(track, rc.point.s),
          }
        : { ...setup, straightLateral: lat, turnLateral: lat };
      const input = driverInput(rc.car, track, lane, params);
      // Slow enough to make the entry (as the AI, ../ai/pit-driver.ts).
      const cap = pitApproachSpeed(track, rc.point.s, carWearGrip(params, rc.car.tyreWear));
      const over = rc.car.speed - cap;
      return over > 0
        ? {
            ...input,
            throttle: 0,
            brake: max(input.brake, min(1, over * 0.5)),
            pitService: service,
          }
        : { ...input, pitService: service };
    }
  }
  return { ...driverInput(rc.car, track, setup, params), pitService: service };
}

export interface PitRun {
  /** Race time, s (undefined if the car did not finish). */
  readonly seconds: number | undefined;
  readonly laps: readonly number[];
  readonly stops: number;
  /** Time from the pit entry to the pit exit on the lap with the stop, s (undefined: no stop). */
  readonly laneSeconds: number | undefined;
}

export interface PitRunSetup {
  readonly trackId: string;
  readonly carClass?: string;
  readonly laps: number;
  readonly tyreWear: number;
  /** Stop at the end of these laps (1-based: the pass through the lane at the end of lap k). */
  readonly stopLaps?: readonly number[];
  readonly service?: PitService;
}

/** One solo race with the test driver, stopping where told. */
export function pitRun(setup: PitRunSetup): PitRun {
  const config: RaceConfig = {
    ...SOLO_RACE_CONFIG,
    trackId: setup.trackId,
    carClass: setup.carClass ?? SOLO_RACE_CONFIG.carClass,
    tyreWear: setup.tyreWear,
    laps: setup.laps,
  };
  // The bench may race any number of laps, not only the track's menu choices.
  const { track, params } = resolveRaceConfig({
    ...config,
    laps: lapChoices(config.trackId, config.carClass)[0] ?? config.laps,
  });
  const bench = benchDriverFor(track, CAR_CLASSES[config.carClass] ?? params);
  let race = createRace(config, track, ["human"]);
  const stops = new Set(setup.stopLaps ?? []);
  let laneStart: number | undefined;
  let laneSeconds: number | undefined;
  const maxSteps = 1200 * STEPS_PER_SECOND;
  while (race.phase !== "finished" && race.step < maxSteps) {
    const car = race.cars[0];
    if (!car) break;
    const want = stops.has(car.progress.lapsCompleted + 1) && car.pit.stops < stops.size;
    const input = pitStopDriverInput(race, 0, track, params, bench, want, setup.service);
    const before = car.pit.phase;
    race = stepRace(race, [input], track, params);
    const after = race.cars[0]?.pit.phase;
    if (before === "out" && after !== "out") laneStart = race.step;
    if (
      before !== "out" &&
      after === "out" &&
      laneStart !== undefined &&
      laneSeconds === undefined
    ) {
      laneSeconds = (race.step - laneStart) / STEPS_PER_SECOND;
    }
  }
  const result = raceResults(race, track)[0];
  return {
    seconds: result?.totalSeconds,
    laps: result?.laps.map((l) => l.seconds) ?? [],
    stops: result?.pitStops ?? 0,
    laneSeconds,
  };
}

/**
 * What a stop costs on a track (P2): the race time with one stop at the end of lap 2 of a
 * 4-lap race minus the same race without, both without tyre wear (so only the lane and the
 * service count), for each service.
 */
export function pitStopCost(
  trackId: string,
  carClass: string,
  service: PitService,
): { readonly seconds: number; readonly laneSeconds: number | undefined } {
  const base = pitRun({ trackId, carClass, laps: 4, tyreWear: 0 });
  const stop = pitRun({ trackId, carClass, laps: 4, tyreWear: 0, stopLaps: [2], service });
  return {
    seconds: (stop.seconds ?? Number.NaN) - (base.seconds ?? Number.NaN),
    laneSeconds: stop.laneSeconds,
  };
}

export interface AiPitRace {
  readonly stops: readonly { readonly car: number; readonly lap: number }[];
  readonly pitContacts: number;
  readonly finished: number;
  readonly cars: number;
  readonly hash: string;
}

/**
 * A 12-car Medium AI race (P5), counting stops and contacts in the pit lane. SRL GT races
 * (prompt 17) spread the field across the four makes as a quick race does.
 */
export function aiPitRace(
  trackId: string,
  laps: number,
  tyreWear: number,
  seed = 1,
  carClass = "stock",
): AiPitRace {
  const base: RaceConfig = {
    ...DEFAULT_RACE_CONFIG,
    trackId,
    carClass,
    opponents: 11,
    aiDifficulty: "medium",
    seed,
    laps,
    tyreWear,
  };
  const config: RaceConfig =
    carClass === GT_CLASS_ID
      ? { ...base, makes: gtGridMakes(12, -1, DEFAULT_GT_MAKE, seed) }
      : base;
  const { track, params } = resolveRaceConfig(config);
  let race = createRace(
    config,
    track,
    Array.from({ length: 12 }, () => "medium" as const),
  );
  const stops: { car: number; lap: number }[] = [];
  let pitContacts = 0;
  while (race.phase !== "finished" && race.step < 1200 * STEPS_PER_SECOND) {
    const prev = race;
    race = stepRace(race, [], track, params);
    race.cars.forEach((c, i) => {
      const p = prev.cars[i];
      if (!p) return;
      if (c.contacts > p.contacts && inPitLane(track, c.point.s, c.point.lateral)) {
        pitContacts += c.contacts - p.contacts;
      }
      if (c.pit.phase === "service" && p.pit.phase !== "service") {
        stops.push({ car: i, lap: c.progress.lapsCompleted });
      }
    });
  }
  const results = raceResults(race, track);
  return {
    stops,
    pitContacts,
    finished: results.filter((r) => r.finished).length,
    cars: results.length,
    hash: hashCarStates(race.cars.map((c) => c.car)),
  };
}
