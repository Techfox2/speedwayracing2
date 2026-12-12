/**
 * Driving in the pit lane (prompt 15): what the AI does from the pit entry to the exit, and
 * the same plan for the test drivers (the e2e autopilot, the benches). Pure.
 *
 * It follows the fast lane (the inner half of the lane), brakes there for its box and turns
 * into the box row just before it (the race's assist then stops the car in the box,
 * ../race/pit.ts). After the service it waits in its box until the fast lane behind is clear,
 * drives out along the fast lane and follows the lane's exit back onto the track. It
 * brakes to reach the limit by the pit-in line, keeps its distance to a car ahead in the lane
 * and keeps to what the grip allows where the lane curves (a short oval's pit road wraps round
 * the end of the infield).
 */
import { availableGrip } from "../car/physics.js";
import { plannedSpeed } from "../car/speed-plan.js";
import type { CarInput, CarParams, CarState } from "../car/types.js";
import { carWearGrip } from "../car/tyres.js";
import {
  abs,
  atan2,
  clamp,
  cos,
  max,
  min,
  sign,
  sin,
  sqrt,
  wrapAngle,
  wrapPositive,
  wrapSigned,
} from "../math/index.js";
import type { PitPhase } from "../race/pit.js";
import {
  pitBox,
  pitBoxRowLateral,
  pitFastLaneLateral,
  pitLayout,
  pitTurnIn,
  pitU,
} from "../track/pit.js";
import { halfWidthAt } from "../track/road.js";
import { curvatureAt, poseAt } from "../track/track.js";
import type { Track } from "../track/types.js";

/** Slows for its box braking at this, m/s², so it turns in slowly. */
const PIT_BOX_DECEL = 8;
/** Speed it turns into its box at, m/s. */
const PIT_BOX_TURN_IN_SPEED = 6;
/** Leaving its box, it waits while a car in the fast lane is this close behind, m (or alongside). */
const PIT_MERGE_CLEAR_BEHIND = 30;
/** Waiting, it brakes down to this speed, then holds still without pedals, m/s. */
const PIT_HOLD_SPEED = 0.3;
/** Pulling out of its box it looks this far ahead, m, and keeps under this speed, m/s, ... */
const PIT_PULL_OUT_LOOKAHEAD = 4;
const PIT_PULL_OUT_SPEED = 5;
/** ... until within this of the fast lane, m. */
const PIT_PULLED_OUT = 1;
/** A car behind has started to move if faster than this, m/s. */
const PIT_STIR_SPEED = 0.5;
/** A car in the fast lane is moving if faster than this, m/s. */
const PIT_MOVING_SPEED = 2;
/** On the entry taper it starts from this far inside the track's edge, m. */
const PIT_TAPER_EDGE_MARGIN = 1.5;
/** Plans to be at the limit by the pit-in line braking at this, m/s². */
const PIT_ENTRY_DECEL = 12;
/** Grip share it uses where the lane curves, and the braking it plans with there. */
const PIT_GRIP_USE = 0.8;
const PIT_PLAN_DECEL = 8;
/** Gap kept to a car ahead in the lane, m (rear to front), plus per m/s of speed. */
const PIT_FOLLOW_GAP = 4;
const PIT_FOLLOW_GAP_PER_SPEED = 0.25;
const PIT_FOLLOW_GAIN = 0.8;
/** A car ahead within this sideways distance is in its path, m. */
const PIT_PATH_HALF_WIDTH = 2.4;
/** ... and a moving car within this distance ahead and this sideways distance, m. */
const PIT_MERGE_SIGHT = 20;
const PIT_MERGE_HALF_WIDTH = 4.5;
/** Side gap kept to a car alongside, m (centre to centre). */
const PIT_SIDE_GAP = 2.8;
/** Giving way to a car alongside, it slows to this much under its speed, m/s. */
const PIT_YIELD_SPEED_DROP = 3;

/** What a pit-lane driver sees of another car (absolute laterals). */
export interface PitCarView {
  readonly car: CarState;
  readonly point: { readonly s: number; readonly lateral: number };
  /** Its pit phase; "out" if not given. */
  readonly pitPhase?: PitPhase;
}

/**
 * Lateral offset (from the centreline) a car in phase `phase` aims for at track distance `s`
 * on its way through the lane to box `slot`'s and out: the fast lane, or the box row once
 * the car, at track distance `at` (default `s`), is within the turn-in of its box.
 */
