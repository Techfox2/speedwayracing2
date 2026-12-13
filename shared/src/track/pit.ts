/**
 * Pit lanes (prompt 15, docs/game-design/tracks.md "Pit lanes", ADR 0011). Pure functions of
 * the track data, like ./road.ts: the physics (pit wall and garage wall), the surface, the lap
 * rules, the race's pit rules, the AI, the mesh and the tools all read the same numbers.
 *
 * Geometry, sideways along `d`, the distance from the centreline towards the pit side
 * (d = lateral on the right, -lateral on the left), and `u`, the distance along the lane from
 * its entry:
 *
 *   u: 0 ── entry ── taper (pit-in line, wall nose) ── boxes ── pit-out line ── wall ── exit
 *
 *   - entry, u in [0, taper]: the lane's inner edge eases out from the track edge to its full
 *     offset (`wallGap` + `wallThickness` beyond the edge). It is open to the track: this is
 *     the only way in. The ground from the track edge to the lane is paved.
 *   - lane, u in [taper, length - taper]: a pit wall between the track side and the lane, the
 *     garage wall `laneWidth` beyond its lane-side face. The speed limit holds from the pit-in
 *     line (u = taper) to the pit-out line just past the last box.
 *   - exit, u in [length - taper, length]: the lane eases back in to the track edge; the pit
 *     wall follows its inner edge until it meets the track edge, so a car on the track cannot
 *     get into the exit, and a car in the lane can only leave at its end.
 *
 * The garage wall runs the whole length, so the lane is closed on its outer side everywhere.
 * Walls are two-sided: a car is kept on the side of a wall it was on in the step before.
 * A track without `TrackDef.pit` never reaches this code.
 */
import { clamp, floor, max, min, wrapPositive } from "../math/index.js";
import { halfWidthAt } from "./road.js";
import type { PitLaneDef, Track } from "./types.js";

/** Free lane before the first box and after the last one (pit-in line to box, box to pit-out line), m. */
export const PIT_BOX_LEAD = 15;
export const PIT_BOX_TRAIL = 15;
/** Defaults a spec may leave out (see `PitLaneSpec`). */
export const PIT_DEFAULTS = {
  taper: 60,
  wallGap: 3,
  wallThickness: 0.8,
  laneWidth: 12,
  boxSpacing: 13,
} as const;

/** Eased blend (smootherstep), as everywhere else in the track data. */
function ease(t: number): number {
  const x = clamp(t, 0, 1);
  return x * x * x * (x * (6 * x - 15) + 10);
}

/** Where everything is along a pit lane (worked out from the data, see `pitLayout`). */
export interface PitLayout {
  readonly def: PitLaneDef;
  /** +1 for a lane on the right, -1 on the left: d = sign × lateral. */
  readonly sign: 1 | -1;
  /** Length of the lane along the centreline, entry to exit, m. */
  readonly length: number;
  /** Along the lane (u, m from the entry): the pit-in line (limiter on, wall nose)... */
  readonly pitIn: number;
  /** ... the pit-out line (limiter off) ... */
  readonly pitOut: number;
  /** ... the start of the exit (the lane starts easing back in). */
  readonly exitTaper: number;
  /** Centre of each box along the lane (u), box 0 first after the pit-in line. */
  readonly boxes: readonly number[];
}

const layouts = new WeakMap<Track, PitLayout | null>();

/** The pit lane's layout, or undefined for a track without one. Cached per track. */
export function pitLayout(track: Track): PitLayout | undefined {
  const cached = layouts.get(track);
  if (cached !== undefined) return cached ?? undefined;
  const def = track.def.pit;
  if (!def) {
    layouts.set(track, null);
    return undefined;
  }
  const length = wrapPositive(def.exit - def.entry, track.length);
  const pitIn = def.taper;
  const boxes = Array.from(
    { length: def.boxes },
    (_, i) => pitIn + PIT_BOX_LEAD + (i + 0.5) * def.boxSpacing,
  );
  const pitOut = pitIn + PIT_BOX_LEAD + def.boxes * def.boxSpacing + PIT_BOX_TRAIL;
  const layout: PitLayout = {
    def,
    sign: def.side === "right" ? 1 : -1,
    length,
    pitIn,
    pitOut,
    exitTaper: length - def.taper,
    boxes,
  };
  layouts.set(track, layout);
  return layout;
}

