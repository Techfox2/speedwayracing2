/**
 * Road-course features of a track (prompt 14 part 2): width that changes along the track,
 * elevation, kerbs, run-off (grass, gravel or paved) and barriers on both sides. A track
 * without `TrackDef.road` (the ovals) never reaches this code, so its data and the
 * simulation stay exactly as before.
 *
 * Everything here is a pure function of the track data and a distance `s` along the
 * centreline (and a lateral offset), so the physics, the AI, the lap rules, the mesh and
 * the tools all read the same numbers.
 */
import { abs, ceil, clamp, lerp, max, min, wrapPositive } from "../math/index.js";
import type { RoadDef, RoadKnot, RoadSide, RoadSpan, RunoffSurface, Track } from "./types.js";

/**
 * Eased blend (smootherstep): zero slope and zero curvature at both ends, so a width,
 * height or barrier change has no kink in it.
 */
function ease(t: number): number {
  const x = clamp(t, 0, 1);
  return x * x * x * (x * (6 * x - 15) + 10);
}

/** Derivative of `ease` with respect to t. */
function easeSlope(t: number): number {
  if (t <= 0 || t >= 1) return 0;
  return 30 * t * t * (1 - t) * (1 - t);
}

/** Forward distance from a to b round a loop of `length`, in [0, length). */
function ahead(a: number, b: number, length: number): number {
  return wrapPositive(b - a, length);
}

/**
 * The two knots around `s` in a closed list sorted by `s` (the last wraps to the first),
 * and where `s` sits between them (0..1), plus the gap between them, m.
 */
function bracket(
  knots: readonly RoadKnot[],
  s: number,
  length: number,
): { a: RoadKnot; b: RoadKnot; t: number; gap: number } | undefined {
  const n = knots.length;
  if (n === 0) return undefined;
  const first = knots[0] as RoadKnot;
  if (n === 1) return { a: first, b: first, t: 0, gap: length };
  let i = n - 1;
  for (let k = 0; k < n; k++) {
    if ((knots[k] as RoadKnot).s <= s) i = k;
    else break;
  }
  // Before the first knot, s sits between the last knot and the first (round the line).
  const a = knots[i] as RoadKnot;
  const b = knots[(i + 1) % n] as RoadKnot;
  const gap = ahead(a.s, b.s, length) || length;
  return { a, b, t: ahead(a.s, s, length) / gap, gap };
}

/** Value of a knot list at `s`: eased from one knot to the next (wrapping round the lap). */
export function knotValue(
  knots: readonly RoadKnot[],
  s: number,
  length: number,
  fallback: number,
): number {
  const k = bracket(knots, wrapPositive(s, length), length);
  if (!k) return fallback;
  return lerp(k.a.value, k.b.value, ease(k.t));
}

/** Slope of a knot list at `s` (value per metre). */
export function knotSlope(knots: readonly RoadKnot[], s: number, length: number): number {
  const k = bracket(knots, wrapPositive(s, length), length);
  if (!k || k.a === k.b) return 0;
  return ((k.b.value - k.a.value) * easeSlope(k.t)) / k.gap;
}

/** The track's road data, or undefined for an oval. */
export function roadOf(track: Track): RoadDef | undefined {
  return track.def.road;
}

/** Racing-surface width at `s`, m (constant `def.width` on a track without road data). */
export function widthAt(track: Track, s: number): number {
  const road = track.def.road;
  if (!road) return track.def.width;
  return knotValue(road.widths, s, track.length, track.def.width);
}

/** Half the racing-surface width at `s`, m. */
export function halfWidthAt(track: Track, s: number): number {
  return track.def.road ? widthAt(track, s) / 2 : track.halfWidth;
}

/** Height of the centreline at `s`, m (0 on a track without elevation). */
export function elevationAt(track: Track, s: number): number {
  const road = track.def.road;
  if (!road) return 0;
  return knotValue(road.elevation, s, track.length, 0);
}

/** Slope of the centreline at `s` (rise per metre along the track; + = uphill). */
export function elevationSlopeAt(track: Track, s: number): number {
  const road = track.def.road;
  if (!road) return 0;
  return knotSlope(road.elevation, s, track.length);
}

/** Index of the span that holds `s`. */
function spanIndex(spans: readonly RoadSpan[], s: number): number {
  let i = spans.length - 1;
  for (let k = 0; k < spans.length; k++) {
    if ((spans[k] as RoadSpan).s0 <= s) i = k;
    else break;
  }
  // Before the first span's start: the last span runs on round the line.
  return (spans[0] as RoadSpan).s0 > s ? spans.length - 1 : i;
}

export type Side = "left" | "right";

