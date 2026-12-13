/**
 * The track builder (ADR 0011): turns a track spec (./spec.ts) into the `TrackDef` the game
 * reads, plus where every piece lies along the lap and a report of what it had to adjust.
 * Pure: the same spec always gives the same numbers, bit for bit.
 *
 * Automatic closing: the turns marked `closesHeading` take whatever angle makes the loop turn
 * exactly 360°; then the straight marked `close: "along"` gets the length that closes the
 * loop along its direction, and the one marked `close: "across"` (if any, not parallel to the
 * first) the length that closes it in the other direction. Changing a straight's length moves
 * everything after it without turning it, so this is solved exactly in one step. The report
 * says how far apart the ends were before closing and how far after.
 */
import { abs, cos, length2d, min, PI, sin, wrapPositive } from "../math/index.js";
import { layoutCheckpoints } from "./layout.js";
import { ovalTemplatePieces } from "./oval-template.js";
import { expandPieces, withLengths } from "./pieces.js";
import { PIT_DEFAULTS } from "./pit.js";
import { roadProblems } from "./road.js";
import type {
  CheckpointSpec,
  PieceSpec,
  PitLaneSpec,
  RoadSpec,
  RunoffSpec,
  TrackSpec,
} from "./spec.js";
import { buildTrack, traceSegments } from "./track.js";
import type {
  PitLaneDef,
  Pose,
  RoadDef,
  RoadKnot,
  RoadSide,
  RoadSpan,
  Track,
  TrackData,
  TrackDef,
  TrackSegmentDef,
} from "./types.js";

/** Ends closer than this are left alone (the oval template closes them exactly), m. */
export const CLOSE_KEEP = 1e-7;
/** A loop that still has a gap wider than this after closing is reported as open, m. */
export const CLOSE_TOLERANCE = 0.01;
/** Straights whose directions differ by less than this cannot close each other, radians. */
const MIN_CLOSING_ANGLE = 0.05;

const ORIGIN: Pose = { x: 0, y: 0, heading: 0 };
/** Default length over which width and barrier changes ease, m. */
export const DEFAULT_ROAD_BLEND = 40;

/** The part of a spec that decides the geometry (what `buildTrackDef` needs). */
export type TrackGeometrySpec = Pick<
  TrackSpec,
  | "id"
  | "name"
  | "width"
  | "apronWidth"
  | "wallHeight"
  | "bankingTransition"
  | "start"
  | "pieces"
  | "oval"
  | "checkpoints"
  | "ai"
  | "tyreWear"
  | "road"
  | "pit"
>;

/** Where a piece lies along the lap, m from the line. */
export interface PieceLayout {
  readonly index: number;
  readonly piece: PieceSpec;
  readonly s0: number;
  readonly s1: number;
  /** Signed angle the piece turns, radians (+ = left); 0 for a straight. */
  readonly angle: number;
  /** Turns: where the constant-radius arc starts and ends, and its middle (the apex). */
  readonly arcStart?: number;
  readonly arcEnd?: number;
  readonly apex?: number;
}

export interface ClosingReport {
  /** Distance between the loop's end and its start before closing, m. */
  readonly gapBefore: number;
  /** ... and after (should be ~0). */
  readonly gapAfter: number;
  /** Total turning of the loop minus ±360°, degrees (0 when the heading closes). */
  readonly headingError: number;
  /** Straights whose lengths were changed: piece index, length in the spec, length used. */
  readonly adjusted: readonly {
    readonly piece: number;
    readonly from: number;
    readonly to: number;
  }[];
}

export interface BuiltGeometry {
  readonly def: TrackDef;
  /** Pieces as built (closing straights at their solved lengths, an oval template expanded). */
  readonly pieces: readonly PieceSpec[];
  readonly layout: readonly PieceLayout[];
  readonly closing: ClosingReport;
}

export interface BuiltTrackSpec extends BuiltGeometry {
  readonly spec: TrackSpec;
  readonly data: TrackData;
  readonly track: Track;
}

/** Problems found while building, collected instead of thrown (for the editor). */
export class TrackSpecError extends Error {
  constructor(
    readonly trackId: string,
    readonly problems: readonly string[],
  ) {
    super(`Track ${trackId}: ${problems.join("; ")}`);
  }
}

