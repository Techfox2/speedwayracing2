import {
  type CarInput,
  type CarParams,
  type CarState,
  carWrongWay,
  countdownValue,
  createRace,
  currentLapSeconds,
  type RaceCar,
  type RaceConfig,
  type RaceResult,
  type RaceState,
  raceResults,
  STEPS_PER_SECOND,
  stepRace,
  type Track,
} from "@game/shared";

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
}

/**
 * The player's race: wraps the shared race state (all rules live in @game/shared) and
 * keeps the previous car state for render interpolation. One car for now.
 */
export class RaceSession {
  race: RaceState;
  prev: CarState;
  current: CarState;

  constructor(
    readonly config: RaceConfig,
    readonly track: Track,
    readonly params: CarParams,
  ) {
    this.race = createRace(config, track);
    this.current = this.player.car;
    this.prev = this.current;
  }

  get player(): RaceCar {
    const car = this.race.cars[0];
    if (car === undefined) throw new Error("race has no cars");
    return car;
  }

  step(input: CarInput): void {
    this.prev = this.current;
    this.race = stepRace(this.race, [input], this.track, this.params);
    this.current = this.player.car;
  }

  /** Seconds since the player finished, or undefined while still racing. */
  get secondsSinceFinish(): number | undefined {
    const { finishStep } = this.player;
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
    };
  }

  result(): RaceResult {
    const result = raceResults(this.race, this.track).find((r) => r.carId === this.player.id);
    if (result === undefined) throw new Error("no result for the player");
    return result;
  }
}