/** The road side settings (kerb, run-off surface, barrier) in force at `s`. */
export function roadSideAt(track: Track, s: number, side: Side): RoadSide | undefined {
  const road = track.def.road;
  if (!road || road.spans.length === 0) return undefined;
  const span = road.spans[spanIndex(road.spans, wrapPositive(s, track.length))] as RoadSpan;
  return span[side];
}

/** Kerb width on `side` at `s`, m (0 = no kerb). */
export function kerbAt(track: Track, s: number, side: Side): number {
  return roadSideAt(track, s, side)?.kerb ?? 0;
}

/**
 * Distance from the edge of the racing surface to the barrier face on `side` at `s`, m.
 * Where two spans meet, it eases from one to the other over `barrierBlend` metres centred
 * on the boundary, so a barrier never has a step in it. Infinity on a track without road
 * data (an oval has only its outer wall, at the edge, handled by the physics directly).
 */
export function barrierAt(track: Track, s: number, side: Side): number {
  const road = track.def.road;
  if (!road || road.spans.length === 0) return Number.POSITIVE_INFINITY;
  const spans = road.spans;
  const n = spans.length;
  const sw = wrapPositive(s, track.length);
  const i = spanIndex(spans, sw);
  const span = spans[i] as RoadSpan;
  const value = span[side].barrier;
  const half = road.barrierBlend / 2;
  if (half <= 0 || n === 1) return value;
  const next = spans[(i + 1) % n] as RoadSpan;
  const sinceStart = ahead(span.s0, sw, track.length);
  const toEnd = ahead(sw, next.s0, track.length) || track.length;
  const prev = spans[(i - 1 + n) % n] as RoadSpan;
  if (sinceStart < half) {
    return lerp(prev[side].barrier, value, ease(0.5 + sinceStart / (2 * half)));
  }
  if (toEnd < half) return lerp(value, next[side].barrier, ease(0.5 - toEnd / (2 * half)));
  return value;
}

/** Lateral offset of the barrier face on `side` at `s` (negative on the left), m. */
export function barrierLateral(track: Track, s: number, side: Side): number {
  const d = halfWidthAt(track, s) + barrierAt(track, s, side);
  return side === "left" ? -d : d;
}

/** The start/finish gantry's legs stand this far behind each barrier face, m. */
export const START_GANTRY_CLEARANCE = 1;

/**
 * Where the legs of a road course's start/finish gantry stand: metres from the centreline
 * to the left and right legs at the line, behind each barrier (rounded up to 0.5 m). The
 * model build makes one gantry per span (`gantry_road_lL_rR`) and the client places it, so
 * the gantry always clears the barriers. Undefined on an oval (its gantry is per width).
 */
export function startGantrySpan(track: Track): { left: number; right: number } | undefined {
  if (!track.def.road) return undefined;
  const leg = (side: Side) =>
    ceil((halfWidthAt(track, 0) + barrierAt(track, 0, side) + START_GANTRY_CLEARANCE) * 2) / 2;
  return { left: leg("left"), right: leg("right") };
}

// --- Surfaces --------------------------------------------------------------------------

/**
 * How each surface beside the racing surface drives, as shares of the car's grass values
 * (`CarParams.offTrackGripFactor`, `offTrackDrag`, `offTrackSpeedDrag`): 0 = like the
 * track, 1 = like grass. A kerb grips a little less than the track and drags a little
 * (it is ridged); gravel grips less than grass and drags several times as hard, so a car
 * that runs into it slows hard. Paved run-off drives like the track.
 *
 * Gravel's share keeps its standstill drag (`GRAVEL_DRAG_SHARE × offTrackDrag`, 9 m/s²) below
 * every car's full-throttle acceleration (12 m/s² for SRL Stock), so a car that stops in the
 * gravel can crawl out (about 35 km/h); prompt 14 part 4 lowered it from 4, which beached a
 * stopped car for good.
 */
export const KERB_GRIP_SHARE = 0.3;
export const KERB_DRAG_SHARE = 0.15;
export const GRAVEL_GRIP_SHARE = 1.2;
export const GRAVEL_DRAG_SHARE = 2.25;
export const GRASS_GRIP_SHARE = 1;
export const GRASS_DRAG_SHARE = 1;

const RUNOFF_SHARES: Readonly<Record<RunoffSurface, { grip: number; drag: number }>> = {
  grass: { grip: GRASS_GRIP_SHARE, drag: GRASS_DRAG_SHARE },
  gravel: { grip: GRAVEL_GRIP_SHARE, drag: GRAVEL_DRAG_SHARE },
  paved: { grip: 0, drag: 0 },
};

/** Surface under a point: the racing surface, a kerb or the side's run-off. */
export type RoadSurface = "track" | "kerb" | RunoffSurface;