function segLength(def: TrackSegmentDef): number {
  return def.kind === "arc" ? abs(def.angle) * def.radius : def.length;
}

/** The pieces and start of a spec: its own, or the oval template's. */
function resolvePieces(spec: TrackGeometrySpec): { pieces: readonly PieceSpec[]; start: Pose } {
  if (spec.oval) {
    if (spec.pieces) throw new TrackSpecError(spec.id, ["give either pieces or oval, not both"]);
    const oval = ovalTemplatePieces(spec.id, spec.oval);
    return { pieces: oval.pieces, start: oval.start };
  }
  return { pieces: spec.pieces ?? [], start: spec.start ?? ORIGIN };
}

/** Solves the closing straights' lengths (see the module comment). */
function close(
  id: string,
  pieces: readonly PieceSpec[],
  start: Pose,
): { pieces: readonly PieceSpec[]; closing: ClosingReport } {
  const expansion = expandPieces(pieces);
  if (expansion.errors.length > 0) throw new TrackSpecError(id, expansion.errors);
  const segs = expansion.segments.map((e) => e.def);
  const headingError = ((abs(expansion.totalTurning) - 2 * PI) * 180) / PI;
  const traced = traceSegments(start, segs);
  const gx = start.x - traced.end.x;
  const gy = start.y - traced.end.y;
  const gapBefore = length2d(gx, gy);
  const along = pieces.findIndex((p) => p.kind === "straight" && p.close === "along");
  const across = pieces.findIndex((p) => p.kind === "straight" && p.close === "across");
  const problems: string[] = [];
  if (pieces.filter((p) => p.kind === "straight" && p.close === "along").length > 1)
    problems.push("only one straight may close the loop along its direction");
  if (pieces.filter((p) => p.kind === "straight" && p.close === "across").length > 1)
    problems.push("only one straight may close the loop across");
  if (across >= 0 && along < 0) problems.push('a straight with close "across" needs one "along"');
  if (problems.length > 0) throw new TrackSpecError(id, problems);
  if (along < 0 || gapBefore <= CLOSE_KEEP) {
    return { pieces, closing: { gapBefore, gapAfter: gapBefore, headingError, adjusted: [] } };
  }
  const headingOf = (piece: number) => {
    const k = expansion.segments.findIndex((e) => e.piece === piece);
    return traced.segments[k]?.start.heading ?? 0;
  };
  const h1 = headingOf(along);
  const d1 = { x: cos(h1), y: sin(h1) };
  let a = gx * d1.x + gy * d1.y;
  let b = 0;
  if (across >= 0) {
    const h2 = headingOf(across);
    const d2 = { x: cos(h2), y: sin(h2) };
    const det = d1.x * d2.y - d1.y * d2.x;
    if (abs(det) < sin(MIN_CLOSING_ANGLE)) {
      throw new TrackSpecError(id, ['the "along" and "across" straights are (nearly) parallel']);
    }
    a = (gx * d2.y - gy * d2.x) / det;
    b = (d1.x * gy - d1.y * gx) / det;
  }
  const lengths = new Map<number, number>();
  const adjusted: { piece: number; from: number; to: number }[] = [];
  const set = (piece: number, delta: number) => {
    const p = pieces[piece];
    if (p?.kind !== "straight") return;
    const to = p.length + delta;
    if (!(to > 0)) {
      problems.push(
        `closing needs piece ${piece + 1} to be ${to.toFixed(1)} m long: change the layout`,
      );
    }
    lengths.set(piece, to);
    adjusted.push({ piece, from: p.length, to });
  };
  set(along, a);
  if (across >= 0) set(across, b);
  if (problems.length > 0) throw new TrackSpecError(id, problems);
  const closed = withLengths(pieces, lengths);
  const after = traceSegments(
    start,
    expandPieces(closed).segments.map((e) => e.def),
  );
  const gapAfter = length2d(start.x - after.end.x, start.y - after.end.y);
  return { pieces: closed, closing: { gapBefore, gapAfter, headingError, adjusted } };
}

