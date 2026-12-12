/**
 * `pnpm track check` (ADR 0011, docs/game-design/tracks.md "How to add a track"): everything
 * that answers "is this track good?" that can be worked out without a renderer. Shape (closes,
 * no self-crossing, no jumps in curvature, banking, width or height, valid checkpoints),
 * corners (radius, angle, banking, predicted speed per class), driving (predicted lap time per
 * class from the handling bench's best-lap search) and a short AI race per class. The CLI
 * (tools/track/track.mjs) prints it, writes the SVG map and adds the renderer's numbers and
 * pictures. Not part of the public API of @game/shared; never import it from game code.
 */

import { lineLateral, lineOverrun } from "../ai/racing-line.js";
import { availableGrip, gripTurnSpeed, steeringLimitSpeed } from "../car/physics.js";
import type { CarParams } from "../car/types.js";
import { abs, ceil, cos, floor, max, min, PI, sin, wrapPositive } from "../math/index.js";
import { CAR_CLASSES } from "../race/config.js";
import { GRID_DISTANCE_AFTER_LINE, GRID_ROW_SPACING } from "../race/race.js";
import type { BuiltGeometry } from "../track/builder.js";
import { type PitLayout, pitBox, pitLayout, pitProblems, pitS, pitSection } from "../track/pit.js";
import {
  barrierAt,
  elevationAt,
  elevationSlopeAt,
  halfWidthAt,
  roadSideAt,
} from "../track/road.js";
import type { TurnPiece } from "../track/spec.js";
import { bankingAt, curvatureAt, poseAt, projectToTrack, surfaceHeight } from "../track/track.js";
import type { RunoffSurface, Track, TrackData } from "../track/types.js";
import { mixedField, runRace } from "./ai-bench.js";
import { driveLaps, laneSetup, racingLineSetup } from "./driver.js";
import { HOLD_MAX_WIDE, LANES } from "./handling-bench.js";
import { isSpinning } from "./spin-bench.js";
import { BEST_LAP_DECEL, BEST_LAP_USES } from "./track-bench.js";

const DEG = 180 / PI;

/** Sampling step of the shape checks, m. */
const SAMPLE_STEP = 0.5;
/** A curvature change larger than this between two samples is a jump (1/m). */
export const MAX_CURVATURE_STEP = 0.004;
/** A banking change larger than this between two samples is a jump, radians. */
export const MAX_BANKING_STEP = (0.5 * PI) / 180;
/** A height change of the centreline larger than this between two samples is a step, m. */
export const MAX_HEIGHT_STEP = 0.1;
/** The corridor beyond each edge that must belong to this part of the track alone, m. */
export const CORRIDOR_CLEARANCE = 3;
/** Road courses: the half width may change by at most this much per metre (each side). */
export const ROAD_MAX_WIDTH_GRADE = 0.1;
/** Road courses: steepest climb or descent allowed (rise per metre). */
export const ROAD_MAX_GRADE = 0.08;
/**
 * Road courses: smallest radius of a crest or dip in the elevation profile, m. Gravity acts
 * along the slope only (no airborne cars), so a crest must be gentle enough that a car at
 * top speed would stay well on the ground: v²/R under half of g at 85 m/s.
 */
export const ROAD_MIN_VERTICAL_RADIUS = 1500;
/** Every grid slot of the biggest grid (12 cars) must start this far past the last gate, m. */
const GRID_CARS = 12;

export interface ShapeIssue {
  readonly level: "error" | "warning";
  readonly message: string;
  /** Where along the lap, m (if it is at one place). */
  readonly s?: number;
}

export interface ShapeReport {
  readonly length: number;
  readonly closes: boolean;
  readonly gapBefore: number;
  readonly gapAfter: number;
  readonly checkpoints: number;
  readonly issues: readonly ShapeIssue[];
}

