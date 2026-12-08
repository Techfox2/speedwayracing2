/**
 * Race flow (docs/game-design/game-modes.md). Pure and step-based like the physics: the
 * same config and inputs always give the same race, so a server can re-run it.
 *
 *   countdown (3, 2, 1; inputs ignored) → racing → finished (every car has finished)
 *
 * Each car also has its own `finished` flag: from then on it coasts to a stop.
 *
 * Time is counted in physics steps from the creation of the race; the race clock starts
 * at "go" (step COUNTDOWN_STEPS).
 */
import { stepCar } from "../car/physics.js";
import { createCarState } from "../car/state.js";
import { type CarInput, type CarParams, type CarState, NEUTRAL_INPUT } from "../car/types.js";
import { ceil, max } from "../math/index.js";
import { STEPS_PER_SECOND } from "../sim/timestep.js";
import { projectToTrack } from "../track/track.js";
import type { Track } from "../track/types.js";
import type { RaceConfig } from "./config.js";
import {
  createLapProgress,
  isWrongWay,
  type LapProgress,
  lapDistance,
  type TrackPoint,
  updateLapProgress,
} from "./laps.js";

export const COUNTDOWN_SECONDS = 3;
export const COUNTDOWN_STEPS = COUNTDOWN_SECONDS * STEPS_PER_SECOND;
/** The first grid slot is this far past the start/finish line, m (lap 1 starts at "go"). */
export const GRID_DISTANCE_AFTER_LINE = 3;
/** Distance between grid rows, m, and lateral offset of the two columns. */
export const GRID_ROW_SPACING = 10;
export const GRID_COLUMN_OFFSET = 3;
/** After finishing, a car coasts with this much brake until it is nearly stopped. */
const COOL_DOWN_BRAKE = 0.3;
const COOL_DOWN_STOP_SPEED = 1;

export type RacePhase = "countdown" | "racing" | "finished";

export interface RaceCar {
  readonly id: number;
  readonly car: CarState;
  readonly point: TrackPoint;
  readonly progress: LapProgress;
  readonly finished: boolean;
  /** Step at which the car completed its last lap. */
  readonly finishStep: number | undefined;
}

export interface RaceState {
  readonly config: RaceConfig;
  readonly phase: RacePhase;
  /** Physics steps since the race was created. */
  readonly step: number;
  readonly cars: readonly RaceCar[];
}

function trackPoint(track: Track, car: CarState): TrackPoint {
  const p = projectToTrack(track, car.x, car.y);
  return { s: p.s, lateral: p.lateral };
}

/** Grid slot `i` of several: rows of two behind the first slot. A lone car starts centred. */
function gridSlot(track: Track, i: number): CarState {
  const row = (i - (i % 2)) / 2;
  const s = GRID_DISTANCE_AFTER_LINE - row * GRID_ROW_SPACING;
  const lateral = i % 2 === 0 ? -GRID_COLUMN_OFFSET : GRID_COLUMN_OFFSET;
  return createCarState(track, s < 0 ? s + track.length : s, lateral);
}

export function createRace(config: RaceConfig, track: Track, carCount = 1): RaceState {
  const cars: RaceCar[] = [];
  for (let i = 0; i < carCount; i++) {
    const car =
      carCount === 1 ? createCarState(track, GRID_DISTANCE_AFTER_LINE) : gridSlot(track, i);
    cars.push({
      id: i,
      car,
      point: trackPoint(track, car),
      progress: createLapProgress(COUNTDOWN_STEPS),
      finished: false,
      finishStep: undefined,
    });
  }
  return { config, phase: "countdown", step: 0, cars };
}

function carInput(race: RaceState, car: RaceCar, input: CarInput | undefined): CarInput {
  if (race.phase === "countdown") return NEUTRAL_INPUT; // inputs are ignored until "go"
  const given = input ?? NEUTRAL_INPUT;
  if (!car.finished) return given;
  const rolling = car.car.speed > COOL_DOWN_STOP_SPEED;
  return { steer: given.steer, throttle: 0, brake: rolling ? COOL_DOWN_BRAKE : 0 };
}

/**
 * Advances the race by one physics step. `inputs[i]` drives car i (missing = no input).
 * Finished cars keep rolling (cool-down, see carInput), but their laps and times no longer
 * change, also after the whole race has finished.
 */
export function stepRace(
  race: RaceState,
  inputs: readonly CarInput[],
  track: Track,
  params: CarParams,
): RaceState {
  const step = race.step + 1;
  const racing = race.phase === "racing";
  const cars = race.cars.map((rc) => {
    const car = stepCar(rc.car, carInput(race, rc, inputs[rc.id]), params, track);
    const point = trackPoint(track, car);
    if (!racing) return { ...rc, car, point };
    if (rc.finished) return { ...rc, car, point };
    const progress = updateLapProgress(rc.progress, track, rc.point, point, step);
    const finished = progress.lapsCompleted >= race.config.laps;
    return { ...rc, car, point, progress, finished, finishStep: finished ? step : undefined };
  });
  let phase: RacePhase = race.phase;
  if (phase === "countdown" && step >= COUNTDOWN_STEPS) phase = "racing";
  else if (phase === "racing" && cars.every((c) => c.finished)) phase = "finished";
  return { config: race.config, phase, step, cars };
}

