/**
 * Bends and checkpoints worked out from a segment list (prompt 08; generalised for any
 * layout in prompt 14). Pure.
 */
import { abs, PI, sign } from "../math/index.js";
import type { TrackSegmentDef } from "./types.js";

/** Turns of at least this angle get a checkpoint at their apex; smaller bends (kinks) don't. */
export const MAJOR_TURN_ANGLE = PI / 3;

/** Signed turning angle of a segment, given its neighbours' curvatures (for spirals). */
function turned(seg: TrackSegmentDef, kBefore: number, kAfter: number): number {
  if (seg.kind === "arc") return seg.angle;
  if (seg.kind === "spiral") return ((kBefore + kAfter) / 2) * seg.length;
  return 0;
}

function curvature(seg: TrackSegmentDef): number {
  return seg.kind === "arc" ? sign(seg.angle) / seg.radius : 0;
}

/** A run of curved segments: where it starts and ends along the lap and how far it turns. */
export interface Bend {
  readonly s0: number;
  readonly s1: number;
  readonly angle: number;
}

/**
 * The bends of a closed segment list (runs of arcs and spirals between straights), in
 * driving order from the line. A bend that runs over the line (a kink centred on it) has
 * s0 < 0.
 */
export function bendsOf(segments: readonly TrackSegmentDef[]): Bend[] {
  const n = segments.length;
  const lengths = segments.map((seg) =>
    seg.kind === "arc" ? abs(seg.angle) * seg.radius : seg.length,
  );
  const total = lengths.reduce((a, b) => a + b, 0);
  const bends: Bend[] = [];
  let s = 0;
  let current: { s0: number; angle: number } | undefined;
  segments.forEach((seg, i) => {
    const before = curvature(segments[(i - 1 + n) % n] as TrackSegmentDef);
    const after = curvature(segments[(i + 1) % n] as TrackSegmentDef);
    const length = lengths[i] ?? 0;
    if (seg.kind === "straight") {
      if (current) bends.push({ s0: current.s0, s1: s, angle: current.angle });
      current = undefined;
    } else {
      current ??= { s0: s, angle: 0 };
      current.angle += turned(seg, before, after);
    }
    s += length;
  });
  if (current) {
    const open = current;
    // A bend running over the line: join it with the one starting at 0.
    const first = bends[0];
    if (first && first.s0 === 0 && segments[0]?.kind !== "straight") {
      bends[0] = { s0: open.s0 - total, s1: first.s1, angle: open.angle + first.angle };
    } else bends.push({ s0: open.s0, s1: total, angle: open.angle });
  }
  return bends;
}

/**
 * Checkpoints from a layout: the line, the apex of every turn of at least MAJOR_TURN_ANGLE,
 * the middle of every stretch between two turns that does not contain the line, and a last
 * gate `finalGateBeforeLine` before the line. Cutting across the infield misses at least
 * one turn's apex gate, the same rule as the Proving Oval's hand-placed gates.
 */
export function layoutCheckpoints(
  segments: readonly TrackSegmentDef[],
  finalGateBeforeLine: number,
): number[] {
  const total = segments.reduce(
    (sum, seg) => sum + (seg.kind === "arc" ? abs(seg.angle) * seg.radius : seg.length),
    0,
  );
  const turns = bendsOf(segments).filter((b) => abs(b.angle) >= MAJOR_TURN_ANGLE);
  const gates: number[] = [0];
  turns.forEach((turn, i) => {
    gates.push((turn.s0 + turn.s1) / 2);
    const next = turns[i + 1];
    if (next) gates.push((turn.s1 + next.s0) / 2);
  });
  gates.push(total - finalGateBeforeLine);
  return gates;
}

/** The oval helper's name for `layoutCheckpoints` (kept for existing callers). */
export const ovalCheckpoints = layoutCheckpoints;