/** Shape checks (see the module comment). */
export function checkShape(track: Track, built?: BuiltGeometry): ShapeReport {
  const issues: ShapeIssue[] = [];
  const L = track.length;
  const n = ceil(L / SAMPLE_STEP);
  const step = L / n;
  // Jumps in curvature, banking and height along the centreline.
  let k0 = curvatureAt(track, 0);
  let b0 = bankingAt(track, 0);
  let h0 = surfaceHeight(track, 0, 0);
  let worstK = { d: 0, s: 0 };
  let worstB = { d: 0, s: 0 };
  let worstH = { d: 0, s: 0 };
  for (let i = 1; i <= n; i++) {
    const s = i * step;
    const k = curvatureAt(track, s);
    const b = bankingAt(track, s);
    const h = surfaceHeight(track, s, 0);
    if (abs(k - k0) > worstK.d) worstK = { d: abs(k - k0), s };
    if (abs(b - b0) > worstB.d) worstB = { d: abs(b - b0), s };
    if (abs(h - h0) > worstH.d) worstH = { d: abs(h - h0), s };
    k0 = k;
    b0 = b;
    h0 = h;
  }
  if (worstK.d > MAX_CURVATURE_STEP) {
    issues.push({
      level: "warning",
      message: `curvature jumps by ${worstK.d.toFixed(4)} 1/m (a turn without a spiral)`,
      s: worstK.s,
    });
  }
  if (worstB.d > MAX_BANKING_STEP) {
    issues.push({
      level: "error",
      message: `banking jumps by ${(worstB.d * DEG).toFixed(2)}° within ${step.toFixed(2)} m`,
      s: worstB.s,
    });
  }
  if (worstH.d > MAX_HEIGHT_STEP) {
    issues.push({
      level: "error",
      message: `the surface height steps by ${worstH.d.toFixed(2)} m`,
      s: worstH.s,
    });
  }
  // Self-crossing: the centreline must not cross itself, and the corridor just beyond each
  // edge must be nearer to this part of the track than to any other.
  const pts = Array.from({ length: n }, (_, i) => poseAt(track, i * step));
  const crossings = selfCrossings(pts);
  for (const c of crossings.slice(0, 3)) {
    issues.push({ level: "error", message: "the centreline crosses itself", s: c * step });
  }
  const road = track.def.road !== undefined;
  // On a road course the corridor runs out to each barrier.
  const reachAt = (s: number, side: number) =>
    road
      ? halfWidthAt(track, s) + barrierAt(track, s, side < 0 ? "left" : "right")
      : track.halfWidth + CORRIDOR_CLEARANCE;
  let overlap: number | undefined;
  let overlapReach = 0;
  for (let i = 0; i < n && overlap === undefined; i += 4) {
    const p = pts[i];
    if (!p) continue;
    for (const side of [-1, 1]) {
      const reach = reachAt(i * step, side);
      const x = p.x + side * reach * sin(p.heading);
      const y = p.y - side * reach * cos(p.heading);
      const q = projectToTrack(track, x, y);
      const ds = abs(wrapPositive(q.s - i * step + L / 2, L) - L / 2);
      if (ds > reach + 1 && overlap === undefined) {
        overlap = i * step;
        overlapReach = reach;
      }
    }
  }
  if (overlap !== undefined && crossings.length === 0) {
    issues.push({
      level: "error",
      message: road
        ? `the barrier ${overlapReach.toFixed(0)} m out is nearer to another part of the track`
        : `another part of the track comes within ${overlapReach.toFixed(0)} m of the edge`,
      s: overlap,
    });
  }
  if (road) issues.push(...roadShapeIssues(track, step, n));
  issues.push(...pitIssues(track));
  // Checkpoints: the whole 12-car grid must start past the last gate, so lap 1 counts.
  const cps = track.checkpoints;
  const last = cps[cps.length - 1] ?? 0;
  const gridBack = (ceil(GRID_CARS / 2) - 1) * GRID_ROW_SPACING - GRID_DISTANCE_AFTER_LINE;
  if (L - last < gridBack + 5) {
    issues.push({
      level: "error",
      message: `the last gate (${last.toFixed(0)} m) is inside the 12-car grid; move it ${(gridBack + 5 - (L - last)).toFixed(0)} m earlier`,
      s: last,
    });
  }
  const closing = built?.closing;
  const gapAfter = closing?.gapAfter ?? 0;
  if (closing && abs(closing.headingError) > 1e-6) {
    issues.push({
      level: "error",
      message: `the turns add up to ${(360 + closing.headingError).toFixed(3)}°, not 360°`,
    });
  }
  return {
    length: L,
    closes: gapAfter < 0.01,
    gapBefore: closing?.gapBefore ?? 0,
    gapAfter,
    checkpoints: cps.length,
    issues,
  };
}

/** Clearance from the garage wall to any other part of the track, m (pit lane check). */
export const PIT_CLEARANCE = 3;
/** A car on the AI racing line keeps this far from the pit wall, m (half a car and a bit). */
export const PIT_LINE_CLEARANCE = 1.5;
/** A road course's pit exit may not merge on the inside of a bend tighter than this, m. */
export const PIT_MERGE_MIN_RADIUS = 250;
/** ... within this distance of where the pit wall meets the track edge, m. */
const PIT_MERGE_WINDOW = 30;

