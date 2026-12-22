import {
  type CarInput,
  type CarParams,
  type CarState,
  carParamsFor,
  carWrongWay,
  countdownValue,
  createRace,
  createRecorder,
  currentLapSeconds,
  EMPTY_TALLY,
  limiterActive,
  PIT_SERVICE_SECONDS,
  type PitPhase,
  type PitService,
  pitLayout,
  pitU,
  playerSlot,
  type RaceCar,
  type RaceConfig,
  type RaceResult,
  type RaceState,
  type RaceTally,
  raceResults,
  recordStep as recordTimeTrialStep,
  retireCar,
  rightSideServiceAllowed,
  STEPS_PER_SECOND,
  serviceSecondsLeft,
  stepRace,
  type TimeTrialKey,
  type TimeTrialLap,
  type TimeTrialRecorder,
  TRACK_LIMIT_PENALTY_SECONDS,
  TRACK_LIMIT_WARNINGS_PER_PENALTY,
  type Track,
  type TyreWear,
  timeTrialInput,
  trackLimitPenaltySeconds,
  updateRaceTally,
} from "@game/shared";
import { formatLapTime, trackLimitMessage } from "../hud/format.js";

/** The track-limits banner stays on screen this long after a warning, s. */
export const TRACK_LIMIT_BANNER_SECONDS = 3;
/**
 * The "box this lap?" hint (prompt 15) shows within this distance before the pit entry, m,
 * when the player's most worn tyre is within `BOX_HINT_WEAR_MARGIN` of its cliff (or past
 * it) and there are at least `BOX_HINT_MIN_LAPS_LEFT` laps to go after a stop.
 */
export const BOX_HINT_DISTANCE = 600;
export const BOX_HINT_WEAR_MARGIN = 0.08;
export const BOX_HINT_MIN_LAPS_LEFT = 2;

/** What the HUD shows about the pit lane and stops (prompt 15). */
export interface PitHudData {
  /** The track has a pit lane. */
  readonly available: boolean;
  readonly phase: PitPhase;
  /** The speed limiter holds the car. */
  readonly limiter: boolean;
  /** The service the player will get (or is getting). */
  readonly service: PitService;
  /** The right-side-only service is offered here (ovals). */
  readonly rightAllowed: boolean;
  /** Seconds left of the service under way (0 when none) and its full length. */
  readonly serviceLeft: number;
  readonly serviceTotal: number;
  readonly stops: number;
  /** Show the gentle "box this lap?" hint. */
  readonly boxHint: boolean;
}