/** Surface at lateral offset `lateral` at `s`. */
export function roadSurfaceAt(track: Track, s: number, lateral: number): RoadSurface {
  const hw = halfWidthAt(track, s);
  const off = abs(lateral) - hw;
  if (off <= 0) return "track";
  const side = roadSideAt(track, s, lateral < 0 ? "left" : "right");
  if (!side) return "grass";
  if (off <= side.kerb) return "kerb";
  return side.runoff;
}

/** What the ground under a car does to it: shares of its grass grip loss and drag. */
export interface RoadContact {
  /** Grip share (0 = track grip, 1 = grass grip; may exceed 1 on gravel). */
  readonly grip: number;
  /** Drag share of the whole car (0 = none, 1 = all on grass). */
  readonly drag: number;
  /** Drag shares of the car's left and right halves (track frame), for the yaw they cause. */
  readonly dragLeft: number;
  readonly dragRight: number;
  /** Surface under the car's centre. */
  readonly surface: RoadSurface;
}

/**
 * Shares (grip, drag) of a strip of the ground from lateral a to b (a < b) at `s`, as the
 * width-weighted mix of the surfaces it covers.
 */
function stripShares(
  track: Track,
  s: number,
  a: number,
  b: number,
  paved?: readonly [number, number],
) {
  const hw = halfWidthAt(track, s);
  let grip = 0;
  let drag = 0;
  const width = b - a;
  if (width <= 0) return { grip, drag };
  const add = (lo: number, hi: number, g: number, d: number) => {
    let w = max(0, min(b, hi) - max(a, lo));
    // A paved pit lane over this surface (prompt 15) drives like the track.
    if (paved && w > 0) w -= max(0, min(min(b, hi), paved[1]) - max(max(a, lo), paved[0]));
    grip += (w / width) * g;
    drag += (w / width) * d;
  };
  for (const side of ["left", "right"] as const) {
    const settings = roadSideAt(track, s, side);
    const kerb = settings?.kerb ?? 0;
    const runoff = RUNOFF_SHARES[settings?.runoff ?? "grass"];
    // Distances outwards from the edge, mapped to laterals on this side.
    const out = (d0: number, d1: number) =>
      side === "left" ? ([-hw - d1, -hw - d0] as const) : ([hw + d0, hw + d1] as const);
    if (kerb > 0) {
      const [lo, hi] = out(0, kerb);
      add(lo, hi, KERB_GRIP_SHARE, KERB_DRAG_SHARE);
    }
    const [lo, hi] = out(kerb, Number.POSITIVE_INFINITY);
    add(lo, hi, runoff.grip, runoff.drag);
  }
  return { grip, drag };
}

/**
 * The ground under a car `halfWidth` wide whose centre is at (s, lateral). `paved`: a pit
 * lane's paved band here (lateral interval, ./pit.ts), which drives like the track.
 */
export function roadContact(
  track: Track,
  s: number,
  lateral: number,
  halfWidth: number,
  paved?: readonly [number, number],
): RoadContact {
  const whole = stripShares(track, s, lateral - halfWidth, lateral + halfWidth, paved);
  const left = stripShares(track, s, lateral - halfWidth, lateral, paved);
  const right = stripShares(track, s, lateral, lateral + halfWidth, paved);
  return {
    grip: whole.grip,
    drag: whole.drag,
    dragLeft: left.drag,
    dragRight: right.drag,
    surface: roadSurfaceAt(track, s, lateral),
  };
}

/**
 * Checks a road definition against a track length: knots and spans sorted, inside the lap,
 * widths positive, barriers not inside the kerbs. Returns the problems found (empty = fine).
 */
export function roadProblems(road: RoadDef, length: number): string[] {
  const problems: string[] = [];
  const sorted = (list: readonly { s: number }[], what: string) => {
    for (let i = 0; i < list.length; i++) {
      const s = (list[i] as { s: number }).s;
      if (!(s >= 0 && s < length)) problems.push(`${what} ${i} at ${s} m is off the lap`);
      if (i > 0 && !(s > (list[i - 1] as { s: number }).s)) {
        problems.push(`${what} ${i} at ${s} m is out of order`);
      }
    }
  };
  sorted(road.widths, "width knot");
  sorted(road.elevation, "elevation knot");
  sorted(
    road.spans.map((span) => ({ s: span.s0 })),
    "road span",
  );
  for (const k of road.widths) {
    if (!(k.value > 0)) problems.push(`width ${k.value} m at ${k.s} m must be positive`);
  }
  for (const span of road.spans) {
    for (const side of ["left", "right"] as const) {
      const v = span[side];
      if (!(v.kerb >= 0)) problems.push(`negative kerb at ${span.s0} m`);
      if (!(v.barrier >= v.kerb)) {
        problems.push(`${side} barrier at ${span.s0} m sits inside the kerb`);
      }
    }
  }
  if (!(road.barrierBlend >= 0)) problems.push("barrierBlend must be ≥ 0");
  return problems;
}