/** Where the pit lane is, for the CLI and the map (undefined: the track has no pit lane). */
export interface PitSummary {
  readonly side: "left" | "right";
  readonly entry: number;
  readonly exit: number;
  readonly length: number;
  /** Pit-in and pit-out lines (limiter on, off), m along the lap. */
  readonly pitIn: number;
  readonly pitOut: number;
  /** Where the pit wall meets the track edge again at the exit, m along the lap. */
  readonly merge: number;
  readonly boxes: number;
  readonly speedLimit: number;
}

/** Track distance where the exit's pit wall ends (meets the track edge). */
function pitMergeS(track: Track, layout: PitLayout): number {
  for (let u = layout.exitTaper; u <= layout.length; u += 0.5) {
    const sec = pitSection(track, pitS(layout, track, u));
    if (sec && !sec.wall) return pitS(layout, track, u);
  }
  return pitS(layout, track, layout.length);
}

export function pitSummary(track: Track): PitSummary | undefined {
  const layout = pitLayout(track);
  if (!layout) return undefined;
  const { def } = layout;
  return {
    side: def.side,
    entry: def.entry,
    exit: def.exit,
    length: layout.length,
    pitIn: pitS(layout, track, layout.pitIn),
    pitOut: pitS(layout, track, layout.pitOut),
    merge: pitMergeS(track, layout),
    boxes: def.boxes,
    speedLimit: def.speedLimit,
  };
}

/**
 * Pit-lane checks (prompt 15): the data is sound (`pitProblems`: speed limit set, the boxes
 * fit between pit-in and exit), the lane and its garage wall stay clear of every other part
 * of the track (inside the venue's walls), the lane stays on its own side (it never crosses
 * the racing surface: the entry and exit only touch it where they merge), and on a road
 * course the racing line keeps clear of the pit wall and the exit does not merge on the
 * inside of a tight bend, where the line clips the apex. An oval's exit blends onto the
 * apron at the entry of turn 1 by design (the AI lanes stay on the racing surface there).
 */
export function pitIssues(track: Track): ShapeIssue[] {
  const layout = pitLayout(track);
  if (!layout) return [];
  const issues: ShapeIssue[] = pitProblems(track).map((message) => ({
    level: "error" as const,
    message,
  }));
  const L = track.length;
  let clash: { s: number; gap: number } | undefined;
  let crosses: number | undefined;
  let lineHits: number | undefined;
  const road = track.def.road !== undefined;
  for (let u = 0; u <= layout.length; u += 2) {
    const s = pitS(layout, track, u);
    const sec = pitSection(track, s);
    if (!sec) continue;
    if (sec.pavedIn < sec.edge - 1e-6 && crosses === undefined) crosses = s;
    if (road && sec.wall && lineHits === undefined) {
      const lineD = layout.sign * lineLateral(track, s, 0);
      if (lineD + PIT_LINE_CLEARANCE > sec.wallIn) lineHits = s;
    }
    // The far side of the garage wall, plus a margin, must still be nearest this part of
    // the track (not another straight or the infield's far side).
    const reach = sec.laneOut + PIT_CLEARANCE;
    const p = poseAt(track, s);
    const lateral = layout.sign * reach;
    const x = p.x + lateral * sin(p.heading);
    const y = p.y - lateral * cos(p.heading);
    const q = projectToTrack(track, x, y);
    const ds = abs(wrapPositive(q.s - s + L / 2, L) - L / 2);
    if (ds > 1 + reach * 0.5 && clash === undefined) clash = { s, gap: reach };
  }
  if (clash) {
    issues.push({
      level: "error",
      message: `the pit lane's garage wall (${clash.gap.toFixed(0)} m out) comes within ${PIT_CLEARANCE} m of another part of the track`,
      s: clash.s,
    });
  }
  if (crosses !== undefined) {
    issues.push({ level: "error", message: "the pit lane crosses the racing surface", s: crosses });
  }
  if (lineHits !== undefined) {
    issues.push({
      level: "error",
      message: `the AI racing line comes within ${PIT_LINE_CLEARANCE} m of the pit wall`,
      s: lineHits,
    });
  }
  if (!road) return issues;
  const merge = pitMergeS(track, layout);
  let tightest = Number.POSITIVE_INFINITY;
  for (let d = -PIT_MERGE_WINDOW; d <= PIT_MERGE_WINDOW; d += 1) {
    // Curvature > 0 turns left: the pit side is the inside when it points the same way.
    const k = -layout.sign * curvatureAt(track, wrapPositive(merge + d, L));
    if (k > 0) tightest = min(tightest, 1 / k);
  }
  if (tightest < PIT_MERGE_MIN_RADIUS) {
    issues.push({
      level: "warning",
      message: `the pit exit merges on the inside of a ${tightest.toFixed(0)} m bend (the racing line runs there)`,
      s: merge,
    });
  }
  return issues;
}

