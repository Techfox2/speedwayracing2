/**
 * The per-track handling benchmark (prompt 08, targets T1–T4 in docs/game-design/tracks.md):
 * the same test-driver runs as the Proving Oval's benchmark (./handling-bench.ts), on any
 * track. `pnpm bench:handling` prints it for every track; ./tracks-handling.test.ts checks
 * the targets. Not part of the public API of @game/shared.
 */
import { stepCar } from "../car/physics.js";
import { createCarState } from "../car/state.js";
import { STOCK_CAR } from "../car/stock.js";
import type { CarParams } from "../car/types.js";
import { abs, atan2, max } from "../math/index.js";
import type { OvalLayout } from "../track/oval.js";
import { buildTrack, projectToTrack, startLineCrossing } from "../track/track.js";
import type { Track, TrackData } from "../track/types.js";
import { LINE_PLAN, type LineResult, lineRun } from "./draft-bench.js";
import {
  type DriverSetup,
  driveLaps,
  driverInput,
  type Lane,
  type LapStats,
  laneLateral,
  laneSetup,
  type ThrottlePlan,
} from "./driver.js";
import type { ZoneStats } from "./handling-bench.js";
import { DRAFT_LIFT_SPEED, DRAFT_SPEED, HOLD_MAX_WIDE, LANES } from "./handling-bench.js";

/** A pack at full tow on a superspeedway runs faster than a two-car draft, m/s (T3). */
export const PACK_SPEED = 85;
/** Grip shares the best-lap search tries (the "grip" plan). */
export const BEST_LAP_USES = [0.9, 0.92, 0.94, 0.96, 0.98, 1] as const;
/** 80% of full braking (25 m/s²), leaving a margin as a driver would. */
export const BEST_LAP_DECEL = 20;

export type TrackRunKind = "flat" | "draft" | "pack" | "draft lift" | "best";

export interface TrackRun extends LapStats {
  readonly name: string;
  readonly kind: TrackRunKind;
  readonly lane: Lane;
  /** Grip share of a "best" run. */
  readonly use?: number;
}

/**
 * Turn 1 on lap 2: the entry (spiral) against the middle of the arc, and any wall contact.
 * Slip counts only up to the first wall contact; "wide" counts throughout.
 */
export interface TurnZones {
  readonly name: string;
  readonly lane: Lane;
  readonly entry: ZoneStats;
  readonly middle: ZoneStats;
  readonly wall: boolean;
}

export interface TrackBenchmark {
  readonly data: TrackData;
  readonly track: Track;
  readonly runs: readonly TrackRun[];
  /** The fastest clean lap of the "grip" plan over every lane and grip share. */
  readonly best: TrackRun | undefined;
  /** Turn entry against mid-turn (B2 / T4) for the runs that hold and the flat-out runs. */
  readonly zones: readonly TurnZones[];
  /** Lines of 1, 2 and 3 drafting cars (D3 / T3), and the plan they drove. */
  readonly lines: readonly LineResult[];
  readonly linePlan: string;
}

/** A run holds its lane: finishes, at most HOLD_MAX_WIDE wide, never on the wall. */
export function holdsLane(stats: LapStats): boolean {
  return (
    stats.lapTime !== undefined && stats.maxWide <= HOLD_MAX_WIDE && stats.wallStepsPerLap === 0
  );
}

/** Drag factor of a steady draft whose top speed is `speed` (stepCar: top / √factor). */
function dragFor(params: CarParams, speed: number): number {
  return speed > params.topSpeed ? (params.topSpeed / speed) ** 2 : 1;
}

/**
 * Drives `setup` from a standing start at the line (in a steady draft for `speed` above
 * top speed) and measures turn 1 of the second lap: the worst slip and the furthest outside
 * the lane from 50 m before the entry spiral to 30 m into the arc, against the middle third
 * of the arc.
 */