/** Distance along the lane from its entry (u) of track distance `s`, or undefined outside. */
export function pitU(layout: PitLayout, track: Track, s: number): number | undefined {
  const u = wrapPositive(s - layout.def.entry, track.length);
  return u <= layout.length ? u : undefined;
}

/** Track distance of lane position `u`. */
export function pitS(layout: PitLayout, track: Track, u: number): number {
  return wrapPositive(layout.def.entry + u, track.length);
}

/** How far out (0..1) the lane is at `u`: 0 at the track edge, 1 at its full offset. */
function outShare(layout: PitLayout, u: number): number {
  if (u < layout.pitIn) return ease(u / layout.def.taper);
  if (u > layout.exitTaper) return ease((layout.length - u) / layout.def.taper);
  return 1;
}

/** The lane's cross-section at a point (all in d, m from the centreline towards the pit side). */
export interface PitSection {
  /** u: distance along the lane from its entry, m. */
  readonly u: number;
  /** Edge of the racing surface on the pit side. */
  readonly edge: number;
  /** Lane-side face of the pit wall = inner edge of the lane. */
  readonly laneIn: number;
  /** Garage wall = outer edge of the lane. */
  readonly laneOut: number;
  /** The pit wall here (from `wallIn` to `laneIn`), if there is one. */
  readonly wall: boolean;
  readonly wallIn: number;
  /** Inner edge of the paved pit surface: `laneIn` behind the wall, the track edge in the open. */
  readonly pavedIn: number;
}

/** The pit lane's cross-section at track distance `s`, or undefined outside the lane. */
export function pitSection(track: Track, s: number): PitSection | undefined {
  const layout = pitLayout(track);
  if (!layout) return undefined;
  const u = pitU(layout, track, s);
  if (u === undefined) return undefined;
  const { def } = layout;
  const edge = halfWidthAt(track, s);
  const laneIn = edge + outShare(layout, u) * (def.wallGap + def.wallThickness);
  const wallIn = laneIn - def.wallThickness;
  // The wall stands from the pit-in line on, and through the exit for as long as it clears
  // the track edge.
  const wall = u >= layout.pitIn && wallIn > edge;
  return {
    u,
    edge,
    laneIn,
    laneOut: laneIn + def.laneWidth,
    wall,
    wallIn,
    pavedIn: wall ? laneIn : edge,
  };
}

/** Sideways distance towards the pit side (d) of a lateral offset. */
export function pitD(layout: PitLayout, lateral: number): number {
  return layout.sign * lateral;
}

/**
 * Bounds the pit walls put on a car whose centre was at lateral `prevLateral` and is now at
 * track distance `s`, as lateral limits for the car's centre (`halfWidth` = half the car's
 * width): `lower` and `upper` (either may be infinite). `replacesSide` names the side whose
 * normal limit (a road course's barrier) the pit lane replaces here. Undefined outside the lane.
 */
export function pitWallBounds(
  track: Track,
  s: number,
  prevLateral: number,
  halfWidth: number,
): { lower: number; upper: number; replacesSide: "left" | "right" } | undefined {
  const layout = pitLayout(track);
  if (!layout) return undefined;
  const sec = pitSection(track, s);
  if (!sec) return undefined;
  const d = pitD(layout, prevLateral);
  let lo = Number.NEGATIVE_INFINITY;
  let hi = Number.POSITIVE_INFINITY;
  if (d > sec.laneOut) {
    // Behind the garage wall (came round its end): kept out there.
    lo = sec.laneOut + halfWidth;
  } else if (sec.wall && d < (sec.wallIn + sec.laneIn) / 2) {
    // On the track side of the pit wall.
    hi = sec.wallIn - halfWidth;
  } else {
    // In the lane (or its open entry/exit): the garage wall, and the pit wall if there is one.
    hi = sec.laneOut - halfWidth;
    if (sec.wall) lo = sec.laneIn + halfWidth;
  }
  const replacesSide = layout.sign > 0 ? "right" : "left";
  return layout.sign > 0
    ? { lower: lo, upper: hi, replacesSide }
    : { lower: -hi, upper: -lo, replacesSide };
}

