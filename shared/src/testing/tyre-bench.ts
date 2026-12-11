/**
 * Tyre wear bench (prompt 12, targets W1–W4): a test driver runs a whole race distance
 * alone and the bench records each lap's time and the four tyres' wear at the end of it.
 * A test tool (not exported from src/index.ts), pure and deterministic.
 *
 * "Smooth" is the test driver's grip plan on the centre lane (flat out wherever the
 * banking holds, a planned lift or brake where it does not), planning its corner speeds
 * with the grip its worn tyres still have. "Rough" is the same driver sawing at the wheel
 * in the turns (± `ROUGH_SAW` of lock, swapped every `ROUGH_SAW_PERIOD` steps).
 */

import { lineLateral } from "../ai/racing-line.js";
import { stepCar } from "../car/physics.js";
import { createCarState } from "../car/state.js";
import type { CarParams, CarState, TyreWear } from "../car/types.js";
import { abs, atan2, max } from "../math/index.js";
import { STEPS_PER_SECOND } from "../sim/timestep.js";
import { projectToTrack, startLineCrossing } from "../track/track.js";
import type { Track } from "../track/types.js";
import { sawing } from "./corner-bench.js";
import { type DriverSetup, driverInput, type Lane, laneSetup, racingLineSetup } from "./driver.js";

export type DrivingStyle = "smooth" | "rough";

/** Sawing of the rough driver: ± this share of lock ... */
export const ROUGH_SAW = 0.25;
/** ... swapped every this many steps (0.2 s each way). */
export const ROUGH_SAW_PERIOD = 24;
/** Share of the grip the normal driver plans its corners with, and its braking, m/s². */
export const NORMAL_USE = 0.97;
export const NORMAL_DECEL = 20;

export interface TyreLap {
  readonly lap: number;
  readonly seconds: number;
  /** Wear of each tyre as the car crosses the line at the end of the lap. */
  readonly wear: TyreWear;
}

export interface TyreRun {
  readonly laps: readonly TyreLap[];
  /** Largest slip angle (nose against travel) over the run, rad. */
  readonly maxSlip: number;
  readonly wallSteps: number;
  /** The car at the end (for further checks on worn tyres). */
  readonly final: CarState;
}

/** The normal driver's setup on `lane` (default: centre). */
export function normalSetup(track: Track, lane: Lane = "centre"): DriverSetup {
  const plan = { kind: "grip", use: NORMAL_USE, decel: NORMAL_DECEL } as const;
  // Road courses (prompt 14): the racing line instead of a lane.
  return track.def.road ? racingLineSetup(plan) : laneSetup(lane, plan, track);
}

/**
 * Drives `laps` laps from a standing start on the line (lap 1 includes the start), the
 * race's tyre wear multiplier `wearRate` (the track's own factor, `TrackDef.tyreWear`,
 * multiplies it in `stepCar`), and returns every lap.
 */
export function tyreRun(
  track: Track,
  params: CarParams,
  laps: number,
  wearRate: number,
  style: DrivingStyle,
  lane: Lane = "centre",
): TyreRun {
  const setup = normalSetup(track, lane);
  const saw = sawing(track, ROUGH_SAW, ROUGH_SAW_PERIOD);
  let state = createCarState(
    track,
    0,
    setup.racingLine ? lineLateral(track, 0, setup.straightLateral) : setup.straightLateral,
  );
  let prevS = projectToTrack(track, state.x, state.y).s;
  let lapStart = 0;
  let maxSlip = 0;
  let wallSteps = 0;
  const out: TyreLap[] = [];
  const limit = laps * 120 * STEPS_PER_SECOND;
  for (let step = 1; step <= limit && out.length < laps; step++) {
    const base = driverInput(state, track, setup, params);
    const input = style === "rough" ? saw(base, step, prevS) : base;
    state = stepCar(state, input, params, track, 1, wearRate);
    const p = projectToTrack(track, state.x, state.y);
    if (startLineCrossing(track, prevS, p.s) === 1 && step > 1) {
      out.push({
        lap: out.length + 1,
        seconds: (step - lapStart) / STEPS_PER_SECOND,
        wear: state.tyreWear,
      });
      lapStart = step;
    }
    prevS = p.s;
    if (state.wallContact) wallSteps++;
    maxSlip = max(maxSlip, abs(atan2(state.lateralSpeed, max(1, abs(state.speed)))));
  }
  return { laps: out, maxSlip, wallSteps, final: state };
}

/**
 * Lap-time cost of wear (W3, since prompt 13): the last lap of `run` against the last lap of
 * `fresh`, the same driver on the same track and lap count with tyres that never wear (wear
 * rate 0), as a share of the fresh lap. Comparing the same lap keeps changes in the driver's
 * pace over a race (its plan settling, say) out of the number.
 */
export function wearLapCost(run: TyreRun, fresh: TyreRun): number {
  const worn = run.laps[run.laps.length - 1];
  const reference = fresh.laps[run.laps.length - 1];
  if (worn === undefined || reference === undefined) return Number.NaN;
  return worn.seconds / reference.seconds - 1;
}

/**
 * The old W3 measure (prompt 12), for the bench: the last lap against the second (the first
 * flying lap; lap 1 includes the standing start), as a share of the second.
 */
export function lapTwoCost(run: TyreRun): number {
  const first = run.laps[1] ?? run.laps[0];
  const last = run.laps[run.laps.length - 1];
  if (first === undefined || last === undefined) return Number.NaN;
  return last.seconds / first.seconds - 1;
}