export function pitTargetLateral(
  track: Track,
  s: number,
  phase: PitPhase,
  slot: number,
  at: number = s,
): number | undefined {
  const layout = pitLayout(track);
  if (!layout) return undefined;
  const u = pitU(layout, track, at);
  const box = pitBox(track, slot);
  const toBox = box && u !== undefined ? box.u - u : Number.NEGATIVE_INFINITY;
  const towardsBox =
    phase !== "leaving" && phase !== "out" && toBox > -2 && toBox < pitTurnIn(layout);
  const lane = towardsBox ? pitBoxRowLateral(track, s) : pitFastLaneLateral(track, s);
  // On the entry taper: from the track's edge over to the lane in an even S, not one swerve.
  const here = pitU(layout, track, s);
  if (lane !== undefined && here !== undefined && here < layout.pitIn) {
    const t = clamp(here / layout.pitIn, 0, 1);
    const ease = t * t * (3 - 2 * t);
    const edge = layout.sign * max(0, halfWidthAt(track, s) - PIT_TAPER_EDGE_MARGIN);
    return edge + (lane - edge) * ease;
  }
  return lane;
}

/** True if a car at `point` with this phase should drive with the pit-lane plan. */
export function usesPitPlan(
  track: Track,
  point: { readonly s: number; readonly lateral: number },
  phase: PitPhase,
  wanted: boolean,
): boolean {
  const layout = pitLayout(track);
  if (!layout) return false;
  if (phase !== "out") return true;
  const u = pitU(layout, track, point.s);
  // On its way in: from the entry until the pit-in line.
  return wanted && u !== undefined && u < layout.pitIn + 5;
}

