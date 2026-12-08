import {
  abs,
  atan,
  atan2,
  clamp,
  cos,
  length2d,
  lerp,
  min,
  PI,
  sign,
  sin,
  TAU,
  tan,
  wrapAngle,
  wrapPositive,
} from "../math/index.js";
import type { BuiltSegment, Pose, Track, TrackDef, TrackProjection } from "./types.js";

/** Maximum gap allowed between the end of the last segment and the start, in metres. */
const CLOSURE_TOLERANCE = 0.01;

function arcCentre(start: Pose, radius: number, dir: number): { cx: number; cy: number } {
  // The centre is on the left for a left turn (dir = +1), on the right for a right turn.
  return {
    cx: start.x - dir * radius * sin(start.heading),
    cy: start.y + dir * radius * cos(start.heading),
  };
}

function poseOnSegment(seg: BuiltSegment, t: number): Pose {
  const { def, start } = seg;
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

/** Precomputes segment poses and checks that the centreline closes into a loop. */
export function buildTrack(def: TrackDef): Track {
  if (def.segments.length === 0) throw new Error(`Track ${def.id} has no segments`);
  const segments: BuiltSegment[] = [];
  let pose: Pose = def.start;
  let s = 0;
  for (const segDef of def.segments) {
    const length = segDef.kind === "straight" ? segDef.length : abs(segDef.angle) * segDef.radius;
    const dir = segDef.kind === "arc" ? sign(segDef.angle) : 0;
    const centre = segDef.kind === "arc" ? arcCentre(pose, segDef.radius, dir) : { cx: 0, cy: 0 };
    const seg: BuiltSegment = {
      def: segDef,
      s0: s,
      length,
      start: pose,
      cx: centre.cx,
      cy: centre.cy,
      a0: pose.heading - (dir * PI) / 2,
      dir,
    };
    segments.push(seg);
    pose = poseOnSegment(seg, length);
    s += length;
  }
  const gap = length2d(pose.x - def.start.x, pose.y - def.start.y);
  if (gap > CLOSURE_TOLERANCE) {
    throw new Error(`Track ${def.id} does not close: end is ${gap} m from the start`);
  }
  validateCheckpoints(def, s);
  validateBanking(def, segments);
  return { def, length: s, halfWidth: def.width / 2, segments, checkpoints: def.checkpoints };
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
 * Banking angle (radians) at distance `s`. Banking blends between neighbouring segments
 * over `bankingTransition` metres centred on each segment boundary, along an eased curve
 * (`bankingEase`), so it changes smoothly at both ends of the transition.
 */
export function bankingAt(track: Track, s: number): number {
  const sw = wrapPositive(s, track.length);
  const index = segmentIndexAt(track, sw);
  const seg = segmentAt(track, index);
  const half = track.def.bankingTransition / 2;
  const fromStart = sw - seg.s0;
  const toEnd = seg.length - fromStart;
  if (half > 0 && fromStart < half) {
    const prev = segmentAt(track, index - 1);
    return lerp(prev.def.banking, seg.def.banking, bankingEase(0.5 + fromStart / (2 * half)));
  }
  if (half > 0 && toEnd < half) {
    const next = segmentAt(track, index + 1);
    return lerp(seg.def.banking, next.def.banking, bankingEase(0.5 - toEnd / (2 * half)));
  }
  return seg.def.banking;
}

/**
 * Signed curvature (1/m) of the centreline at distance `s`: positive for a left turn,
 * negative for a right turn, 0 on a straight.
 */
export function curvatureAt(track: Track, s: number): number {
  const seg = segmentAt(track, segmentIndexAt(track, wrapPositive(s, track.length)));
  return seg.def.kind === "arc" ? seg.dir / seg.def.radius : 0;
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

/** Finds the nearest centreline point to (x, y). */
export function projectToTrack(track: Track, x: number, y: number): TrackProjection {
  let best: Candidate | undefined;
  let bestIndex = 0;
  track.segments.forEach((seg, i) => {
    const c =
      seg.def.kind === "straight"
        ? nearestOnStraight(seg, x, y)
        : nearestOnArc(seg, seg.def.radius, x, y);
    if (!best || c.distSq < best.distSq) {
      best = c;
      bestIndex = i;
    }
  });
  if (!best) throw new Error("track has no segments");
  const seg = segmentAt(track, bestIndex);
  const s = wrapPositive(seg.s0 + best.t, track.length);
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
 */

/** Height of the ground at distance `s` and lateral offset `lateral`, in metres. */
export function surfaceHeight(track: Track, s: number, lateral: number): number {
  const k = tan(bankingAt(track, s));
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