export interface RoadSummary {
  readonly width: readonly [number, number];
  readonly elevation: readonly [number, number];
  /** Steepest grade, rise per metre. */
  readonly maxGrade: number;
  /** Metres of kerb and of each run-off surface, both sides added. */
  readonly kerb: number;
  readonly runoff: Readonly<Record<RunoffSurface, number>>;
  /** Closest barrier to the edge and the farthest, m. */
  readonly barrier: readonly [number, number];
  /** How far the AI racing line goes beyond its allowed edge, m (0 = inside). */
  readonly lineOverrun: number;
}

/** What a road course is made of, for the report (undefined on an oval). */
export function roadSummary(track: Track): RoadSummary | undefined {
  if (!track.def.road) return undefined;
  const step = 1;
  let w = [Number.POSITIVE_INFINITY, 0];
  let e = [Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];
  let b = [Number.POSITIVE_INFINITY, 0];
  let grade = 0;
  let kerb = 0;
  const runoff: Record<RunoffSurface, number> = { grass: 0, gravel: 0, paved: 0 };
  for (let s = 0; s < track.length; s += step) {
    const width = 2 * halfWidthAt(track, s);
    const h = elevationAt(track, s);
    w = [min(w[0] ?? width, width), max(w[1] ?? width, width)];
    e = [min(e[0] ?? h, h), max(e[1] ?? h, h)];
    grade = max(grade, abs(elevationSlopeAt(track, s)));
    for (const side of ["left", "right"] as const) {
      const d = barrierAt(track, s, side);
      b = [min(b[0] ?? d, d), max(b[1] ?? d, d)];
      const at = roadSideAt(track, s, side);
      if (at) {
        if (at.kerb > 0) kerb += step;
        runoff[at.runoff] += step;
      }
    }
  }
  return {
    width: [w[0] ?? 0, w[1] ?? 0],
    elevation: [e[0] ?? 0, e[1] ?? 0],
    maxGrade: grade,
    kerb,
    runoff,
    barrier: [b[0] ?? 0, b[1] ?? 0],
    lineOverrun: lineOverrun(track),
  };
}

/** Road-course profile checks: width changes, grades and crests (see the constants). */
function roadShapeIssues(track: Track, step: number, n: number): ShapeIssue[] {
  const issues: ShapeIssue[] = [];
  let worstW = { d: 0, s: 0 };
  let worstG = { d: 0, s: 0 };
  let worstV = { d: 0, s: 0 };
  let w0 = halfWidthAt(track, 0);
  let g0 = elevationSlopeAt(track, 0);
  for (let i = 1; i <= n; i++) {
    const s = i * step;
    const w = halfWidthAt(track, s);
    const g = elevationSlopeAt(track, s);
    if (abs(w - w0) / step > worstW.d) worstW = { d: abs(w - w0) / step, s };
    if (abs(g) > worstG.d) worstG = { d: abs(g), s };
    if (abs(g - g0) / step > worstV.d) worstV = { d: abs(g - g0) / step, s };
    w0 = w;
    g0 = g;
  }
  if (worstW.d > ROAD_MAX_WIDTH_GRADE) {
    issues.push({
      level: "warning",
      message: `the width changes by ${(worstW.d * 2).toFixed(2)} m per metre (narrows too sharply)`,
      s: worstW.s,
    });
  }
  if (worstG.d > ROAD_MAX_GRADE) {
    issues.push({
      level: "error",
      message: `the road climbs or falls ${(worstG.d * 100).toFixed(1)}% (at most ${ROAD_MAX_GRADE * 100}%)`,
      s: worstG.s,
    });
  }
  if (worstV.d > 1 / ROAD_MIN_VERTICAL_RADIUS) {
    issues.push({
      level: "error",
      message: `a crest or dip of radius ${(1 / worstV.d).toFixed(0)} m (at least ${ROAD_MIN_VERTICAL_RADIUS} m)`,
      s: worstV.s,
    });
  }
  return issues;
}

