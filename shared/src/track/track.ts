import {
  abs,
  atan,
  atan2,
  ceil,
  clamp,
  cos,
  floor,
  length2d,
  lerp,
  max,
  min,
  PI,
  sign,
  sin,
  sqrt,
  TAU,
  tan,
  wrapAngle,
  wrapPositive,
} from "../math/index.js";
import { pitProblems } from "./pit.js";
import { elevationAt, roadProblems } from "./road.js";
import type {
  BuiltSegment,
  Pose,
  Track,
  TrackDef,
  TrackProjection,
  TrackSegmentDef,
} from "./types.js";

/** Maximum gap allowed between the end of the last segment and the start, in metres. */
const CLOSURE_TOLERANCE = 0.01;
/** A projection this close before the end of the lap is on the start/finish line, m. */
const LINE_SNAP = 1e-6;
/** Largest spacing of the precomputed poses along a spiral, m. */
const SPIRAL_SAMPLE_STEP = 1;
/** The nearest-point search on a spiral first checks every this many samples. */
const SPIRAL_COARSE_STRIDE = 8;
/** Newton steps that refine the nearest point on a spiral from the nearest sample. */
const SPIRAL_NEWTON_STEPS = 2;
/** Added to a spiral's bounding circle, m (covers the chord between samples). */
const SPIRAL_BOUND_MARGIN = 0.05;
/**
 * Three-point Gauss–Legendre rule on [0, 1]: integrates the spiral's position between
 * samples (error far below a micrometre over a 1 m step).
 */
const GAUSS_NODES = [0.5 - sqrt(0.15), 0.5, 0.5 + sqrt(0.15)] as const;
const GAUSS_WEIGHTS = [5 / 18, 8 / 18, 5 / 18] as const;

/** Signed curvature of a straight or arc definition (1/m, positive = left). */
function defCurvature(def: TrackSegmentDef): number {
  return def.kind === "arc" ? sign(def.angle) / def.radius : 0;
}

function defBanking(def: TrackSegmentDef): number {
  return def.kind === "spiral" ? 0 : def.banking;
}

/** Heading of a spiral `t` metres from its start (curvature linear from k0 to k1). */
function spiralHeading(heading0: number, k0: number, k1: number, length: number, t: number) {
  return heading0 + k0 * t + ((k1 - k0) * t * t) / (2 * length);
}

/** Position on a spiral at `t1`, integrated from the known point `from` at `t0`. */
function spiralAdvance(
  from: { readonly x: number; readonly y: number },
  heading0: number,
  k0: number,
  k1: number,
  length: number,
  t0: number,
  t1: number,
): { x: number; y: number } {
  const span = t1 - t0;
  let x = from.x;
  let y = from.y;
  for (let j = 0; j < GAUSS_NODES.length; j++) {
    const h = spiralHeading(heading0, k0, k1, length, t0 + (GAUSS_NODES[j] ?? 0) * span);
    const w = (GAUSS_WEIGHTS[j] ?? 0) * span;
    x += w * cos(h);
    y += w * sin(h);
  }
  return { x, y };
}

function arcCentre(start: Pose, radius: number, dir: number): { cx: number; cy: number } {
  // The centre is on the left for a left turn (dir = +1), on the right for a right turn.
  return {
    cx: start.x - dir * radius * sin(start.heading),
    cy: start.y + dir * radius * cos(start.heading),
  };
}

function poseOnSegment(seg: BuiltSegment, t: number): Pose {
  const { def, start } = seg;
  if (def.kind === "spiral") {
    const n = seg.samples.length - 1;
    const i = clamp(floor(t / seg.sampleStep), 0, n - 1);
    const from = seg.samples[i] ?? start;
    const p = spiralAdvance(from, start.heading, seg.k0, seg.k1, seg.length, i * seg.sampleStep, t);
    return {
      x: p.x,
      y: p.y,
      heading: wrapAngle(spiralHeading(start.heading, seg.k0, seg.k1, seg.length, t)),
    };
  }
  if (def.kind === "straight") {
    return {
      x: start.x + t * cos(start.heading),
      y: start.y + t * sin(start.heading),
      heading: start.heading,
    };
  }
  const turned = (seg.dir * t) / def.radius;
  const phi = seg.a0 + turned;
  return {
    x: seg.cx + def.radius * cos(phi),
    y: seg.cy + def.radius * sin(phi),
    heading: wrapAngle(start.heading + turned),
  };
}

