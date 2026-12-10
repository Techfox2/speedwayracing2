/**
 * Racing line for any layout (prompt 14 part 2, docs/game-design/ai-opponents.md): a
 * minimum-curvature line inside the track edges, worked out once per track from its data
 * and cached. The AI on road courses drives relative to it (wide on the way in, the apex,
 * wide on the way out) and plans its corner speeds from its curvature. Pure and
 * deterministic: the same track always gives the same line, bit for bit.
 *
 * Method: stations every `LINE_STEP` m along the centreline, each with a lateral offset
 * kept inside the track minus `LINE_EDGE_MARGIN`. The offsets relax towards the point that
 * minimises the squared second difference of the line through its neighbours (a discrete
 * curvature), clamped to the edges; coarse to fine (every 32, 16, 8 and 4 m) so long
 * straights and long corners settle in few passes.
 */

import { availableGrip, gripTurnSpeed, steeringLimitSpeed } from "../car/physics.js";
import type { CarParams } from "../car/types.js";
import {
  abs,
  atan2,
  clamp,
  cos,
  floor,
  max,
  min,
  sin,
  wrapAngle,
  wrapPositive,
} from "../math/index.js";
import { halfWidthAt } from "../track/road.js";
import { bankingAt, poseAt } from "../track/track.js";
import type { Track } from "../track/types.js";

/** Spacing of the finest stations, m. */
export const LINE_STEP = 4;
/** The line stays this far inside the edge of the racing surface, m (the car's centre). */
export const LINE_EDGE_MARGIN = 1.6;
/** Relaxation passes at each resolution, coarse to fine. */
const LINE_PASSES: readonly (readonly [number, number])[] = [
  [32, 800],
  [16, 600],
  [8, 400],
  [4, 300],
];
/**
 * Weight of the shortest-path pull against the minimum-curvature pull (0..1). A pure
 * minimum-curvature line starts turning far before the apex, leaving no straight to brake
 * on, and this car cannot brake hard while it turns (its rear lets go, `maxTurnDecel`); the
 * shortest path turns late and sharp at the apex. A blend brakes in a straight line, turns
 * in later and still uses the whole width.
 */
export const LINE_SHORTEST_WEIGHT = 0.3;
/** Share of the way to its best place each offset moves per pass (stable below 1). */
const LINE_RELAX = 0.7;
/** Curvature is smoothed over this many stations either side (removes sampling noise). */
const CURVATURE_SMOOTHING = 2;

export interface RacingLine {
  readonly step: number;
  /** Lateral offset of the line at each station (+ = right of travel), m. */
  readonly offsets: Float64Array;
  /** Signed curvature of the line at each station (1/m, + = left). */
  readonly curvature: Float64Array;
}

const cache = new WeakMap<Track, RacingLine>();

interface Frame {
  x: number;
  y: number;
  rx: number;
  ry: number;
  limit: number;
}

function frames(track: Track, step: number): Frame[] {
  const n = max(3, floor(track.length / step + 0.5));
  const out: Frame[] = [];
  for (let i = 0; i < n; i++) {
    const s = (i * track.length) / n;
    const p = poseAt(track, s);
    out.push({
      x: p.x,
      y: p.y,
      rx: sin(p.heading),
      ry: -cos(p.heading),
      limit: max(0, halfWidthAt(track, s) - LINE_EDGE_MARGIN),
    });
  }
  return out;
}

/** Relaxes `offsets` on `f` towards minimum curvature (Gauss–Seidel, fixed order). */
function relax(f: readonly Frame[], offsets: Float64Array, passes: number): void {
  const n = f.length;
  const px = new Float64Array(n);
  const py = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const fi = f[i] as Frame;
    px[i] = fi.x + fi.rx * (offsets[i] ?? 0);
    py[i] = fi.y + fi.ry * (offsets[i] ?? 0);
  }
  for (let pass = 0; pass < passes; pass++) {
    for (let i = 0; i < n; i++) {
      const a = (i - 2 + n) % n;
      const b = (i - 1 + n) % n;
      const c = (i + 1) % n;
      const d = (i + 2) % n;
      // The point that minimises the squared second differences through i's neighbours.
      const cx = (4 * ((px[b] ?? 0) + (px[c] ?? 0)) - (px[a] ?? 0) - (px[d] ?? 0)) / 6;
      const cy = (4 * ((py[b] ?? 0) + (py[c] ?? 0)) - (py[a] ?? 0) - (py[d] ?? 0)) / 6;
      // ... and the point on the straight between its neighbours (the shortest path).
      const w = LINE_SHORTEST_WEIGHT;
      const tx = (1 - w) * cx + w * (((px[b] ?? 0) + (px[c] ?? 0)) / 2);
      const ty = (1 - w) * cy + w * (((py[b] ?? 0) + (py[c] ?? 0)) / 2);
      const fi = f[i] as Frame;
      const want = (tx - fi.x) * fi.rx + (ty - fi.y) * fi.ry;
      const o = offsets[i] ?? 0;
      const next = clamp(o + LINE_RELAX * (want - o), -fi.limit, fi.limit);
      offsets[i] = next;
      px[i] = fi.x + fi.rx * next;
      py[i] = fi.y + fi.ry * next;
    }
  }
}

