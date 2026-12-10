/**
 * Expands a spec's pieces into track segments (ADR 0011). Pure.
 *
 * Every turn becomes [spiral in], arc, [spiral out]. The arc turns what is left of the turn's
 * angle after its spirals: a spiral from curvature kA to kB turns (kA + kB) / 2 × length, and
 * each side's half, kA × length / 2, counts towards the turn that owns that curvature. Where
 * two turns meet directly, the first one's spiral out and the second one's spiral in become a
 * single spiral from one arc's curvature to the other's (a chicane's change of direction).
 */
import { abs, degToRad, PI, sign } from "../math/index.js";
import type { PieceSpec, TurnPiece } from "./spec.js";
import type { TrackSegmentDef } from "./types.js";

/** A segment and the piece it belongs to (`split`: a spiral shared with the next piece). */
export interface ExpandedSegment {
  readonly def: TrackSegmentDef;
  /** Index of the piece the segment starts in. */
  readonly piece: number;
  /** A spiral merged across a piece boundary: the part of it in the first piece, m. */
  readonly split?: number;
}

export interface Expansion {
  readonly segments: readonly ExpandedSegment[];
  /** Signed angle (radians, + = left) each piece turns; 0 for straights. */
  readonly angles: readonly number[];
  /** Total turning of the loop, radians. */
  readonly totalTurning: number;
  /** Problems that stop the pieces from forming a track (empty when fine). */
  readonly errors: readonly string[];
}

const isTurn = (p: PieceSpec | undefined): p is TurnPiece =>
  p !== undefined && (p.kind === "turn" || p.kind === "kink");

/** +1 for a left turn, -1 for a right turn. */
export function turnSign(p: TurnPiece): number {
  return p.direction === "left" ? 1 : -1;
}

/**
 * The signed angle of every piece, radians. Turns with `closesHeading` share what the others
 * leave of a full turn (+360° for a loop that turns left overall, -360° for one that turns
 * right), so the loop's heading closes exactly.
 */
export function pieceAngles(pieces: readonly PieceSpec[]): { angles: number[]; errors: string[] } {
  const errors: string[] = [];
  let others = 0;
  let closing = 0;
  let closingDirs = 0;
  for (const p of pieces) {
    if (!isTurn(p)) continue;
    if (p.closesHeading) {
      closing++;
      closingDirs += turnSign(p);
    } else if (p.angleDeg === undefined) {
      errors.push(`a ${p.kind} needs angleDeg or closesHeading`);
    } else others += turnSign(p) * degToRad(p.angleDeg);
  }
  const target = others + closingDirs * PI >= 0 ? 2 * PI : -2 * PI;
  const rest = closing > 0 ? (target - others) / closing : 0;
  const angles = pieces.map((p) => {
    if (!isTurn(p)) return 0;
    if (p.closesHeading) return rest;
    return turnSign(p) * degToRad(p.angleDeg ?? 0);
  });
  pieces.forEach((p, i) => {
    if (isTurn(p) && p.closesHeading && sign(angles[i] ?? 0) !== turnSign(p)) {
      errors.push(`piece ${i + 1}: the turn that closes the heading would turn the other way`);
    }
  });
  return { angles, errors };
}

/** Lengths of the closing straights replaced by `lengths` (piece index → length). */
export function withLengths(
  pieces: readonly PieceSpec[],
  lengths: ReadonlyMap<number, number>,
): PieceSpec[] {
  return pieces.map((p, i) => {
    const length = lengths.get(i);
    return length !== undefined && p.kind === "straight" ? { ...p, length } : p;
  });
}

/** Expands pieces into segments (see the module comment). */
export function expandPieces(pieces: readonly PieceSpec[]): Expansion {
  const { angles, errors } = pieceAngles(pieces);
  const n = pieces.length;
  if (n === 0) errors.push("a track needs at least one piece");
  // Spirals each turn starts and ends with, after merging with a neighbouring turn's.
  const spiralIn = (i: number) => {
    const p = pieces[i];
    return isTurn(p) ? (p.spiralIn ?? 0) : 0;
  };
  const spiralOut = (i: number) => {
    const p = pieces[i];
    return isTurn(p) ? (p.spiralOut ?? 0) : 0;
  };
  const prevTurn = (i: number) => isTurn(pieces[(i - 1 + n) % n]);
  const nextTurn = (i: number) => isTurn(pieces[(i + 1) % n]);
  const segments: ExpandedSegment[] = [];
  let total = 0;
  pieces.forEach((p, i) => {
    if (!isTurn(p)) {
      if (!(p.length > 0)) errors.push(`piece ${i + 1}: a straight needs a positive length`);
      segments.push({
        def: { kind: "straight", length: p.length, banking: degToRad(p.bankingDeg ?? 0) },
        piece: i,
      });
      return;
    }
    if (!(p.radius > 0)) errors.push(`piece ${i + 1}: a turn needs a positive radius`);
    const dir = turnSign(p);
    const r = p.radius;
    // The spirals at each end: shared with a neighbouring turn when the two meet directly.
    const inLength = prevTurn(i) ? spiralOut((i - 1 + n) % n) + spiralIn(i) : spiralIn(i);
    const outLength = nextTurn(i) ? spiralOut(i) + spiralIn((i + 1) % n) : spiralOut(i);
    const share = inLength / (2 * r) + outLength / (2 * r);
    const arcAngle = abs(angles[i] ?? 0) - share;
    if (!(arcAngle > 0)) {
      errors.push(`piece ${i + 1}: the spirals are too long for the turn's angle and radius`);
    }
    // A spiral shared with the previous turn was emitted by that turn.
    if (!prevTurn(i) && inLength > 0) {
      segments.push({ def: { kind: "spiral", length: inLength }, piece: i });
    }
    segments.push({
      // Banking raises the outside of the turn: the right edge on a left turn (positive roll),
      // the left edge on a right turn (negative roll).
      def: {
        kind: "arc",
        radius: r,
        angle: dir * arcAngle,
        banking: dir * degToRad(p.bankingDeg),
      },
      piece: i,
    });
    if (outLength > 0) {
      segments.push({
        def: { kind: "spiral", length: outLength },
        piece: i,
        ...(nextTurn(i) ? { split: spiralOut(i) } : {}),
      });
    }
    total += angles[i] ?? 0;
  });
  return { segments, angles, totalTurning: total, errors };
}
