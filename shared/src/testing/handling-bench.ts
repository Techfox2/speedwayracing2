/**
 * The handling benchmark: a fixed set of driver runs whose results the handling tests
 * check (targets B1–B5 and H2–H8, docs/game-design/cars.md) and `pnpm bench:handling`
 * prints. Not part of the public API of @game/shared.
 */
import { stepCar } from "../car/physics.js";
import { createCarState } from "../car/state.js";
import { STOCK_CAR } from "../car/stock.js";
import type { CarParams } from "../car/types.js";
import { abs, atan2, max } from "../math/index.js";
import { PROVING_OVAL, PROVING_OVAL_LAYOUT } from "../track/proving-oval.js";
import { buildTrack, projectToTrack } from "../track/track.js";
import type { Track, TrackDef } from "../track/types.js";
import {
  type DriverSetup,
  driveLaps,
  driverInput,
  LANE_OFFSET,
  type Lane,
  type LapStats,
  laneSetup,
  type ThrottlePlan,
} from "./driver.js";

export const LANES: readonly Lane[] = ["inside", "centre", "outside"];

/** B1: how far a car holding a lane may run wide of it, m. */
export const HOLD_MAX_WIDE = 1;
/** Speed of the draft runs (B4), m/s: about what a close draft reaches. */
export const DRAFT_SPEED = 80;
/** Drag factor of a steady draft whose top speed is DRAFT_SPEED (stepCar: top / √factor). */
export function draftDragFactor(params: CarParams = STOCK_CAR): number {
  return (params.topSpeed / DRAFT_SPEED) ** 2;
}
/** B4: a driver in the draft who lifts a little keeps to this speed in the turns, m/s. */
export const DRAFT_LIFT_SPEED = 77;
const FLAT: ThrottlePlan = { kind: "flat" };
const DRAFT_LIFT: ThrottlePlan = {
  kind: "lift",
  turnThrottle: 1,
  anticipationSeconds: 1,
  turnSpeedCap: DRAFT_LIFT_SPEED,
};

/**
 * Lateral target just beyond the wall (wall contact at 8 m for the stock car): the driver
 * leans on the wall all the way round, as a player riding it would.
 */
export const WALL_RIDE_OFFSET = 9;

/** A test copy of the proving oval with no banking anywhere (B3). */
export const FLAT_PROVING_OVAL: TrackDef = {
  ...PROVING_OVAL,
  id: "proving-oval-no-banking",
  segments: PROVING_OVAL.segments.map((seg) =>
    seg.kind === "spiral" ? seg : { ...seg, banking: 0 },
  ),
};

export type BenchKind =
  | "flat"
  | "draft"
  | "draft lift"
  | "no banking flat"
  | "no banking hold"
  | "wall ride"
  | "grass";

export interface BenchResult extends LapStats {
  readonly name: string;
  readonly kind: BenchKind;
  /** Lane the run is compared against. */
  readonly lane: Lane;
  /** Speed the driver keeps to in the turns, m/s, if it lifts to one. */
  readonly turnSpeed?: number;
}

/** Search range and steps for `holdingSpeed`, m/s. */
const HOLD_SEARCH_LOW = 40;
const HOLD_SEARCH_STEPS = 8;

function holds(stats: LapStats): boolean {
  return (
    stats.lapTime !== undefined && stats.maxWide <= HOLD_MAX_WIDE && stats.wallStepsPerLap === 0
  );
}

/**
 * Highest turn speed (m/s, to ~0.15 m/s) at which the test driver, lifting to keep to it
 * from 1.5 s before each turn, holds `lane` within HOLD_MAX_WIDE and off the wall. Flat out
 * elsewhere. Returns top speed if flat out already holds.
 */
export function holdingSpeed(
  track: Track,
  params: CarParams,
  lane: Lane,
): { readonly speed: number; readonly stats: LapStats } {
  const plan = (cap: number): ThrottlePlan => ({
    kind: "lift",
    turnThrottle: 1,
    anticipationSeconds: 1.5,
    turnSpeedCap: cap,
  });
  const flat = driveLaps(track, params, laneSetup(lane, FLAT));
  if (holds(flat)) return { speed: params.topSpeed, stats: flat };
  let lo = HOLD_SEARCH_LOW;
  let hi = params.topSpeed;
  let best = driveLaps(track, params, laneSetup(lane, plan(lo)));
  for (let i = 0; i < HOLD_SEARCH_STEPS; i++) {
    const mid = (lo + hi) / 2;
    const stats = driveLaps(track, params, laneSetup(lane, plan(mid)));
    if (holds(stats)) {
      lo = mid;
      best = stats;
    } else hi = mid;
  }
  return { speed: lo, stats: best };
}