/** Number to show during the countdown (3, 2, 1), or 0 once the race has started. */
export function countdownValue(race: RaceState): number {
  return race.phase === "countdown" ? ceil((COUNTDOWN_STEPS - race.step) / STEPS_PER_SECOND) : 0;
}

/** Race clock in seconds: 0 during the countdown, time since "go" afterwards. */
export function raceSeconds(race: RaceState): number {
  return max(0, race.step - COUNTDOWN_STEPS) / STEPS_PER_SECOND;
}

/** Seconds into the car's current lap (0 during the countdown). */
export function currentLapSeconds(race: RaceState, car: RaceCar): number {
  if (race.phase === "countdown") return 0;
  const end = car.finishStep ?? race.step;
  return (end - car.progress.lapStartStep) / STEPS_PER_SECOND;
}

export function carWrongWay(car: RaceCar): boolean {
  return !car.finished && isWrongWay(car.progress);
}

// --- Positions and results -------------------------------------------------------------

export interface PositionEntry {
  /** Step the car finished at, or undefined if still racing. */
  readonly finishStep: number | undefined;
  readonly lapsCompleted: number;
  /** Distance into the current lap, m (see lapDistance). */
  readonly lapDistance: number;
}

/**
 * Race positions (1 = leading) for any number of cars: finished cars first, by finishing
 * time; then by laps completed; then by distance into the current lap. Ties keep the
 * order of the input.
 */
export function racePositions(entries: readonly PositionEntry[]): number[] {
  const order = entries.map((_, i) => i);
  order.sort((a, b) => {
    const ea = entries[a] as PositionEntry;
    const eb = entries[b] as PositionEntry;
    const fa = ea.finishStep;
    const fb = eb.finishStep;
    if (fa !== undefined && fb !== undefined && fa !== fb) return fa - fb;
    if (fa !== undefined && fb === undefined) return -1;
    if (fa === undefined && fb !== undefined) return 1;
    if (ea.lapsCompleted !== eb.lapsCompleted) return eb.lapsCompleted - ea.lapsCompleted;
    if (ea.lapDistance !== eb.lapDistance) return eb.lapDistance - ea.lapDistance;
    return a - b;
  });
  const positions = new Array<number>(entries.length);
  order.forEach((carIndex, rank) => {
    positions[carIndex] = rank + 1;
  });
  return positions;
}

export function positionEntries(race: RaceState, track: Track): PositionEntry[] {
  return race.cars.map((c) => ({
    finishStep: c.finishStep,
    lapsCompleted: c.progress.lapsCompleted,
    lapDistance: lapDistance(track, c.progress, c.point),
  }));
}

export interface LapResult {
  readonly seconds: number;
  readonly valid: boolean;
}

export interface RaceResult {
  readonly carId: number;
  readonly position: number;
  readonly finished: boolean;
  /** Time from "go" to the finish, s (undefined if the car has not finished). */
  readonly totalSeconds: number | undefined;
  /** Every lap attempt in order; invalid laps did not count towards the race distance. */
  readonly laps: readonly LapResult[];
  /** Fastest valid lap, s, and its index in `laps`. */
  readonly bestLapSeconds: number | undefined;
  readonly bestLapIndex: number | undefined;
}

/** Results for every car, ordered by position. */
export function raceResults(race: RaceState, track: Track): RaceResult[] {
  const positions = racePositions(positionEntries(race, track));
  const results = race.cars.map((c, i): RaceResult => {
    const laps = c.progress.laps.map((l) => ({
      seconds: l.steps / STEPS_PER_SECOND,
      valid: l.valid,
    }));
    let bestLapIndex: number | undefined;
    laps.forEach((lap, j) => {
      const best = bestLapIndex === undefined ? undefined : laps[bestLapIndex];
      if (lap.valid && (best === undefined || lap.seconds < best.seconds)) bestLapIndex = j;
    });
    return {
      carId: c.id,
      position: positions[i] ?? i + 1,
      finished: c.finished,
      totalSeconds:
        c.finishStep === undefined
          ? undefined
          : (c.finishStep - COUNTDOWN_STEPS) / STEPS_PER_SECOND,
      laps,
      bestLapSeconds: bestLapIndex === undefined ? undefined : laps[bestLapIndex]?.seconds,
      bestLapIndex,
    };
  });
  return results.sort((a, b) => a.position - b.position);
}