function checkpointsFor(spec: CheckpointSpec, segments: readonly TrackSegmentDef[]): number[] {
  if ("at" in spec) return [...spec.at];
  return layoutCheckpoints(segments, spec.auto.finalGateBeforeLine);
}

/** Where each piece lies along the lap. */
function layoutOf(pieces: readonly PieceSpec[]): PieceLayout[] {
  const expansion = expandPieces(pieces);
  const starts = new Array<number>(pieces.length).fill(Number.NaN);
  const arcs = new Map<number, { s0: number; s1: number }>();
  let s = 0;
  for (const e of expansion.segments) {
    if (Number.isNaN(starts[e.piece] ?? 0)) starts[e.piece] = s;
    const len = segLength(e.def);
    if (e.def.kind === "arc") arcs.set(e.piece, { s0: s, s1: s + len });
    if (e.split !== undefined) {
      const next = (e.piece + 1) % pieces.length;
      if (next !== 0) starts[next] = s + e.split;
    }
    s += len;
  }
  const total = s;
  // A spiral that the last piece shares with the first starts the first piece before 0.
  const last = expansion.segments[expansion.segments.length - 1];
  if (last?.split !== undefined && last.def.kind === "spiral") {
    starts[0] = total - segLength(last.def) + last.split - total;
  } else starts[0] = 0;
  return pieces.map((piece, i) => {
    const s0 = starts[i] ?? 0;
    const s1 = i + 1 < pieces.length ? (starts[i + 1] ?? total) : total + (starts[0] ?? 0);
    const arc = arcs.get(i);
    return {
      index: i,
      piece,
      s0,
      s1,
      angle: expansion.angles[i] ?? 0,
      ...(arc ? { arcStart: arc.s0, arcEnd: arc.s1, apex: (arc.s0 + arc.s1) / 2 } : {}),
    };
  });
}

/** Same settings on both sides of two spans: the second adds nothing. */
function sameSide(a: RoadSide, b: RoadSide): boolean {
  return a.kerb === b.kerb && a.runoff === b.runoff && a.barrier === b.barrier;
}

/**
 * The road data of a spec with `road` (see ./road.ts): width knots where pieces set their
 * own width (eased over `widthBlend` across each piece boundary), elevation knots at the end
 * of every piece that sets one, and one span of kerbs, run-off and barriers per piece
 * (merged where neighbours are the same).
 */
function roadDef(
  id: string,
  road: RoadSpec,
  width: number,
  layout: readonly PieceLayout[],
  length: number,
): RoadDef {
  const widthBlend = road.widthBlend ?? DEFAULT_ROAD_BLEND;
  const widths: RoadKnot[] = [];
  if (layout.some((l) => l.piece.width !== undefined && l.piece.width !== width)) {
    for (const l of layout) {
      const w = l.piece.width ?? width;
      const t = min(widthBlend / 2, (l.s1 - l.s0) / 4);
      widths.push({ s: wrapPositive(l.s0 + t, length), value: w });
      widths.push({ s: wrapPositive(l.s1 - t, length), value: w });
    }
  }
  const elevation: RoadKnot[] = [];
  for (const l of layout) {
    if (l.piece.elevation !== undefined) {
      elevation.push({ s: wrapPositive(l.s1, length), value: l.piece.elevation });
    }
  }
  const spans: RoadSpan[] = [];
  for (const l of layout) {
    const p = l.piece;
    const turn = p.kind !== "straight";
    const left = turn && p.direction === "left";
    const kerbs = p.kerbs ?? (turn ? "both" : "none");
    const inside = kerbs === "both" || kerbs === "inside";
    const outside = kerbs === "both" || kerbs === "outside";
    const side = (which: "left" | "right"): RoadSide => {
      const isInside = turn && (which === "left") === left;
      const over: Partial<RunoffSpec> = {
        ...road.runoff,
        ...p.runoff?.[which],
        ...(turn ? p.runoff?.[isInside ? "inside" : "outside"] : {}),
      };
      const kerb = turn ? ((isInside ? inside : outside) ? road.kerbWidth : 0) : 0;
      return {
        kerb: kerbs === "none" ? 0 : turn ? kerb : road.kerbWidth,
        runoff: over.surface ?? road.runoff.surface,
        barrier: over.width ?? road.runoff.width,
      };
    };
    const span: RoadSpan = {
      s0: wrapPositive(l.s0, length),
      left: side("left"),
      right: side("right"),
    };
    const prev = spans[spans.length - 1];
    if (prev && sameSide(prev.left, span.left) && sameSide(prev.right, span.right)) continue;
    spans.push(span);
  }
  spans.sort((a, b) => a.s0 - b.s0);
  widths.sort((a, b) => a.s - b.s);
  elevation.sort((a, b) => a.s - b.s);
  // The spans must cover the line: the one in force at 0 starts there.
  const first = spans[0];
  if (first && first.s0 > 0) {
    const last = spans[spans.length - 1] as RoadSpan;
    spans.unshift({ ...last, s0: 0 });
  }
  const def: RoadDef = {
    widths,
    elevation,
    spans,
    barrierBlend: road.barrierBlend ?? DEFAULT_ROAD_BLEND,
  };
  const problems = roadProblems(def, length);
  if (problems.length > 0) throw new TrackSpecError(id, problems);
  return def;
}