function run(
  track: Track,
  params: CarParams,
  kind: BenchKind,
  lane: Lane,
  name: string,
  setup: DriverSetup,
  dragFactor = 1,
): BenchResult {
  return { name, kind, lane, ...driveLaps(track, params, setup, 2, dragFactor) };
}

export function runHandlingBenchmark(
  params: CarParams = STOCK_CAR,
  track: Track = buildTrack(PROVING_OVAL),
): BenchResult[] {
  const results: BenchResult[] = [];
  const draft = draftDragFactor(params);
  for (const lane of LANES) {
    results.push(run(track, params, "flat", lane, `${lane} flat`, laneSetup(lane, FLAT)));
  }
  for (const lane of LANES) {
    const name = `${lane} draft ${DRAFT_SPEED} m/s flat`;
    results.push(run(track, params, "draft", lane, name, laneSetup(lane, FLAT), draft));
  }
  results.push({
    ...run(
      track,
      params,
      "draft lift",
      "inside",
      `inside draft ${DRAFT_SPEED} m/s, lift to ${DRAFT_LIFT_SPEED} in turns`,
      laneSetup("inside", DRAFT_LIFT),
      draft,
    ),
    turnSpeed: DRAFT_LIFT_SPEED,
  });
  const flatTrack = buildTrack(FLAT_PROVING_OVAL);
  results.push(
    run(
      flatTrack,
      params,
      "no banking flat",
      "centre",
      "no banking: centre flat",
      laneSetup("centre", FLAT),
    ),
  );
  const hold = holdingSpeed(flatTrack, params, "centre");
  results.push({
    name: `no banking: centre, lift to ${hold.speed.toFixed(1)} in turns`,
    kind: "no banking hold",
    lane: "centre",
    turnSpeed: hold.speed,
    ...hold.stats,
  });
  results.push(
    run(track, params, "wall ride", "outside", "wall ride flat", {
      straightLateral: WALL_RIDE_OFFSET,
      turnLateral: WALL_RIDE_OFFSET,
      plan: FLAT,
    }),
  );
  // Car centre on the inner edge along the straights = half the car on the grass.
  results.push(
    run(track, params, "grass", "inside", "grass straights flat", {
      straightLateral: -track.halfWidth,
      turnLateral: LANE_OFFSET.inside,
      plan: FLAT,
    }),
  );
  return results;
}

/** The result of one run kind on one lane (throws if the benchmark has no such run). */
export function benchResult(results: readonly BenchResult[], kind: BenchKind, lane: Lane) {
  const found = results.find((r) => r.kind === kind && r.lane === lane);
  if (found === undefined) throw new Error(`no ${kind} run on ${lane}`);
  return found;
}

/** Worst slip angle (rad) and furthest outside the lane (m) in one part of a turn. */
export interface ZoneStats {
  readonly maxSlip: number;
  readonly maxWide: number;
}

/**
 * Turn entry against mid-turn (B2): drives flat out from the start of the front straight
 * into turn 1 at `speed` (in a steady draft above top speed) and reports the worst slip
 * and the furthest outside the lane at the turn entry (50 m before the spiral to 30 m into
 * the arc) and in the middle third of the arc.
 */
export function turnEntry(
  lane: Lane,
  speed: number,
  params: CarParams = STOCK_CAR,
  track: Track = buildTrack(PROVING_OVAL),
): { readonly entry: ZoneStats; readonly middle: ZoneStats; readonly wall: boolean } {
  const { turn1Start, turn1ArcStart, turn1ArcEnd } = PROVING_OVAL_LAYOUT;
  const arc = turn1ArcEnd - turn1ArcStart;
  const dragFactor = speed > params.topSpeed ? (params.topSpeed / speed) ** 2 : 1;
  const setup = laneSetup(lane, FLAT);
  const lateral = LANE_OFFSET[lane];
  const start = track.length - turn1Start;
  let state = { ...createCarState(track, start, lateral), speed };
  const entry = { maxSlip: 0, maxWide: Number.NEGATIVE_INFINITY };
  const middle = { maxSlip: 0, maxWide: Number.NEGATIVE_INFINITY };
  let wall = false;
  for (let step = 0; step < 60 * 20; step++) {
    state = stepCar(state, driverInput(state, track, setup, params), params, track, dragFactor);
    const p = projectToTrack(track, state.x, state.y);
    if (p.s > start) continue;
    if (p.s > turn1ArcEnd - arc / 3) break;
    wall ||= state.wallContact;
    const slip = abs(atan2(state.lateralSpeed, abs(state.speed)));
    const zone =
      p.s >= turn1Start - 50 && p.s <= turn1ArcStart + 30
        ? entry
        : p.s >= turn1ArcStart + arc / 3
          ? middle
          : undefined;
    if (zone === undefined) continue;
    zone.maxSlip = max(zone.maxSlip, slip);
    zone.maxWide = max(zone.maxWide, p.lateral - lateral);
  }
  return { entry, middle, wall };
}