/** Fewest checkpoints a track may have: the line plus at least one gate on the way round. */
const MIN_CHECKPOINTS = 2;

function validateCheckpoints(def: TrackDef, length: number): void {
  const cps = def.checkpoints;
  if (cps.length < MIN_CHECKPOINTS || cps[0] !== 0) {
    throw new Error(`Track ${def.id}: checkpoints must start with 0 and have a gate after it`);
  }
  for (let i = 1; i < cps.length; i++) {
    const cp = cps[i] ?? 0;
    const before = cps[i - 1] ?? 0;
    if (!(cp > before && cp < length)) {
      throw new Error(
        `Track ${def.id}: checkpoint ${i} (${cp} m) is out of order or off the track`,
      );
    }
  }
}

function validateSpirals(def: TrackDef): void {
  const n = def.segments.length;
  def.segments.forEach((seg, i) => {
    if (seg.kind !== "spiral") return;
    const prev = def.segments[wrapPositive(i - 1, n)];
    const next = def.segments[wrapPositive(i + 1, n)];
    if (!(seg.length > 0) || prev?.kind === "spiral" || next?.kind === "spiral") {
      throw new Error(
        `Track ${def.id}: spiral ${i} must have a positive length and a straight or arc on each side`,
      );
    }
  });
}

function validateBanking(def: TrackDef, segments: readonly BuiltSegment[]): void {
  if (!(def.bankingTransition >= 0 && def.apronWidth > 0)) {
    throw new Error(`Track ${def.id}: bankingTransition must be ≥ 0 and apronWidth > 0`);
  }
  // Each transition reaches half its length into both segments, so two transitions must
  // not overlap inside one segment.
  for (const seg of segments) {
    if (seg.length < def.bankingTransition) {
      throw new Error(
        `Track ${def.id}: a ${seg.length.toFixed(1)} m segment is shorter than the ${def.bankingTransition} m banking transition`,
      );
    }
  }
}

/** Poses every ~SPIRAL_SAMPLE_STEP metres along a spiral, and a circle containing them. */
function spiralSamples(start: Pose, k0: number, k1: number, length: number) {
  const n = max(1, ceil(length / SPIRAL_SAMPLE_STEP));
  const step = length / n;
  const samples: Pose[] = [start];
  for (let i = 1; i <= n; i++) {
    const prev = samples[i - 1] ?? start;
    const p = spiralAdvance(prev, start.heading, k0, k1, length, (i - 1) * step, i * step);
    const heading = wrapAngle(spiralHeading(start.heading, k0, k1, length, i * step));
    samples.push({ x: p.x, y: p.y, heading });
  }
  let x0 = start.x;
  let x1 = start.x;
  let y0 = start.y;
  let y1 = start.y;
  for (const p of samples) {
    x0 = min(x0, p.x);
    x1 = max(x1, p.x);
    y0 = min(y0, p.y);
    y1 = max(y1, p.y);
  }
  const bx = (x0 + x1) / 2;
  const by = (y0 + y1) / 2;
  let radius = 0;
  for (const p of samples) radius = max(radius, length2d(p.x - bx, p.y - by));
  return { samples, step, bx, by, radius: radius + SPIRAL_BOUND_MARGIN };
}

/**
 * Lays out the first `count` segments of a closed segment list from `start` (a spiral takes
 * the curvature and banking of its neighbours in the list, wrapping round): the built
 * segments, the pose where the last one ends and the distance covered. `buildTrack` lays out
 * all of them; track layouts use a part of the list to work out a closing length.
 */
