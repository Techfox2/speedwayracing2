/**
 * Lap validation (docs/game-design/tracks.md, docs/technical/anti-cheat.md). Pure.
 *
 * A lap counts only if the car passes every checkpoint gate in order and then crosses the
 * start/finish line forwards. Gates only count when the car is on (or right beside) the
 * racing surface and moves a normal distance in one step, so a cut across the infield
 * passes none of them. Passing a gate out of order marks the lap as missed: crossing the
 * line then records an invalid lap that does not count towards the race distance.
 * Crossing the line with no progress since the last crossing (for example reversing over
 * it and driving back) does nothing at all.
 */
import { abs, clamp, max, wrapPositive } from "../math/index.js";
import { STEPS_PER_SECOND } from "../sim/timestep.js";
import { pitSection } from "../track/pit.js";
import { barrierAt, halfWidthAt } from "../track/road.js";
import type { Track } from "../track/types.js";

/** Gates reach this far beyond the edges of the racing surface, m. */
export const CHECKPOINT_GATE_MARGIN = 4;
/**
 * Larger jumps in track distance within one step are not driving (at 75 m/s a car moves
 * 1.25 m per step): they happen when the nearest centreline point flips across the
 * infield, and never count as crossings.
 */
export const MAX_STEP_DISTANCE = 20;
/** Moving backwards along the track faster than this (m/s)... */
export const WRONG_WAY_SPEED = 3;
/** ...for this many steps in a row shows the wrong-way warning. */
export const WRONG_WAY_STEPS = STEPS_PER_SECOND;

/** Where a car is relative to the track (from projectToTrack). */
export interface TrackPoint {
  readonly s: number;
  readonly lateral: number;
}

export interface LapRecord {
  /** Lap duration in physics steps. */
  readonly steps: number;
  /** False if a checkpoint was missed: the lap did not count. */
  readonly valid: boolean;
}

export interface LapProgress {
  /** Valid laps completed. */
  readonly lapsCompleted: number;
  /**
   * Index of the next checkpoint to pass. `track.checkpoints.length` means every gate has
   * been passed and the start/finish line is next.
   */
  readonly nextCheckpoint: number;
  /** A gate was passed out of order (one was skipped) in the current lap. */
  readonly missedCheckpoint: boolean;
  /** Step at which the current lap started. */
  readonly lapStartStep: number;
  /** Every lap attempt so far, valid or not, in order. */
  readonly laps: readonly LapRecord[];
  /** Consecutive steps spent moving the wrong way. */
  readonly wrongWaySteps: number;
}

export function createLapProgress(startStep: number): LapProgress {
  return {
    lapsCompleted: 0,
    nextCheckpoint: 1,
    missedCheckpoint: false,
    lapStartStep: startStep,
    laps: [],
    wrongWaySteps: 0,
  };
}

/** `value` wrapped into [-length/2, length/2). */
function wrapSigned(value: number, length: number): number {
  return wrapPositive(value + length / 2, length) - length / 2;
}

/** Signed distance travelled along the track between two points, or undefined for a jump. */
function stepDistance(track: Track, prev: TrackPoint, next: TrackPoint): number | undefined {
  const d = wrapSigned(next.s - prev.s, track.length);
  return abs(d) > MAX_STEP_DISTANCE ? undefined : d;
}

/**
 * 1 if the car crossed the gate at distance `gateS` forwards between the two points,
 * -1 if backwards, 0 if not (or not within the gate's width).
 */
export function gateCrossing(
  track: Track,
  prev: TrackPoint,
  next: TrackPoint,
  gateS: number,
): -1 | 0 | 1 {
  const d = stepDistance(track, prev, next);
  if (d === undefined) return 0;
  // A road course's gates reach across the run-off to the barriers (a car running wide
  // through the gravel still passes them).
  const road = track.def.road
    ? halfWidthAt(track, gateS) +
      max(barrierAt(track, gateS, "left"), barrierAt(track, gateS, "right")) +
      CHECKPOINT_GATE_MARGIN
    : track.halfWidth + CHECKPOINT_GATE_MARGIN;
  // A gate in the pit lane's stretch (the start/finish line, prompt 15) reaches across the
  // lane to the garage wall: a lap through the pit lane counts.
  const lane = track.def.pit !== undefined ? pitSection(track, gateS) : undefined;
  const reach = lane ? max(road, lane.laneOut + CHECKPOINT_GATE_MARGIN) : road;
  if (abs(prev.lateral) > reach || abs(next.lateral) > reach) return 0;
  const before = wrapSigned(prev.s - gateS, track.length);
  const after = before + d;
  if (before < 0 && after >= 0) return 1;
  if (before >= 0 && after < 0) return -1;
  return 0;
}

/** Advances lap progress by one physics step that ended at `step`. */
export function updateLapProgress(
  progress: LapProgress,
  track: Track,
  prev: TrackPoint,
  next: TrackPoint,
  step: number,
): LapProgress {
  const cps = track.checkpoints;
  let { nextCheckpoint, missedCheckpoint, lapsCompleted, lapStartStep, laps } = progress;

  for (let k = 1; k < cps.length; k++) {
    const crossing = gateCrossing(track, prev, next, cps[k] ?? 0);
    if (crossing === 1 && k >= nextCheckpoint) {
      if (k > nextCheckpoint) missedCheckpoint = true;
      nextCheckpoint = k + 1;
    } else if (crossing === -1 && k === nextCheckpoint - 1) {
      nextCheckpoint = k; // drove back through the gate: it has to be passed again
    }
  }

  if (gateCrossing(track, prev, next, 0) === 1) {
    const complete = nextCheckpoint === cps.length && !missedCheckpoint;
    const madeProgress = nextCheckpoint > 1 || missedCheckpoint;
    if (complete || madeProgress) {
      laps = [...laps, { steps: step - lapStartStep, valid: complete }];
      if (complete) lapsCompleted++;
      nextCheckpoint = 1;
      missedCheckpoint = false;
      lapStartStep = step;
    }
  }

  const d = stepDistance(track, prev, next);
  let wrongWaySteps = progress.wrongWaySteps;
  if (d !== undefined) {
    const alongSpeed = d * STEPS_PER_SECOND;
    if (alongSpeed < -WRONG_WAY_SPEED) wrongWaySteps++;
    else if (alongSpeed > 0) wrongWaySteps = 0;
  }

  return { lapsCompleted, nextCheckpoint, missedCheckpoint, lapStartStep, laps, wrongWaySteps };
}

export function isWrongWay(progress: LapProgress): boolean {
  return progress.wrongWaySteps >= WRONG_WAY_STEPS;
}

/**
 * Distance covered in the current lap, m, counted only up to the next gate the car still
 * has to pass (so a car cannot gain places by cutting or by sitting behind the line).
 */
export function lapDistance(track: Track, progress: LapProgress, point: TrackPoint): number {
  const cps = track.checkpoints;
  const last = cps[progress.nextCheckpoint - 1] ?? 0;
  const next = cps[progress.nextCheckpoint] ?? track.length;
  const sinceLast = wrapSigned(point.s - last, track.length);
  return last + clamp(sinceLast, 0, next - last);
}