/** The pit lane's data from its spec: distances along the lap, defaults filled in, m/s. */
export function pitDef(pit: PitLaneSpec, length: number): PitLaneDef {
  return {
    side: pit.side,
    entry: wrapPositive(length - pit.entry, length),
    exit: wrapPositive(pit.exit, length),
    taper: pit.taper ?? PIT_DEFAULTS.taper,
    wallGap: pit.wallGap ?? PIT_DEFAULTS.wallGap,
    wallThickness: PIT_DEFAULTS.wallThickness,
    laneWidth: pit.laneWidth ?? PIT_DEFAULTS.laneWidth,
    speedLimit: pit.speedLimitKmh / 3.6,
    boxes: pit.boxes,
    boxSpacing: pit.boxSpacing ?? PIT_DEFAULTS.boxSpacing,
  };
}

/**
 * Builds a spec's geometry: the `TrackDef` (checked by `buildTrack`), the pieces as built,
 * where they lie and the closing report. Throws `TrackSpecError` (or `buildTrack`'s error)
 * when the spec does not make a track.
 */
export function buildTrackDef(spec: TrackGeometrySpec): BuiltGeometry {
  const resolved = resolvePieces(spec);
  const { pieces, closing } = close(spec.id, resolved.pieces, resolved.start);
  const segments = expandPieces(pieces).segments.map((e) => e.def);
  const layout = layoutOf(pieces);
  const length = segments.reduce((sum, d) => sum + segLength(d), 0);
  const def: TrackDef = {
    id: spec.id,
    name: spec.name,
    width: spec.width,
    start: resolved.start,
    bankingTransition: spec.bankingTransition ?? 0,
    apronWidth: spec.apronWidth,
    wallHeight: spec.wallHeight,
    segments,
    checkpoints: checkpointsFor(spec.checkpoints, segments),
    ...(spec.ai ? { ai: spec.ai } : {}),
    ...(spec.tyreWear !== undefined ? { tyreWear: spec.tyreWear } : {}),
    ...(spec.road ? { road: roadDef(spec.id, spec.road, spec.width, layout, length) } : {}),
    ...(spec.pit ? { pit: pitDef(spec.pit, length) } : {}),
  };
  return { def, pieces, layout, closing };
}

/** Builds a whole spec: geometry, the race data (series, laps, venue) and the built track. */
export function buildTrackSpec(spec: TrackSpec): BuiltTrackSpec {
  const geometry = buildTrackDef(spec);
  const data: TrackData = {
    def: geometry.def,
    type: spec.type,
    series: spec.series,
    ...(spec.laps ? { laps: spec.laps } : {}),
    ...(spec.openLaps ? { openLaps: spec.openLaps } : {}),
    ...(spec.gtLaps ? { gtLaps: spec.gtLaps } : {}),
    ...(spec.highTyreWear !== undefined ? { highTyreWear: spec.highTyreWear } : {}),
    venue: spec.venue,
  };
  return { ...geometry, spec, data, track: buildTrack(geometry.def) };
}