export function traceSegments(
  start: Pose,
  list: readonly TrackSegmentDef[],
  count = list.length,
): { readonly segments: BuiltSegment[]; readonly end: Pose; readonly length: number } {
  const total = list.length;
  const segments: BuiltSegment[] = [];
  let pose: Pose = start;
  let s = 0;
  list.slice(0, count).forEach((segDef, index) => {
    const prev = list[wrapPositive(index - 1, total)] ?? segDef;
    const next = list[wrapPositive(index + 1, total)] ?? segDef;
    const spiral = segDef.kind === "spiral";
    const length = segDef.kind === "arc" ? abs(segDef.angle) * segDef.radius : segDef.length;
    const dir = segDef.kind === "arc" ? sign(segDef.angle) : 0;
    const centre = segDef.kind === "arc" ? arcCentre(pose, segDef.radius, dir) : { cx: 0, cy: 0 };
    const k0 = spiral ? defCurvature(prev) : defCurvature(segDef);
    const k1 = spiral ? defCurvature(next) : defCurvature(segDef);
    const bounds = spiral
      ? spiralSamples(pose, k0, k1, length)
      : { samples: [], step: 0, bx: 0, by: 0, radius: 0 };
    const seg: BuiltSegment = {
      def: segDef,
      s0: s,
      length,
      start: pose,
      k0,
      k1,
      bank0: spiral ? defBanking(prev) : defBanking(segDef),
      bank1: spiral ? defBanking(next) : defBanking(segDef),
      samples: bounds.samples,
      sampleStep: bounds.step,
      boundX: bounds.bx,
      boundY: bounds.by,
      boundRadius: bounds.radius,
      cx: centre.cx,
      cy: centre.cy,
      a0: pose.heading - (dir * PI) / 2,
      dir,
    };
    segments.push(seg);
    pose = spiral
      ? (bounds.samples[bounds.samples.length - 1] ?? pose)
      : poseOnSegment(seg, length);
    s += length;
  });
  return { segments, end: pose, length: s };
}

/** Precomputes segment poses and checks that the centreline closes into a loop. */
export function buildTrack(def: TrackDef): Track {
  const count = def.segments.length;
  if (count === 0) throw new Error(`Track ${def.id} has no segments`);
  validateSpirals(def);
  const { segments, end: pose, length: s } = traceSegments(def.start, def.segments);
  const gap = length2d(pose.x - def.start.x, pose.y - def.start.y);
  if (gap > CLOSURE_TOLERANCE) {
    throw new Error(`Track ${def.id} does not close: end is ${gap} m from the start`);
  }
  validateCheckpoints(def, s);
  validateBanking(def, segments);
  if (def.tyreWear !== undefined && !(def.tyreWear >= 0 && def.tyreWear < Infinity)) {
    throw new Error(`Track ${def.id}: tyreWear must be a finite number ≥ 0`);
  }
  if (def.road) {
    const problems = roadProblems(def.road, s);
    if (problems.length > 0) throw new Error(`Track ${def.id}: ${problems.join("; ")}`);
  }
  const track: Track = {
    def,
    length: s,
    halfWidth: def.width / 2,
    segments,
    checkpoints: def.checkpoints,
  };
  if (def.pit) {
    const problems = pitProblems(track);
    if (problems.length > 0) throw new Error(`Track ${def.id}: ${problems.join("; ")}`);
  }
  return track;
}

function segmentIndexAt(track: Track, s: number): number {
  const { segments } = track;
  for (let i = segments.length - 1; i > 0; i--) {
    const seg = segments[i];
    if (seg && s >= seg.s0) return i;
  }
  return 0;
}

function segmentAt(track: Track, index: number): BuiltSegment {
  const n = track.segments.length;
  const seg = track.segments[wrapPositive(index, n)];
  if (!seg) throw new Error("segment index out of range");
  return seg;
}

/** Centreline pose at distance `s` along the track (wraps around). */
export function poseAt(track: Track, s: number): Pose {
  const sw = wrapPositive(s, track.length);
  const seg = segmentAt(track, segmentIndexAt(track, sw));
  return poseOnSegment(seg, sw - seg.s0);
}

/**
 * Eased blend factor for `t` in 0..1 ("smootherstep"): starts and ends with zero slope and
 * zero curvature, so the banking (and the height of every point on the surface) changes
 * without a kink at either end of a transition.
 */
export function bankingEase(t: number): number {
  const x = clamp(t, 0, 1);
  return x * x * x * (x * (6 * x - 15) + 10);
}

