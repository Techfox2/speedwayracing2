import {
  type CarInput,
  type CarParams,
  type CarState,
  carWrongWay,
  countdownValue,
  createRace,
  currentLapSeconds,
  playerSlot,
  type RaceCar,
  type RaceConfig,
  type RaceResult,
  type RaceState,
  raceResults,
  STEPS_PER_SECOND,
  stepRace,
  TRACK_LIMIT_PENALTY_SECONDS,
  TRACK_LIMIT_WARNINGS_PER_PENALTY,
  type Track,
  type TyreWear,
  trackLimitPenaltySeconds,
} from "@game/shared";
import { formatLapTime, trackLimitMessage } from "../hud/format.js";

/** The track-limits banner stays on screen this long after a warning, s. */
export const TRACK_LIMIT_BANNER_SECONDS = 3;

import {
  type ClassificationRow,
  classification,
  type StandingRow,
  standings,
} from "./standings.js";

/** What the race HUD shows. Times in seconds; undefined = no time yet. */
export interface RaceHudData {
  readonly countdown: number;
  /** Lap being driven, 1..laps (stays at `laps` after the finish). */
  readonly lap: number;
  readonly laps: number;
  readonly currentLap: number;
  readonly lastLap: number | undefined;
  /** False if the last lap missed a checkpoint and did not count. */
  readonly lastLapValid: boolean;
  readonly bestLap: number | undefined;
  readonly wrongWay: boolean;
  readonly finished: boolean;
  /** Race position (1 = leading) and number of cars. */
  readonly position: number;
  readonly cars: number;
  /** How much the player is drafting a car ahead, 0..1. */
  readonly draft: number;
  /** Wear of each of the player's tyres, 0 (fresh) .. 1 (gone) (prompt 12). */
  readonly tyres: TyreWear;
  /** Wear at which the player's tyres reach their cliff (`CarParams.tyreWearCliff`). */
  readonly tyreCliff: number;
  /** The track-limits banner while it shows (road courses, prompt 14), else undefined. */
  readonly limitsMessage: string | undefined;
  /** Track-limit time penalty so far, s (0 = none). */
  readonly penaltySeconds: number;
}

/**
 * The player's race: wraps the shared race state (all rules, AI included, live in
 * @game/shared) and keeps the previous car states for render interpolation.
 */
export class RaceSession {
  race: RaceState;
  /** Every car's state before and after the last step (index = grid slot). */
  prevCars: readonly CarState[];
  cars: readonly CarState[];
  readonly playerIndex: number;

  constructor(
    readonly config: RaceConfig,
    readonly track: Track,
    readonly params: CarParams,
  ) {
    this.race = createRace(config, track);
    this.playerIndex = playerSlot(config);
    this.cars = this.race.cars.map((c) => c.car);
    this.prevCars = this.cars;
  }

  get player(): RaceCar {
    const car = this.race.cars[this.playerIndex];
    if (car === undefined) throw new Error("race has no player car");
    return car;
  }

  /** The player's car now and before the last step. */
  get current(): CarState {
    return this.player.car;
  }

  get prev(): CarState {
    return this.prevCars[this.playerIndex] ?? this.current;
  }

  step(input: CarInput): void {
    this.prevCars = this.cars;
    this.race = stepRace(this.race, [input], this.track, this.params);
    this.cars = this.race.cars.map((c) => c.car);
  }

  /** Seconds since the player finished, or undefined while still racing. */
  get secondsSinceFinish(): number | undefined {
    const { finishStep, dnf } = this.player;
    if (dnf) return 0;
    return finishStep === undefined ? undefined : (this.race.step - finishStep) / STEPS_PER_SECOND;
  }

  hud(): RaceHudData {
    const car = this.player;
    const laps = car.progress.laps;
    const last = laps[laps.length - 1];
    const result = this.result();
    return {
      countdown: countdownValue(this.race),
      lap: Math.min(car.progress.lapsCompleted + 1, this.config.laps),
      laps: this.config.laps,
      currentLap: currentLapSeconds(this.race, car),
      lastLap: last === undefined ? undefined : last.steps / STEPS_PER_SECOND,
      lastLapValid: last?.valid ?? true,
      bestLap: result.bestLapSeconds,
      wrongWay: carWrongWay(car),
      finished: car.finished,
      position: result.position,
      cars: this.race.cars.length,
      draft: car.draft,
      tyres: car.car.tyreWear,
      tyreCliff: this.params.tyreWearCliff,
      limitsMessage:
        car.limits.lastWarningStep >= 0 &&
        this.race.step - car.limits.lastWarningStep < TRACK_LIMIT_BANNER_SECONDS * STEPS_PER_SECOND
          ? trackLimitMessage(
              car.limits.warnings,
              TRACK_LIMIT_WARNINGS_PER_PENALTY,
              TRACK_LIMIT_PENALTY_SECONDS,
            )
          : undefined,
      penaltySeconds: trackLimitPenaltySeconds(car.limits),
    };
  }

  standings(): StandingRow[] {
    return standings(this.race, this.track);
  }

  classification(): ClassificationRow[] {
    return classification(this.race, this.track, formatLapTime);
  }

  /** Raw results of every car, in race order. */
  allResults(): RaceResult[] {
    return raceResults(this.race, this.track);
  }

  result(): RaceResult {
    const result = raceResults(this.race, this.track).find((r) => r.carId === this.playerIndex);
    if (result === undefined) throw new Error("no result for the player");
    return result;
  }
}