/** Offsets resampled from `from` (closed, evenly spaced) onto `n` stations. */
function resample(from: Float64Array, n: number): Float64Array {
  const m = from.length;
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const u = (i * m) / n;
    const j = floor(u);
    const t = u - j;
    out[i] = (from[j % m] ?? 0) * (1 - t) + (from[(j + 1) % m] ?? 0) * t;
  }
  return out;
}

function lineCurvature(f: readonly Frame[], offsets: Float64Array, step: number): Float64Array {
  const n = f.length;
  const heading = new Float64Array(n);
  const point = (i: number) => {
    const fi = f[(i + n) % n] as Frame;
    const o = offsets[(i + n) % n] ?? 0;
    return { x: fi.x + fi.rx * o, y: fi.y + fi.ry * o };
  };
  for (let i = 0; i < n; i++) {
    const p = point(i);
    const q = point(i + 1);
    heading[i] = atan2(q.y - p.y, q.x - p.x);
  }
  const raw = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const turn = wrapAngle((heading[i] ?? 0) - (heading[(i - 1 + n) % n] ?? 0));
    raw[i] = turn / step;
  }
  const out = new Float64Array(n);
  const w = CURVATURE_SMOOTHING;
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let k = -w; k <= w; k++) sum += raw[(i + k + n) % n] ?? 0;
    out[i] = sum / (2 * w + 1);
  }
  return out;
}

/** The track's racing line (worked out on first use, then cached). */
export function racingLine(track: Track): RacingLine {
  const cached = cache.get(track);
  if (cached) return cached;
  let offsets: Float64Array | undefined;
  let finest: Frame[] = [];
  for (const [step, passes] of LINE_PASSES) {
    const f = frames(track, step);
    offsets = offsets ? resample(offsets, f.length) : new Float64Array(f.length);
    relax(f, offsets, passes);
    finest = f;
  }
  const off = offsets ?? new Float64Array(0);
  const step = track.length / finest.length;
  const line: RacingLine = { step, offsets: off, curvature: lineCurvature(finest, off, step) };
  cache.set(track, line);
  return line;
}

function sample(values: Float64Array, line: RacingLine, track: Track, s: number): number {
  const n = values.length;
  const u = wrapPositive(s, track.length) / line.step;
  const j = floor(u);
  const t = u - j;
  return (values[j % n] ?? 0) * (1 - t) + (values[(j + 1) % n] ?? 0) * t;
}

/** Lateral offset of the racing line at `s` (+ = right of travel), m. */
export function lineOffsetAt(track: Track, s: number): number {
  const line = racingLine(track);
  return sample(line.offsets, line, track, s);
}

/** Signed curvature of the racing line at `s` (1/m, + = left). */
export function lineCurvatureAt(track: Track, s: number): number {
  const line = racingLine(track);
  return sample(line.curvature, line, track, s);
}

/** Largest distance of the line from the centreline beyond the allowed edge (0 = inside). */
export function lineOverrun(track: Track): number {
  const line = racingLine(track);
  let worst = 0;
  for (let i = 0; i < line.offsets.length; i++) {
    const s = i * line.step;
    const limit = halfWidthAt(track, s) - LINE_EDGE_MARGIN;
    worst = max(worst, abs(line.offsets[i] ?? 0) - limit);
  }
  return min(worst, Number.POSITIVE_INFINITY);
}

/**
 * In a corner tight enough that the steering lock sets the speed, plan as if it were this
 * share of its radius: full lock then has some lock left to correct with (without it a car
 * at full lock that is a little off the line cannot get back on it).
 */
export const LINE_STEER_MARGIN = 0.75;
/** Below this curvature (1/m) the racing line counts as straight (radius 5 km). */
export const LINE_STRAIGHT_CURVATURE = 1 / 5000;

/**
 * Fastest speed (m/s) through the racing line at `s` on a line `rel` metres from it (+ =
 * right), times `use`: the grip the physics gives (banking either way round: it helps when
 * the turn is towards the low side and costs grip when towards the high side) or the
 * steering lock, whichever is lower. `wear` is the share of grip the tyres still have.
 * Infinity where the line is straight. The AI and the bench driver plan with it.
 */
export function lineCornerSpeed(
  track: Track,
  params: CarParams,
  s: number,
  rel: number,
  use: number,
  wear: number,
): number {
  const k = lineCurvatureAt(track, s);
  if (abs(k) < LINE_STRAIGHT_CURVATURE) return Number.POSITIVE_INFINITY;
  const radius = max(1, 1 / abs(k) + (k > 0 ? 1 : -1) * rel);
  const bank = bankingAt(track, s);
  const into = k * bank > 0 ? 1 : 0;
  const against = k * bank < 0 ? 1 : 0;
  const grip = availableGrip(params, abs(bank), into, 0, 0, 1, against) * wear;
  return (
    min(
      gripTurnSpeed(params, grip, radius),
      steeringLimitSpeed(params, radius * LINE_STEER_MARGIN),
    ) * use
  );
}

/**
 * Lateral offset from the centreline (+ = right) of a line `rel` metres from the racing
 * line at `s`, kept `LINE_EDGE_MARGIN` inside the track edges there.
 */
export function lineLateral(track: Track, s: number, rel: number): number {
  const half = halfWidthAt(track, s) - LINE_EDGE_MARGIN;
  return clamp(lineOffsetAt(track, s) + rel, -half, half);
}