/**
 * Banking angle (radians) at distance `s`. On a spiral the banking blends from the segment
 * before to the segment after along an eased curve (`bankingEase`) over the spiral's whole
 * length, so it is full where the curvature is full. Where a straight and an arc meet
 * without a spiral, it blends over `bankingTransition` metres centred on the boundary,
 * along the same curve. Either way it changes smoothly at both ends.
 */
export function bankingAt(track: Track, s: number): number {
  const sw = wrapPositive(s, track.length);
  const index = segmentIndexAt(track, sw);
  const seg = segmentAt(track, index);
  const fromStart = sw - seg.s0;
  if (seg.def.kind === "spiral") {
    return lerp(seg.bank0, seg.bank1, bankingEase(fromStart / seg.length));
  }
  const half = track.def.bankingTransition / 2;
  const toEnd = seg.length - fromStart;
  const prev = segmentAt(track, index - 1);
  const next = segmentAt(track, index + 1);
  if (half > 0 && fromStart < half && prev.def.kind !== "spiral") {
    return lerp(prev.bank1, seg.bank0, bankingEase(0.5 + fromStart / (2 * half)));
  }
  if (half > 0 && toEnd < half && next.def.kind !== "spiral") {
    return lerp(seg.bank1, next.bank0, bankingEase(0.5 - toEnd / (2 * half)));
  }
  return seg.bank0;
}

/**
 * Signed curvature (1/m) of the centreline at distance `s`: positive for a left turn,
 * negative for a right turn, exactly 0 on a straight. Constant on an arc; on a spiral it
 * changes linearly from one end to the other.
 */
export function curvatureAt(track: Track, s: number): number {
  const sw = wrapPositive(s, track.length);
  const seg = segmentAt(track, segmentIndexAt(track, sw));
  if (seg.k0 === seg.k1) return seg.k0;
  return seg.k0 + (seg.k1 - seg.k0) * ((sw - seg.s0) / seg.length);
}

interface Candidate {
  readonly distSq: number;
  readonly t: number;
  readonly lateral: number;
}

function nearestOnStraight(seg: BuiltSegment, x: number, y: number): Candidate {
  const h = seg.start.heading;
  const dx = x - seg.start.x;
  const dy = y - seg.start.y;
  const t = clamp(dx * cos(h) + dy * sin(h), 0, seg.length);
  const px = dx - t * cos(h);
  const py = dy - t * sin(h);
  // Right of travel direction is (sin h, -cos h).
  return { distSq: px * px + py * py, t, lateral: px * sin(h) - py * cos(h) };
}

function nearestOnArc(seg: BuiltSegment, radius: number, x: number, y: number): Candidate {
  const dx = x - seg.cx;
  const dy = y - seg.cy;
  const r = length2d(dx, dy);
  const travelled = wrapPositive(seg.dir * (atan2(dy, dx) - seg.a0), TAU);
  const span = seg.length / radius;
  if (travelled <= span) {
    const off = r - radius;
    // For a left turn the centre is on the left, so moving away from it is moving right.
    return { distSq: off * off, t: travelled * radius, lateral: off * seg.dir };
  }
  // Outside the arc's angular range: the nearest point is one of the two ends.
  const t = travelled - span < TAU - travelled ? seg.length : 0;
  const end = poseOnSegment(seg, t);
  const ex = x - end.x;
  const ey = y - end.y;
  return {
    distSq: ex * ex + ey * ey,
    t,
    lateral: ex * sin(end.heading) - ey * cos(end.heading),
  };
}