/** The paved pit surface at `s` as a lateral interval [lo, hi], or undefined outside the lane. */
export function pitPavedBand(track: Track, s: number): readonly [number, number] | undefined {
  const layout = pitLayout(track);
  if (!layout) return undefined;
  const sec = pitSection(track, s);
  if (!sec) return undefined;
  return layout.sign > 0 ? [sec.pavedIn, sec.laneOut] : [-sec.laneOut, -sec.pavedIn];
}

/**
 * Share (0..1) of the strip from lateral a to b (a < b) at `s` that lies on the paved pit
 * surface (0 outside the lane).
 */
export function pitPavedShare(track: Track, s: number, a: number, b: number): number {
  const layout = pitLayout(track);
  if (!layout || !(b > a)) return 0;
  const sec = pitSection(track, s);
  if (!sec) return 0;
  // The paved band in lateral terms.
  const lo = layout.sign > 0 ? sec.pavedIn : -sec.laneOut;
  const hi = layout.sign > 0 ? sec.laneOut : -sec.pavedIn;
  return max(0, min(b, hi) - max(a, lo)) / (b - a);
}

/** True if lateral `lateral` at `s` is on the paved pit surface. */
export function onPitSurface(track: Track, s: number, lateral: number): boolean {
  const layout = pitLayout(track);
  if (!layout) return false;
  const sec = pitSection(track, s);
  if (!sec) return false;
  const d = pitD(layout, lateral);
  return d >= sec.pavedIn && d <= sec.laneOut;
}

/**
 * True if a car at (s, lateral) is in the pit lane: behind the pit wall, or in the entry or
 * exit beyond the track edge (on the lane's side of the middle of the gap).
 */
export function inPitLane(track: Track, s: number, lateral: number): boolean {
  const layout = pitLayout(track);
  if (!layout) return false;
  const sec = pitSection(track, s);
  if (!sec) return false;
  const d = pitD(layout, lateral);
  if (d > sec.laneOut) return false;
  return sec.wall
    ? d > (sec.wallIn + sec.laneIn) / 2
    : d > sec.edge + 0.5 * (sec.laneIn - sec.edge);
}

/**
 * The box row's middle is this far inside the garage wall, m: a car in its box keeps a metre
 * or more from the wall.
 */
export const PIT_BOX_WALL_GAP = 2.5;
/**
 * The fast lane runs this far from the box row, m (centre to centre): a car going by keeps
 * about 1.5 m from the cars in their boxes, and a car turns in with a short move.
 */
export const PIT_FAST_LANE_GAP = 3.5;
/** A car turns into its box this far before it, less than one box spacing, m (see `pitTurnIn`). */
export const PIT_TURN_IN_CLEARANCE = 3;

/** Lateral offset of the fast lane (where cars drive through the lane) at `s`. */
export function pitFastLaneLateral(track: Track, s: number): number | undefined {
  const layout = pitLayout(track);
  const sec = pitSection(track, s);
  if (!layout || !sec) return undefined;
  return layout.sign * (sec.laneOut - PIT_BOX_WALL_GAP - PIT_FAST_LANE_GAP);
}

/** Lateral offset of the middle of the box row (along the garage wall) at `s`. */
export function pitBoxRowLateral(track: Track, s: number): number | undefined {
  const layout = pitLayout(track);
  const sec = pitSection(track, s);
  if (!layout || !sec) return undefined;
  return layout.sign * (sec.laneOut - PIT_BOX_WALL_GAP);
}

/**
 * How far before its box a car turns in from the fast lane, m: once it is past the car in
 * the box before (one box spacing less `PIT_TURN_IN_CLEARANCE`).
 */