/** The pit-lane driver's input (see the module comment). */
export function pitDriveInput(
  track: Track,
  params: CarParams,
  self: number,
  cars: readonly PitCarView[],
  phase: PitPhase,
): CarInput {
  const me = cars[self] as PitCarView;
  const { car, point } = me;
  const layout = pitLayout(track);
  if (!layout) return { steer: 0, throttle: 0, brake: 1 };
  const speed = car.speed;
  const u = pitU(layout, track, point.s) ?? 0;
  // Leaving its box: wait there while a car comes down the fast lane.
  const fast = pitFastLaneLateral(track, point.s);
  const row = pitBoxRowLateral(track, point.s);
  // Pulling out of its box: out to the fast lane in a short, slow move, clear of the car in
  // the next box.
  const pullingOut =
    phase === "leaving" && fast !== undefined && abs(point.lateral - fast) > PIT_PULLED_OUT;
  const lookahead = pullingOut ? PIT_PULL_OUT_LOOKAHEAD : max(8, abs(speed) * 0.5);
  const sAhead = point.s + lookahead;
  const inBoxRow =
    phase === "leaving" &&
    fast !== undefined &&
    row !== undefined &&
    abs(point.lateral - fast) > abs(point.lateral - row);
  const waiting =
    inBoxRow &&
    cars.some((other, j) => {
      if (j === self || fast === undefined) return false;
      const ds = wrapSigned(other.point.s - point.s, track.length);
      if (ds <= -PIT_MERGE_CLEAR_BEHIND || ds >= 2 * params.halfLength + 2) return false;
      const phase = other.pitPhase ?? "out";
      // Coming down the fast lane, or pulling out of a box behind (it goes first).
      return (
        (phase === "leaving" && ds < 0 && other.car.speed > PIT_STIR_SPEED) ||
        (phase !== "out" &&
          abs(other.point.lateral - fast) < PIT_PATH_HALF_WIDTH &&
          other.car.speed > PIT_MOVING_SPEED)
      );
    });
  // (Braking at a standstill would reverse the car.)
  if (waiting) return { steer: 0, throttle: 0, brake: speed > PIT_HOLD_SPEED ? 1 : 0 };
  let lateral = pitTargetLateral(track, sAhead, phase, self, point.s) ?? point.lateral;
  // A car alongside that is nearer the lane both aim for (two cars reaching the entry
  // together, one pulling out of its box): keep a side gap to it.
  const aim = lateral;
  let yieldSpeed = Number.POSITIVE_INFINITY;
  for (let j = 0; j < cars.length; j++) {
    if (j === self) continue;
    const other = cars[j] as PitCarView;
    const ds = wrapSigned(other.point.s - point.s, track.length);
    const side = point.lateral - other.point.lateral;
    if (abs(ds) > 2 * params.halfLength + 1 || abs(side) >= PIT_SIDE_GAP) continue;
    if (abs(other.point.lateral - aim) > abs(point.lateral - aim)) continue;
    const keep = other.point.lateral + (sign(side) || 1) * PIT_SIDE_GAP;
    if (sign(lateral - keep) !== (sign(side) || 1)) {
      lateral = keep;
      // ... and drop in behind it.
      yieldSpeed = min(yieldSpeed, max(0, other.car.speed - PIT_YIELD_SPEED_DROP));
    }
  }
  const ahead = poseAt(track, sAhead);
  const tx = ahead.x + sin(ahead.heading) * lateral;
  const ty = ahead.y - cos(ahead.heading) * lateral;
  const error = wrapAngle(atan2(ty - car.y, tx - car.x) - car.heading);
  const steer = clamp(-5 * error, -1, 1);

  // Speed: what the lane's curve allows, the limit by the pit-in line, the car ahead.
  const wear = carWearGrip(params, car.tyreWear);
  const grip = availableGrip(params, 0, 0, 0) * wear;
  let desired = plannedSpeed(
    params,
    (d) => {
      const k = curvatureAt(track, point.s + d);
      if (k === 0) return Number.POSITIVE_INFINITY;
      const lat = pitTargetLateral(track, point.s + d, phase, self, point.s) ?? point.lateral;
      const radius = max(1, 1 / abs(k) + sign(k) * lat);
      return sqrt(grip * radius);
    },
    PIT_GRIP_USE,
    PIT_PLAN_DECEL,
    0.8,
    120,
    5,
  );
  const limit = layout.def.speedLimit;
  // Braking in the fast lane for its box.
  const box = pitBox(track, self);
  if (phase === "lane" && box !== undefined && box.u > u) {
    const toTurnIn = max(0, box.u - u - pitTurnIn(layout));
    desired = min(
      desired,
      sqrt(PIT_BOX_TURN_IN_SPEED * PIT_BOX_TURN_IN_SPEED + 2 * PIT_BOX_DECEL * toTurnIn),
    );
  }
  if (pullingOut) desired = min(desired, PIT_PULL_OUT_SPEED);
  desired = min(desired, yieldSpeed);
  if (phase === "out" || u < layout.pitIn) {
    desired = min(desired, pitApproachSpeed(track, point.s, wear));
  } else if (u <= layout.pitOut) desired = min(desired, limit);
  for (let j = 0; j < cars.length; j++) {
    if (j === self) continue;
    const other = cars[j] as PitCarView;
    const ds = wrapSigned(other.point.s - point.s, track.length);
    if (ds <= 0 || ds > 60) continue;
    if (pitU(layout, track, other.point.s) === undefined) continue;
    // In its path: in the lane it aims for, or moving within a merge's reach of it (pulling
    // out of a box, coming off the entry taper).
    const off = abs(other.point.lateral - lateral);
    const moving = other.car.speed > PIT_MOVING_SPEED && ds < PIT_MERGE_SIGHT;
    if (off > PIT_PATH_HALF_WIDTH && !(moving && off < PIT_MERGE_HALF_WIDTH)) continue;
    const gap = ds - 2 * params.halfLength;
    const keep = PIT_FOLLOW_GAP + PIT_FOLLOW_GAP_PER_SPEED * speed;
    desired = min(desired, max(0, other.car.speed + (gap - keep) * PIT_FOLLOW_GAIN));
  }
  const throttle = clamp(1 + (desired - speed) * 1.5, 0, 1);
  const brake = speed < 1 ? 0 : clamp((speed - desired - 0.3) * 0.6, 0, 1);
  return { steer, throttle: brake > 0 ? 0 : throttle, brake };
}

/**
 * Highest speed (m/s) a car heading for the pits at track distance `s` plans to have: braking
 * at `PIT_ENTRY_DECEL` (times `grip`, the share its worn tyres have left, so a car on dead
 * tyres still makes the entry) to reach the limit by the pit-in line (infinite when that is
 * far off).
 */
export function pitApproachSpeed(track: Track, s: number, grip = 1): number {
  const layout = pitLayout(track);
  if (!layout) return Number.POSITIVE_INFINITY;
  const u = pitU(layout, track, s);
  const toPitIn =
    u !== undefined
      ? layout.pitIn - u
      : wrapPositive(layout.def.entry - s, track.length) + layout.pitIn;
  const limit = layout.def.speedLimit;
  return sqrt(limit * limit + 2 * PIT_ENTRY_DECEL * grip * max(0, toPitIn));
}

/**
 * Lateral offset (from the centreline) a car heading for the pits keeps to on its way to the
 * entry: near the edge of the racing surface on the pit side, `margin` m inside it.
 */
export function pitApproachLateral(track: Track, s: number, margin: number): number | undefined {
  const layout = pitLayout(track);
  if (!layout) return undefined;
  return layout.sign * max(0, halfWidthAt(track, s) - margin);
}