import {
  type CarNames,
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
  /** The player's best lap is the best of the race so far (prompt 22). */
  readonly holdsFastestLap: boolean;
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
  readonly pit: PitHudData;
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
  /** The pit service the player has chosen (four tyres unless switched, ovals only). */
  pitService: PitService = "four";
  /** The player's overtakes, laps led and distance so far (prompt 21, for XP and stats). */
  tally: RaceTally = EMPTY_TALLY;
  /** The race's XP has been given (once per race). */
  awarded = false;
  /**
   * Time trial (prompt 21 part D): the recorder of the lap being driven, the car on each step
   * of it (the ghost, if it becomes the best), and the laps completed and not yet taken.
   */
  private recorder: TimeTrialRecorder | undefined;
  private lapCars: CarState[] = [];
  private readonly completedLaps: { lap: TimeTrialLap; cars: readonly CarState[] }[] = [];
  /** Every time-trial lap so far, with the time trial's own validity (track limits too). */
  readonly timeTrialLaps: TimeTrialLap[] = [];

  constructor(
    readonly config: RaceConfig,
    readonly track: Track,
    readonly params: CarParams,
    /** Championship drivers by grid slot (prompt 16); none in a quick race. */
    readonly names?: CarNames,
    /** A time trial (part D): which one (the race is the player alone). */
    readonly timeTrial?: TimeTrialKey,
  ) {
    this.race = createRace(config, track);
    if (timeTrial) this.recorder = createRecorder(timeTrial);
    this.playerIndex = playerSlot(config);
    this.cars = this.race.cars.map((c) => c.car);
    this.prevCars = this.cars;
  }

  /** The player's car's parameters: its make's in SRL GT (prompt 17), else the class's. */
  get playerParams(): CarParams {
    return carParamsFor(this.config, this.playerIndex, this.params);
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

  /** Switches the pit service between four tyres and right side only (where offered). */
  togglePitService(): void {
    if (!rightSideServiceAllowed(this.track)) return;
    this.pitService = this.pitService === "four" ? "right" : "four";
  }

  /**
   * Retire the player from the race (prompt 18 part C, #61): classified as not finished, the
   * car parked in its pit box (shared `retireCar`). The other cars race on.
   */
  retire(): void {
    this.race = retireCar(this.race, this.track, this.playerIndex);
    this.cars = this.race.cars.map((c) => c.car);
    this.prevCars = this.cars;
  }

  step(input: CarInput): void {
    this.prevCars = this.cars;
    // A time trial drives with quantised inputs, so its ghost replays exactly (part D).
    const given = this.recorder
      ? timeTrialInput(input)
      : { ...input, pitService: input.pitService ?? this.pitService };
    const before = this.race;
    this.race = stepRace(this.race, [given], this.track, this.params);
    this.tally = updateRaceTally(this.tally, before, this.race, this.track, this.playerIndex);
    this.cars = this.race.cars.map((c) => c.car);
    if (this.recorder) this.recordTimeTrial(given, before);
  }

  private recordTimeTrial(given: CarInput, before: RaceState): void {
    if (!this.recorder) return;
    const wasRecording = this.recorder.lap !== undefined;
    const recorded = recordTimeTrialStep(this.recorder, given, before, this.race);
    this.recorder = recorded.recorder;
    const car = this.player.car;
    if (recorded.lap) {
      this.lapCars.push(car);
      this.completedLaps.push({ lap: recorded.lap, cars: this.lapCars });
      this.timeTrialLaps.push(recorded.lap);
      this.lapCars = [car];
    } else if (wasRecording) {
      this.lapCars.push(car);
    } else if (this.recorder.lap) {
      this.lapCars = [car];
    }
  }

  /** Time trial: the laps completed since the last call, with the car on each step. */
  takeTimeTrialLaps(): { lap: TimeTrialLap; cars: readonly CarState[] }[] {
    return this.completedLaps.splice(0);
  }

  /** Time trial: the race step at which the lap being driven started (undefined before go). */
  get timeTrialLapStart(): number | undefined {
    return this.recorder?.lap?.startStep;
  }

  /** Time trial: the splits of the lap being driven so far, steps from the line. */
  get timeTrialSplits(): readonly number[] {
    return this.recorder?.splits ?? [];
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
    const results = raceResults(this.race, this.track);
    const result = results.find((r) => r.carId === this.playerIndex) ?? this.result();
    const best = result.bestLapSeconds;
    return {
      countdown: countdownValue(this.race),
      lap: Math.min(car.progress.lapsCompleted + 1, this.config.laps),
      laps: this.config.laps,
      currentLap: currentLapSeconds(this.race, car),
      lastLap: last === undefined ? undefined : last.steps / STEPS_PER_SECOND,
      lastLapValid: last?.valid ?? true,
      bestLap: best,
      holdsFastestLap:
        best !== undefined && results.every((r) => (r.bestLapSeconds ?? best) >= best),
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
      pit: this.pitHud(),
    };
  }

  private pitHud(): PitHudData {
    const car = this.player;
    const layout = pitLayout(this.track);
    const rightAllowed = rightSideServiceAllowed(this.track);
    const service =
      car.pit.phase === "service" || car.pit.phase === "leaving"
        ? car.pit.service
        : rightAllowed
          ? this.pitService
          : "four";
    const wear = car.car.tyreWear;
    const worst = Math.max(wear.fl, wear.fr, wear.rl, wear.rr);
    const lapsLeft = this.config.laps - car.progress.lapsCompleted - 1;
    const toEntry =
      layout === undefined
        ? Number.POSITIVE_INFINITY
        : (((layout.def.entry - car.point.s) % this.track.length) + this.track.length) %
          this.track.length;
    const boxHint =
      layout !== undefined &&
      !car.finished &&
      car.pit.phase === "out" &&
      pitU(layout, this.track, car.point.s) === undefined &&
      toEntry < BOX_HINT_DISTANCE &&
      lapsLeft >= BOX_HINT_MIN_LAPS_LEFT &&
      worst >= this.params.tyreWearCliff - BOX_HINT_WEAR_MARGIN;
    // A retired car (prompt 18 part C) sits in its box for good: no service to count down.
    const retired = car.dnf;
    return {
      available: layout !== undefined,
      phase: retired ? "out" : car.pit.phase,
      limiter: !retired && limiterActive(this.track, car.pit, car.point),
      service,
      rightAllowed,
      serviceLeft: retired ? 0 : serviceSecondsLeft(car.pit, this.race.step),
      serviceTotal: PIT_SERVICE_SECONDS[service],
      stops: car.pit.stops,
      boxHint,
    };
  }

  standings(): StandingRow[] {
    return standings(this.race, this.track, this.names);
  }

  classification(): ClassificationRow[] {
    return classification(this.race, this.track, formatLapTime, this.names);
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