export function pitTurnIn(layout: PitLayout): number {
  return layout.def.boxSpacing - PIT_TURN_IN_CLEARANCE;
}

/**
 * The box of grid slot `slot` (0 = pole): its centre's track distance and lateral offset.
 * Pole gets the box nearest the exit, the last car the one nearest the entry. Grids larger
 * than the box count share boxes from the exit end again.
 */
export function pitBox(
  track: Track,
  slot: number,
): { readonly s: number; readonly lateral: number; readonly u: number } | undefined {
  const layout = pitLayout(track);
  if (!layout) return undefined;
  const n = layout.boxes.length;
  const index = n - 1 - (((slot % n) + n) % n);
  const u = layout.boxes[index] ?? layout.pitIn;
  const s = pitS(layout, track, u);
  return { s, lateral: pitBoxRowLateral(track, s) ?? 0, u };
}

/** True if `s` lies between the pit-in and pit-out lines (where the speed limit holds). */
export function inSpeedLimitZone(track: Track, s: number): boolean {
  const layout = pitLayout(track);
  if (!layout) return false;
  const u = pitU(layout, track, s);
  return u !== undefined && u >= layout.pitIn && u <= layout.pitOut;
}

/** Problems with a pit lane on a track (empty = fine); `track check` and the builder use it. */
export function pitProblems(track: Track): string[] {
  const layout = pitLayout(track);
  if (!layout) return [];
  const { def } = layout;
  const problems: string[] = [];
  if (!(def.speedLimit > 0)) problems.push("pit lane: speed limit must be set (> 0)");
  if (!(def.boxes >= 1 && Number.isInteger(def.boxes)))
    problems.push("pit lane: needs a whole number of boxes");
  if (!(def.taper > 0 && def.wallGap >= 0 && def.wallThickness > 0 && def.laneWidth > 0))
    problems.push("pit lane: taper, wall and lane widths must be positive");
  if (!(def.entry >= 0 && def.entry < track.length && def.exit >= 0 && def.exit < track.length))
    problems.push("pit lane: entry and exit must lie on the lap");
  if (layout.pitOut > layout.exitTaper) {
    problems.push(
      `pit lane: the boxes do not fit (need ${(layout.pitOut + def.taper).toFixed(0)} m from entry to exit, have ${layout.length.toFixed(0)} m)`,
    );
  }
  return problems;
}

/**
 * An oval's start/finish gantry legs (prompt 16, open question #60), in metres from the
 * centreline at the line: `outer` behind the outer wall, `inner` on the infield side. Where
 * a pit lane on the infield side has its pit wall at the line, the inner leg stands on that
 * wall (`base` = the wall's thickness, so its footing stays on the wall), clear of both the
 * racing surface and the lane; otherwise it stands `OVAL_GANTRY_INFIELD` m inside the track's
 * edge as before. The model build makes one gantry per oval (`gantry_wW`) from these numbers.
 * Undefined on a road course (see `startGantrySpan`).
 */
export function ovalGantryLegs(
  track: Track,
): { inner: number; outer: number; base: number | undefined } | undefined {
  if (track.def.road) return undefined;
  const hw = track.def.width / 2;
  const outer = hw + OVAL_GANTRY_OUTER;
  const layout = pitLayout(track);
  const sec = pitSection(track, 0);
  if (layout && layout.sign < 0 && sec?.wall) {
    const inner = round1((sec.wallIn + sec.laneIn) / 2);
    return { inner, outer, base: layout.def.wallThickness };
  }
  return { inner: hw + OVAL_GANTRY_INFIELD, outer, base: undefined };
}

/** Without a pit wall at the line, the gantry's inner leg stands this far past the track edge, m. */
export const OVAL_GANTRY_INFIELD = 8;
/** Its outer leg stands this far past the outer edge, behind the wall, m. */
export const OVAL_GANTRY_OUTER = 1.6;

const round1 = (x: number): number => floor(x * 10 + 0.5) / 10;
