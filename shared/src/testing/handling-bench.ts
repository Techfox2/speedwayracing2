/**
 * The handling benchmark: a fixed set of driver runs whose results the handling tests
 * check (targets H1–H8, docs/game-design/cars.md) and `pnpm bench:handling` prints.
 * Not part of the public API of @game/shared.
 */
import { STOCK_CAR } from "../car/stock.js";
import type { CarParams } from "../car/types.js";
import { PROVING_OVAL } from "../track/proving-oval.js";
import { buildTrack } from "../track/track.js";
import type { Track } from "../track/types.js";
import {
  type DriverSetup,
  driveLaps,
  LANE_OFFSET,
  type Lane,
  type LapStats,
  laneSetup,
  type ThrottlePlan,
} from "./driver.js";

export const LANES: readonly Lane[] = ["inside", "centre", "outside"];

/** Turn throttles tried by the "best lift" search (H1 says lifting means 85–95%). */
export const LIFT_THROTTLES = [0.85, 0.88, 0.92, 0.95] as const;
/** How many seconds of travel before a turn the lift starts, tried by the search. */
export const LIFT_ANTICIPATIONS = [0.5, 1, 1.5] as const;

/** Fixed lift used by the wall-ride and grass runs. */
export const REFERENCE_LIFT: ThrottlePlan = {
  kind: "lift",
  turnThrottle: 0.92,
  anticipationSeconds: 1.5,
};

/**
 * Lateral target just beyond the wall (wall contact at 8 m for the stock car): the driver
 * leans on the wall all the way round, as a player riding it would.
 */
export const WALL_RIDE_OFFSET = 9;

export type BenchKind = "flat" | "lift" | "wall ride" | "grass";

export interface BenchResult extends LapStats {
  readonly name: string;
  readonly kind: BenchKind;
  /** Lane the run is compared against. */
  readonly lane: Lane;
}

function planLabel(plan: ThrottlePlan): string {
  return plan.kind === "flat"
    ? "flat"
    : `lift ${plan.turnThrottle} @${plan.anticipationSeconds ?? 1}s`;
}

/** The fastest lifting plan on a lane, from the LIFT_THROTTLES × LIFT_ANTICIPATIONS grid. */
export function bestLift(
  track: Track,
  params: CarParams,
  lane: Lane,
): { readonly plan: ThrottlePlan; readonly stats: LapStats } {
  let best: { plan: ThrottlePlan; stats: LapStats } | undefined;
  for (const turnThrottle of LIFT_THROTTLES) {
    for (const anticipationSeconds of LIFT_ANTICIPATIONS) {
      const plan: ThrottlePlan = { kind: "lift", turnThrottle, anticipationSeconds };
      const stats = driveLaps(track, params, laneSetup(lane, plan));
      const time = stats.lapTime ?? Number.POSITIVE_INFINITY;
      if (best === undefined || time < (best.stats.lapTime ?? Number.POSITIVE_INFINITY)) {
        best = { plan, stats };
      }
    }
  }
  if (best === undefined) throw new Error("empty lift grid");
  return best;
}

function run(
  track: Track,
  params: CarParams,
  kind: BenchKind,
  lane: Lane,
  name: string,
  setup: DriverSetup,
): BenchResult {
  return { name, kind, lane, ...driveLaps(track, params, setup) };
}

export function runHandlingBenchmark(
  params: CarParams = STOCK_CAR,
  track: Track = buildTrack(PROVING_OVAL),
): BenchResult[] {
  const results: BenchResult[] = [];
  for (const lane of LANES) {
    const flat: ThrottlePlan = { kind: "flat" };
    results.push(run(track, params, "flat", lane, `${lane} flat`, laneSetup(lane, flat)));
    const lift = bestLift(track, params, lane);
    results.push({
      name: `${lane} ${planLabel(lift.plan)}`,
      kind: "lift",
      lane,
      ...lift.stats,
    });
  }
  results.push(
    run(track, params, "wall ride", "outside", `wall ride ${planLabel(REFERENCE_LIFT)}`, {
      straightLateral: WALL_RIDE_OFFSET,
      turnLateral: WALL_RIDE_OFFSET,
      plan: REFERENCE_LIFT,
    }),
  );
  // Car centre on the inner edge along the straights = half the car on the grass.
  results.push(
    run(track, params, "grass", "inside", `grass straights ${planLabel(REFERENCE_LIFT)}`, {
      straightLateral: -track.halfWidth,
      turnLateral: LANE_OFFSET.inside,
      plan: REFERENCE_LIFT,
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