function nearestOnSpiral(seg: BuiltSegment, x: number, y: number): Candidate {
  const { samples, sampleStep } = seg;
  const n = samples.length - 1;
  const distSq = (i: number) => {
    const p = samples[i] ?? seg.start;
    return (x - p.x) * (x - p.x) + (y - p.y) * (y - p.y);
  };
  // Nearest sample: a coarse pass, then every sample around the coarse winner.
  let bestI = 0;
  let bestD = distSq(0);
  for (let i = SPIRAL_COARSE_STRIDE; i < n + SPIRAL_COARSE_STRIDE; i += SPIRAL_COARSE_STRIDE) {
    const j = min(i, n);
    const d = distSq(j);
    if (d < bestD) {
      bestD = d;
      bestI = j;
    }
  }
  const lo = max(0, bestI - SPIRAL_COARSE_STRIDE);
  const hi = min(n, bestI + SPIRAL_COARSE_STRIDE);
  for (let i = lo; i <= hi; i++) {
    const d = distSq(i);
    if (d < bestD) {
      bestD = d;
      bestI = i;
    }
  }
  // Newton on g(t) = (P - c(t)) · T(t), whose root is the foot of the perpendicular;
  // g'(t) = -1 + k(t) (P - c(t)) · N(t), with N the left normal.
  let t = bestI * sampleStep;
  for (let k = 0; k < SPIRAL_NEWTON_STEPS; k++) {
    const c = poseOnSegment(seg, t);
    const dx = x - c.x;
    const dy = y - c.y;
    const g = dx * cos(c.heading) + dy * sin(c.heading);
    const curvature = seg.k0 + (seg.k1 - seg.k0) * (t / seg.length);
    const slope = -1 + curvature * (-dx * sin(c.heading) + dy * cos(c.heading));
    if (!(slope < 0)) break;
    t = clamp(t - g / slope, 0, seg.length);
  }
  const c = poseOnSegment(seg, t);
  const dx = x - c.x;
  const dy = y - c.y;
  return { distSq: dx * dx + dy * dy, t, lateral: dx * sin(c.heading) - dy * cos(c.heading) };
}

function nearestOnSegment(seg: BuiltSegment, x: number, y: number): Candidate {
  const { def } = seg;
  if (def.kind === "straight") return nearestOnStraight(seg, x, y);
  if (def.kind === "arc") return nearestOnArc(seg, def.radius, x, y);
  return nearestOnSpiral(seg, x, y);
}

/**
 * Finds the nearest centreline point to (x, y). Straights and arcs are checked first;
 * a spiral is then skipped when its bounding circle is further away than the best so far.
 */
export function projectToTrack(track: Track, x: number, y: number): TrackProjection {
  let best: Candidate | undefined;
  let bestIndex = 0;
  const consider = (seg: BuiltSegment, i: number) => {
    const c = nearestOnSegment(seg, x, y);
    if (!best || c.distSq < best.distSq) {
      best = c;
      bestIndex = i;
    }
  };
  track.segments.forEach((seg, i) => {
    if (seg.def.kind !== "spiral") consider(seg, i);
  });
  track.segments.forEach((seg, i) => {
    if (seg.def.kind !== "spiral") return;
    const gap = length2d(x - seg.boundX, y - seg.boundY) - seg.boundRadius;
    if (best && gap > 0 && gap * gap > best.distSq) return;
    consider(seg, i);
  });
  if (!best) throw new Error("track has no segments");
  const seg = segmentAt(track, bestIndex);
  const along = wrapPositive(seg.s0 + best.t, track.length);
  // The last segment ends on the start only to rounding: a point on the line is at 0.
  const s = track.length - along < LINE_SNAP ? 0 : along;
  return {
    s,
    lateral: best.lateral,
    heading: poseOnSegment(seg, best.t).heading,
    segmentIndex: bestIndex,
  };
}

/** Distance along the track of the nearest centreline point to (x, y). */
export function distanceAlongTrack(track: Track, x: number, y: number): number {
  return projectToTrack(track, x, y).s;
}

/** True if (x, y) is on the racing surface. */
export function isOnTrack(track: Track, x: number, y: number): boolean {
  return abs(projectToTrack(track, x, y).lateral) <= track.halfWidth;
}

/*
 * The ground surface: one function for physics, rendering and the car's pose.
 *
 * Across the track (u = metres from the inner edge of the racing surface, k = tan(banking)):
 *   - racing surface, 0 ≤ u ≤ width: a plane at the banking angle, h = D + u·k;
 *   - apron, -apronWidth < u < 0: a curve whose slope grows from 0 at the apron's inner
 *     edge to k at the racing surface, h = k·(u + apronWidth)² / (2·apronWidth);
 *   - infield, u ≤ -apronWidth: flat at height 0;
 *   - beyond the outer edge (behind the wall): flat at the top of the racing surface.
 * D = k·apronWidth/2 lifts the racing surface so the pieces meet with no step in height or
 * slope. Along the track, k follows the eased `bankingAt`. The result is continuous in
 * height and slope everywhere a car can drive (no step at the inner edge, no kink at the
 * ends of a banking transition).
 *
 * A road course (`TrackDef.road`, prompt 14 part 2) has no apron: the cross-section is one
 * plane through the centreline at the banking angle (either way: a right turn's banking has
 * a negative roll), over the racing surface, the kerbs and the run-off, lifted by the
 * centreline's elevation (./road.ts), h = elevation(s) + lateral·tan(banking). Elevation and
 * banking both ease along the track, so the height and both slopes stay continuous.
 */