/** Indices where the polyline through `pts` (closed) crosses itself. */
function selfCrossings(pts: readonly { x: number; y: number }[]): number[] {
  const n = pts.length;
  const found: number[] = [];
  const seg = (i: number) => [pts[i % n], pts[(i + 1) % n]] as const;
  // Bounding-box grid to keep this quick on long tracks.
  const cell = 40;
  const grid = new Map<string, number[]>();
  for (let i = 0; i < n; i++) {
    const [a, b] = seg(i);
    if (!a || !b) continue;
    for (let gx = floor(min(a.x, b.x) / cell); gx <= floor(max(a.x, b.x) / cell); gx++) {
      for (let gy = floor(min(a.y, b.y) / cell); gy <= floor(max(a.y, b.y) / cell); gy++) {
        const key = `${gx},${gy}`;
        const list = grid.get(key) ?? [];
        list.push(i);
        grid.set(key, list);
      }
    }
  }
  const seen = new Set<string>();
  for (const list of grid.values()) {
    for (let u = 0; u < list.length; u++) {
      for (let v = u + 1; v < list.length; v++) {
        const i = list[u] as number;
        const j = list[v] as number;
        const gap = min(abs(i - j), n - abs(i - j));
        if (gap < 3) continue;
        const key = `${min(i, j)},${max(i, j)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const [a, b] = seg(i);
        const [c, d] = seg(j);
        if (a && b && c && d && segmentsCross(a, b, c, d)) found.push(min(i, j));
      }
    }
  }
  return found.sort((a, b) => a - b);
}

type P = { readonly x: number; readonly y: number };
function segmentsCross(a: P, b: P, c: P, d: P): boolean {
  const orient = (p: P, q: P, r: P) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const d1 = orient(c, d, a);
  const d2 = orient(c, d, b);
  const d3 = orient(a, b, c);
  const d4 = orient(a, b, d);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

export interface CornerInfo {
  /** Corner number (kinks are listed with K and their own count). */
  readonly number: string;
  readonly label: string;
  readonly direction: "left" | "right";
  readonly radius: number;
  readonly angleDeg: number;
  readonly bankingDeg: number;
  /** Middle of the arc, m along the lap. */
  readonly apex: number;
  readonly arcStart: number;
  readonly arcEnd: number;
  /** Predicted corner speed per car class, m/s (Infinity = flat out). */
  readonly speeds: Readonly<Record<string, number>>;
}

/**
 * Fastest steady speed (m/s) of a car class round a turn of `radius` m banked `banking` rad
 * (positive = towards the inside), on the centreline: the physics' own grip and steering
 * limits (`availableGrip`, `gripTurnSpeed`, `steeringLimitSpeed`). Infinity when the turn is
 * taken flat out at top speed.
 */
export function predictedCornerSpeed(params: CarParams, radius: number, banking: number): number {
  const grip = availableGrip(params, abs(banking), banking > 0 ? 1 : 0, 0);
  const v = min(gripTurnSpeed(params, grip, radius), steeringLimitSpeed(params, radius));
  return v >= params.topSpeed ? Number.POSITIVE_INFINITY : v;
}

/** The car classes that race on a track: each one it has lap choices for. */
export function classesFor(data: TrackData): CarParams[] {
  const list: CarParams[] = [];
  const stock = CAR_CLASSES.stock;
  const open = CAR_CLASSES.open;
  // A track hosts SRL Stock if it has stock lap choices (the street circuit has none).
  if (stock && data.laps) list.push(stock);
  if (open && data.openLaps) list.push(open);
  return list;
}

/** The numbered corner list from the built pieces. A kink split by the line is listed once. */
export function cornerList(built: BuiltGeometry, classes: readonly CarParams[]): CornerInfo[] {
  const out: CornerInfo[] = [];
  let corner = 0;
  let kink = 0;
  const pieces = built.layout;
  pieces.forEach((p, i) => {
    if (p.piece.kind === "straight") return;
    const turn = p.piece as TurnPiece;
    const first = pieces[0];
    // The second half of a kink centred on the line was counted with the first.
    if (
      i === pieces.length - 1 &&
      turn.kind === "kink" &&
      first?.piece.kind === "kink" &&
      first.piece.direction === turn.direction
    ) {
      return;
    }
    const isKink = turn.kind === "kink";
    const number = isKink ? `K${++kink}` : `${++corner}`;
    const banking = (turn.bankingDeg * PI) / 180;
    const speeds = Object.fromEntries(
      classes.map((c) => [c.id, predictedCornerSpeed(c, turn.radius, banking)]),
    );
    const splitKink = isKink && i === 0 && pieces[pieces.length - 1]?.piece.kind === "kink";
    out.push({
      number,
      label: turn.label ?? (isKink ? "Kink" : `Turn ${corner}`),
      direction: turn.direction,
      radius: turn.radius,
      angleDeg: abs(p.angle) * DEG * (splitKink ? 2 : 1),
      bankingDeg: turn.bankingDeg,
      apex: splitKink ? 0 : (p.apex ?? (p.s0 + p.s1) / 2),
      arcStart: p.arcStart ?? p.s0,
      arcEnd: p.arcEnd ?? p.s1,
      speeds,
    });
  });
  return out;
}

/**
 * Road courses: shares of the class's full braking the bench driver tries braking with into
 * a corner (the ovals' bench brakes at `BEST_LAP_DECEL`, enough for their lifts). The plan
 * brakes at a steady rate, but turning in caps the braking (`maxTurnDecel`), so a very late
 * plan into a hairpin at the end of a long straight runs wide: the bench tries later to
 * earlier braking and keeps the best clean lap, as it does with the grip it uses.
 */
export const BENCH_ROAD_BRAKE_SHARES = [0.9, 0.8, 0.7, 0.6] as const;

export interface LapPrediction {
  readonly carClass: string;
  /** The fastest clean lap of the bench's best-lap search, s (undefined if none held). */
  readonly lapTime: number | undefined;
  /** "inside", "centre", "outside" (ovals) or "racing line" (road courses). */
  readonly lane: string | undefined;
  readonly use: number | undefined;
  /** Average speed of that lap, m/s. */
  readonly averageSpeed: number | undefined;
  readonly maxSlip: number | undefined;
}

/**
 * Predicted lap time: the handling bench's best-lap search (./track-bench.ts) on any track,
 * the "grip" plan in every lane and at every grip share, keeping the fastest lap that holds
 * its lane (no wall, at most HOLD_MAX_WIDE wide).
 */
export function predictLap(track: Track, params: CarParams): LapPrediction {
  let best: LapPrediction | undefined;
  // A road course is driven on its racing line (the lanes are an oval's).
  const lanes = track.def.road ? (["racing line"] as const) : LANES;
  const decels = track.def.road
    ? BENCH_ROAD_BRAKE_SHARES.map((share) => params.braking * share)
    : [BEST_LAP_DECEL];
  for (const lane of lanes) {
    for (const use of BEST_LAP_USES) {
      for (const decel of decels) {
        const plan = { kind: "grip", use, decel } as const;
        const setup = lane === "racing line" ? racingLineSetup(plan) : laneSetup(lane, plan, track);
        const stats = driveLaps(track, params, setup, 1);
        // A road course's clean lap stays within the track limits and off the barriers; an
        // oval's holds its lane.
        const holds =
          stats.lapTime !== undefined &&
          stats.wallStepsPerLap === 0 &&
          (track.def.road ? stats.limitStepsPerLap === 0 : stats.maxWide <= HOLD_MAX_WIDE);
        if (!holds || stats.lapTime === undefined) continue;
        if (best?.lapTime !== undefined && stats.lapTime >= best.lapTime) continue;
        best = {
          carClass: params.id,
          lapTime: stats.lapTime,
          lane,
          use,
          averageSpeed: track.length / stats.lapTime,
          maxSlip: stats.maxSlip,
        };
      }
    }
  }
  return (
    best ?? {
      carClass: params.id,
      lapTime: undefined,
      lane: undefined,
      use: undefined,
      averageSpeed: undefined,
      maxSlip: undefined,
    }
  );
}

export interface AiSummary {
  readonly carClass: string;
  readonly laps: number;
  readonly cars: number;
  readonly finished: number;
  readonly invalidLaps: number;
  readonly overtakes: number;
  readonly contactsPerCarLap: number;
  readonly spins: number;
  readonly winnerSeconds: number | undefined;
}

/** One AI race per class: 8 cars, Easy and Medium alternating, the shortest lap choice. */
export function aiSummary(data: TrackData, params: CarParams, seed = 1, track?: Track): AiSummary {
  const laps = (params.id === "open" ? data.openLaps : data.laps)?.choices[0] ?? 1;
  const stats = runRace({
    seed,
    laps,
    trackId: data.def.id,
    carClass: params.id,
    drivers: mixedField(8, seed),
    ...(track ? { track } : {}),
  });
  return {
    carClass: params.id,
    laps,
    cars: stats.results.length,
    finished: stats.results.filter((r) => r.finished).length,
    invalidLaps: stats.invalidLaps,
    overtakes: stats.overtakes,
    contactsPerCarLap: stats.contactsPerCarLap,
    spins: stats.spins.reduce((a, b) => a + b, 0),
    winnerSeconds: stats.results[0]?.totalSeconds,
  };
}

/** Re-exported for the CLI: a car sliding past the spin angle. */
export { isSpinning };

const fmt = (v: number, digits = 1) => (Number.isFinite(v) ? v.toFixed(digits) : "flat");

/** Top-down SVG map: the track ribbon, corner numbers with speeds, checkpoints and the line. */
export function trackMapSvg(
  track: Track,
  corners: readonly CornerInfo[],
  classes: readonly CarParams[],
): string {
  const step = 4;
  const hw = track.halfWidth;
  const pts: { x: number; y: number; h: number }[] = [];
  for (let s = 0; s <= track.length; s += step) {
    const p = poseAt(track, s);
    pts.push({ x: p.x, y: p.y, h: p.heading });
  }
  const side = (k: number) => pts.map((p) => [p.x + k * sin(p.h), p.y - k * cos(p.h)] as const);
  const all = [...side(hw + 30), ...side(-hw - 30)];
  const xs = all.map((p) => p[0]);
  const ys = all.map((p) => p[1]);
  const x0 = xs.reduce((a, b) => min(a, b));
  const y0 = ys.reduce((a, b) => min(a, b));
  const w = xs.reduce((a, b) => max(a, b)) - x0;
  const h = ys.reduce((a, b) => max(a, b)) - y0;
  const scale = 1000 / max(w, h);
  const X = (x: number) => ((x - x0) * scale + 20).toFixed(1);
  const Y = (y: number) => ((y0 + h - y) * scale + 20).toFixed(1);
  const path = (list: readonly (readonly [number, number])[]) =>
    `M${list.map(([x, y]) => `${X(x)},${Y(y)}`).join("L")}Z`;
  const ribbon = `<path d="${path(side(hw))} ${path(side(-hw))}" fill="#3a3f4b" fill-rule="evenodd" stroke="#1b1e24" stroke-width="1.5"/>`;
  const centre = `<path d="${path(side(0))}" fill="none" stroke="#f4f1e8" stroke-width="0.8" stroke-dasharray="4 6"/>`;
  const gates = track.checkpoints
    .map((cp, i) => {
      const p = poseAt(track, cp);
      const a = [p.x + (hw + 4) * sin(p.heading), p.y - (hw + 4) * cos(p.heading)];
      const b = [p.x - (hw + 4) * sin(p.heading), p.y + (hw + 4) * cos(p.heading)];
      const colour = i === 0 ? "#f4f1e8" : "#2bb3a3";
      return `<line x1="${X(a[0] ?? 0)}" y1="${Y(a[1] ?? 0)}" x2="${X(b[0] ?? 0)}" y2="${Y(b[1] ?? 0)}" stroke="${colour}" stroke-width="${i === 0 ? 4 : 2.5}"/><text x="${X(b[0] ?? 0)}" y="${Y(b[1] ?? 0)}" font-size="13" fill="#2bb3a3">${i === 0 ? "S/F" : `G${i}`}</text>`;
    })
    .join("");
  const labels = corners
    .map((c) => {
      const p = poseAt(track, c.apex);
      const out = c.direction === "left" ? 1 : -1;
      const d = hw + 22;
      const x = p.x + out * d * sin(p.heading);
      const y = p.y - out * d * cos(p.heading);
      const speeds = classes
        .map((k) => `${k.id} ${fmt(c.speeds[k.id] ?? Number.NaN, 0)}`)
        .join(" · ");
      return `<circle cx="${X(x)}" cy="${Y(y)}" r="13" fill="#ff5a36" stroke="#1b1e24" stroke-width="2"/><text x="${X(x)}" y="${Number(Y(y)) + 5}" font-size="14" font-weight="bold" text-anchor="middle" fill="#fff">${c.number}</text><text x="${X(x)}" y="${Number(Y(y)) + 28}" font-size="11" text-anchor="middle" fill="#1b1e24">${speeds} m/s</text>`;
    })
    .join("");
  const pit = pitMapSvg(track, X, Y);
  const width = (w * scale + 40).toFixed(0);
  const height = (h * scale + 40).toFixed(0);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="sans-serif"><rect width="100%" height="100%" fill="#cfe3b4"/>${ribbon}${pit}${centre}${gates}${labels}<text x="20" y="${Number(height) - 8}" font-size="13" fill="#1b1e24">${track.def.name} · ${(track.length / 1000).toFixed(2)} km · corner speeds on the centreline</text></svg>\n`;
}

/** The pit lane on the map: paved lane, pit wall, boxes, pit-in and pit-out lines. */
function pitMapSvg(track: Track, X: (x: number) => string, Y: (y: number) => string): string {
  const layout = pitLayout(track);
  if (!layout) return "";
  const at = (s: number, d: number): string => {
    const p = poseAt(track, s);
    const lateral = layout.sign * d;
    return `${X(p.x + lateral * sin(p.heading))},${Y(p.y - lateral * cos(p.heading))}`;
  };
  const inner: string[] = [];
  const outer: string[] = [];
  const wall: string[] = [];
  for (let u = 0; u <= layout.length; u += 2) {
    const s = pitS(layout, track, u);
    const sec = pitSection(track, s);
    if (!sec) continue;
    inner.push(at(s, sec.pavedIn));
    outer.push(at(s, sec.laneOut));
    if (sec.wall) wall.push(at(s, (sec.wallIn + sec.laneIn) / 2));
  }
  const lane = `<path d="M${inner.join("L")}L${outer.reverse().join("L")}Z" fill="#5a606c" stroke="#1b1e24" stroke-width="1"/>`;
  const wallPath = `<path d="M${wall.join("L")}" fill="none" stroke="#f4f1e8" stroke-width="2"/>`;
  const line = (u: number, colour: string) => {
    const s = pitS(layout, track, u);
    const sec = pitSection(track, s);
    if (!sec) return "";
    const [x1, y1] = at(s, sec.laneIn).split(",");
    const [x2, y2] = at(s, sec.laneOut).split(",");
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${colour}" stroke-width="2.5"/>`;
  };
  const boxes = layout.boxes
    .map((_, i) => {
      const box = pitBox(track, i);
      if (!box) return "";
      const [cx, cy] = at(box.s, layout.sign * box.lateral).split(",");
      return `<circle cx="${cx}" cy="${cy}" r="2" fill="#ffc531"/>`;
    })
    .join("");
  const sIn = pitS(layout, track, layout.pitIn);
  const [lx, ly] = at(sIn, layout.def.laneWidth + layout.def.wallGap + 30).split(",");
  const label = `<text x="${lx}" y="${ly}" font-size="12" fill="#1b1e24">PIT · ${(layout.def.speedLimit * 3.6).toFixed(0)} km/h · ${layout.def.boxes} boxes</text>`;
  return `${lane}${wallPath}${line(layout.pitIn, "#ff5a36")}${line(layout.pitOut, "#2bb3a3")}${boxes}${label}`;
}

/** Re-export for scripts that print a corner's speed. */
export const formatSpeed = fmt;

/**
 * Race lengths the lap choices aim at (tracks.md, open question #6): about 1.5, 3 and 5
 * minutes. `track check` accepts each within these bounds (minutes, at the bench's best lap;
 * a race runs a little longer).
 */
export const RACE_LENGTH_TARGETS: readonly (readonly [number, number])[] = [
  [1, 2],
  [2.3, 3.7],
  [4, 6],
];
/** A6's Easy limit (spins per AI car per race), used for the short `track check` race. */
export const CHECK_MAX_SPINS_PER_CAR = 0.25;
/** Fewest overtakes in the short `track check` race (A2 asks for 10 in a ~3-minute race). */
export const CHECK_MIN_OVERTAKES = 5;

export interface TargetResult {
  readonly id: string;
  readonly text: string;
  readonly ok: boolean;
}

/**
 * The general targets every track should meet, from its lap predictions and AI races. Each
 * track's own targets (T1–T5, O8, R1–R6) are tests next to the track; `track check` names them.
 */
export function generalTargets(
  data: TrackData,
  laps: readonly LapPrediction[],
  ai: readonly AiSummary[],
): TargetResult[] {
  const out: TargetResult[] = [];
  for (const lap of laps) {
    const choices = (lap.carClass === "open" ? data.openLaps : data.laps)?.choices ?? [];
    if (lap.lapTime === undefined) {
      out.push({ id: `clean lap (${lap.carClass})`, text: "no clean lap found", ok: false });
      continue;
    }
    const time = lap.lapTime;
    const minutes = choices.map((n) => (n * time) / 60);
    const ok = minutes.every((m, i) => {
      const [lo, hi] = RACE_LENGTH_TARGETS[i] ?? [0, Number.POSITIVE_INFINITY];
      return m >= lo && m <= hi;
    });
    out.push({
      id: `race lengths (${lap.carClass})`,
      text: `${minutes.map((m) => m.toFixed(1)).join(" / ")} min, aim ≈ 1.5 / 3 / 5`,
      ok,
    });
  }
  for (const s of ai) {
    out.push({
      id: `A1 (${s.carClass})`,
      text: `${s.finished}/${s.cars} finished, ${s.invalidLaps} invalid laps`,
      ok: s.finished === s.cars && s.invalidLaps === 0,
    });
    out.push({
      id: `A2 (${s.carClass})`,
      text: `${s.overtakes} overtakes, at least ${CHECK_MIN_OVERTAKES}`,
      ok: s.overtakes >= CHECK_MIN_OVERTAKES,
    });
    out.push({
      id: `A6 (${s.carClass})`,
      text: `${(s.spins / s.cars).toFixed(2)} spins per car, at most ${CHECK_MAX_SPINS_PER_CAR}`,
      ok: s.spins / s.cars <= CHECK_MAX_SPINS_PER_CAR,
    });
  }
  return out;
}