export function turnZones(
  track: Track,
  layout: OvalLayout,
  setup: DriverSetup,
  name: string,
  lane: Lane,
  speed: number,
  params: CarParams = STOCK_CAR,
): TurnZones {
  const arc = layout.turn1ArcEnd - layout.turn1ArcStart;
  const dragFactor = dragFor(params, speed);
  let state = createCarState(track, 0, setup.straightLateral);
  let prevS = 0;
  let laps = 0;
  const entry = { maxSlip: 0, maxWide: Number.NEGATIVE_INFINITY };
  const middle = { maxSlip: 0, maxWide: Number.NEGATIVE_INFINITY };
  let wall = false;
  for (let step = 0; step < 60 * 400; step++) {
    state = stepCar(state, driverInput(state, track, setup, params), params, track, dragFactor);
    const p = projectToTrack(track, state.x, state.y);
    if (startLineCrossing(track, prevS, p.s) === 1) laps++;
    prevS = p.s;
    if (laps < 1) continue;
    if (p.s > layout.turn1ArcEnd - arc / 3) break;
    const zone =
      p.s >= layout.turn1Start - 50 && p.s <= layout.turn1ArcStart + 30
        ? entry
        : p.s >= layout.turn1ArcStart + arc / 3
          ? middle
          : undefined;
    if (zone === undefined) continue;
    wall ||= state.wallContact;
    // Slip is measured up to the first wall contact: a wall hit knocks the nose about.
    if (!wall) zone.maxSlip = max(zone.maxSlip, abs(atan2(state.lateralSpeed, abs(state.speed))));
    zone.maxWide = max(zone.maxWide, p.lateral - setup.turnLateral);
  }
  return { name, lane, entry, middle, wall };
}

/** Runs the benchmark on one track. */
export function runTrackBenchmark(
  data: TrackData,
  layout: OvalLayout,
  params: CarParams = STOCK_CAR,
): TrackBenchmark {
  const track = buildTrack(data.def);
  const runs: TrackRun[] = [];
  const zones: TurnZones[] = [];
  const flat: ThrottlePlan = { kind: "flat" };
  const run = (kind: TrackRunKind, lane: Lane, name: string, setup: DriverSetup, speed: number) => {
    const stats = driveLaps(track, params, setup, 2, dragFor(params, speed));
    const r: TrackRun = { name, kind, lane, ...stats };
    runs.push(r);
    return r;
  };
  for (const [kind, speed] of [
    ["flat", params.topSpeed],
    ["draft", DRAFT_SPEED],
    ["pack", PACK_SPEED],
  ] as const) {
    for (const lane of LANES) {
      const setup = laneSetup(lane, flat, track);
      run(kind, lane, `${lane} ${speed} m/s flat`, setup, speed);
      zones.push(turnZones(track, layout, setup, `${lane} ${speed} m/s flat`, lane, speed));
    }
  }
  run(
    "draft lift",
    "inside",
    `inside ${DRAFT_SPEED} m/s, lift to ${DRAFT_LIFT_SPEED} in turns`,
    laneSetup(
      "inside",
      { kind: "lift", turnThrottle: 1, anticipationSeconds: 1, turnSpeedCap: DRAFT_LIFT_SPEED },
      track,
    ),
    DRAFT_SPEED,
  );
  let best: TrackRun | undefined;
  for (const lane of LANES) {
    for (const use of BEST_LAP_USES) {
      const setup = laneSetup(lane, { kind: "grip", use, decel: BEST_LAP_DECEL }, track);
      const stats = driveLaps(track, params, setup);
      const r: TrackRun = { name: `${lane} grip ${use}`, kind: "best", lane, use, ...stats };
      if (holdsLane(r) && (best === undefined || (r.lapTime ?? 0) < (best.lapTime ?? 0))) {
        best = r;
      }
    }
  }
  if (best) {
    runs.push(best);
    const setup = laneSetup(
      best.lane,
      { kind: "grip", use: best.use ?? 1, decel: BEST_LAP_DECEL },
      track,
    );
    zones.push(turnZones(track, layout, setup, `best: ${best.name}`, best.lane, params.topSpeed));
  }
  // Drafting lines: flat out where even a draft holds every lane, the Proving Oval's line
  // plan (lift to 78 m/s in the turns) where top speed holds, otherwise the best-lap plan.
  const holdsAll = (kind: TrackRunKind) =>
    runs.filter((r) => r.kind === kind).every((r) => holdsLane(r));
  const linePlan: { name: string; plan: ThrottlePlan } = holdsAll("draft")
    ? { name: "flat out", plan: flat }
    : holdsAll("flat")
      ? { name: "lift to 78 m/s in the turns", plan: LINE_PLAN }
      : {
          name: `grip ${best?.use ?? 0.96}`,
          plan: { kind: "grip", use: best?.use ?? 0.96, decel: BEST_LAP_DECEL },
        };
  const lines = [1, 2, 3].map((n) => lineRun(track, params, n, linePlan.plan));
  return { data, track, runs, best, zones, lines, linePlan: linePlan.name };
}

/** The run of one kind on one lane (throws if there is none). */
export function trackRun(bench: TrackBenchmark, kind: TrackRunKind, lane: Lane): TrackRun {
  const found = bench.runs.find((r) => r.kind === kind && r.lane === lane);
  if (found === undefined) throw new Error(`no ${kind} run on ${lane}`);
  return found;
}

/** Lateral offset of a lane on a track (re-exported for the bench script). */
export { laneLateral };
