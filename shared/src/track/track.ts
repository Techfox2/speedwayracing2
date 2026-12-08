import {
  abs,
  atan2,
  clamp,
  cos,
  length2d,
  lerp,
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
 * Banking angle (radians) at distance `s`. Banking blends linearly between neighbouring
 * segments over `bankingTransition` metres centred on each segment boundary.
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
    return lerp(prev.def.banking, seg.def.banking, 0.5 + fromStart / (2 * half));
  }
  if (half > 0 && toEnd < half) {
    const next = segmentAt(track, index + 1);
    return lerp(seg.def.banking, next.def.banking, 0.5 - toEnd / (2 * half));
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

/**
 * Height of the ground at distance `s` and lateral offset `lateral` (rendering helper).
 * The inner edge of the racing surface is at height 0; banking raises the outside.
 */
export function surfaceHeight(track: Track, s: number, lateral: number): number {
  const across = clamp(lateral + track.halfWidth, 0, track.def.width);
  return across * tan(bankingAt(track, s));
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