/** Height of the ground at distance `s` and lateral offset `lateral`, in metres. */
export function surfaceHeight(track: Track, s: number, lateral: number): number {
  const k = tan(bankingAt(track, s));
  if (track.def.road) return elevationAt(track, s) + lateral * k;
  const apron = track.def.apronWidth;
  const u = min(lateral + track.halfWidth, track.def.width);
  if (u >= 0) return (k * apron) / 2 + u * k;
  if (u <= -apron) return 0;
  const a = u + apron;
  return (k * a * a) / (2 * apron);
}

/**
 * Sideways slope of the ground at (s, lateral) as an angle, radians, positive when the
 * ground rises to the right of the direction of travel. Equals the banking on the racing
 * surface and fades smoothly to 0 across the apron.
 */
export function surfaceBankAt(track: Track, s: number, lateral: number): number {
  if (track.def.road) return bankingAt(track, s);
  const u = lateral + track.halfWidth;
  if (u > track.def.width) return 0;
  const banking = bankingAt(track, s);
  if (u >= 0) return banking;
  const apron = track.def.apronWidth;
  if (u <= -apron) return 0;
  return atan(tan(banking) * ((u + apron) / apron));
}

/** Height, roll and pitch of a car resting on the ground (see `surfacePose`). */
export interface SurfacePose {
  /** Mean height of the four wheel contact points, m. */
  readonly height: number;
  /** Roll, radians: positive when the car's right side is higher than its left. */
  readonly roll: number;
  /** Pitch, radians: positive when the nose is higher than the tail. */
  readonly pitch: number;
}

/**
 * Pose of a car at (x, y) with `heading`, resting on the ground with its wheels at
 * ±`halfWheelbase` along and ±`halfTrack` across the car. Samples `surfaceHeight` under
 * each wheel, so roll and pitch follow the real surface (banking, transitions, apron).
 */
export function surfacePose(
  track: Track,
  x: number,
  y: number,
  heading: number,
  halfTrack: number,
  halfWheelbase: number,
): SurfacePose {
  const fx = cos(heading);
  const fy = sin(heading);
  // Right of the car is (sin h, -cos h).
  const wheel = (along: number, right: number): number => {
    const px = x + along * fx + right * fy;
    const py = y + along * fy - right * fx;
    const p = projectToTrack(track, px, py);
    return surfaceHeight(track, p.s, p.lateral);
  };
  const frontLeft = wheel(halfWheelbase, -halfTrack);
  const frontRight = wheel(halfWheelbase, halfTrack);
  const rearLeft = wheel(-halfWheelbase, -halfTrack);
  const rearRight = wheel(-halfWheelbase, halfTrack);
  const right = (frontRight + rearRight) / 2;
  const left = (frontLeft + rearLeft) / 2;
  const front = (frontLeft + frontRight) / 2;
  const rear = (rearLeft + rearRight) / 2;
  return {
    height: (front + rear) / 2,
    roll: atan2(right - left, 2 * halfTrack),
    pitch: atan2(front - rear, 2 * halfWheelbase),
  };
}

/**
 * Detects crossing the start/finish line (distance 0) between two consecutive positions.
 * Returns 1 for a forward crossing, -1 for a backward crossing, 0 otherwise.
 * Assumes the car moves less than half a lap between the two positions.
 */
export function startLineCrossing(track: Track, prevS: number, nextS: number): -1 | 0 | 1 {
  const delta = nextS - prevS;
  if (delta < -track.length / 2) return 1;
  if (delta > track.length / 2) return -1;
  return 0;
}
