import {
  type CarInput,
  type CarParams,
  type CarState,
  createCarState,
  projectToTrack,
  STEPS_PER_SECOND,
  STOCK_CAR,
  startLineCrossing,
  stepCar,
  type Track,
} from "@game/shared";

/** The car starts this far behind the start/finish line, in metres. */
export const SPAWN_DISTANCE_BEFORE_LINE = 40;

/**
 * One car driving on one track: holds the last two physics states (for interpolation)
 * and a debug lap timer counted in physics steps, so it does not depend on frame rate.
 * Laps, positions and validation come in a later prompt.
 */
export class DrivingSession {
  prev: CarState;
  current: CarState;
  steps = 0;
  private trackDistance: number;
  private lapStartStep: number | undefined;
  private lastLapSteps: number | undefined;

  constructor(
    readonly track: Track,
    readonly params: CarParams = STOCK_CAR,
  ) {
    this.current = createCarState(track, track.length - SPAWN_DISTANCE_BEFORE_LINE);
    this.prev = this.current;
    this.trackDistance = projectToTrack(track, this.current.x, this.current.y).s;
  }

  step(input: CarInput): void {
    this.prev = this.current;
    this.current = stepCar(this.current, input, this.params, this.track);
    this.steps++;
    const s = projectToTrack(this.track, this.current.x, this.current.y).s;
    if (startLineCrossing(this.track, this.trackDistance, s) === 1) {
      if (this.lapStartStep !== undefined) this.lastLapSteps = this.steps - this.lapStartStep;
      this.lapStartStep = this.steps;
    }
    this.trackDistance = s;
  }

  /** Seconds since the car last crossed the start line, or undefined before the first crossing. */
  get currentLapSeconds(): number | undefined {
    return this.lapStartStep === undefined
      ? undefined
      : (this.steps - this.lapStartStep) / STEPS_PER_SECOND;
  }

  get lastLapSeconds(): number | undefined {
    return this.lastLapSteps === undefined ? undefined : this.lastLapSteps / STEPS_PER_SECOND;
  }
}
