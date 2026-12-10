/**
 * The oval template (ADR 0011): expands an oval's few numbers (`OvalTemplateSpec`) into the
 * pieces of a track spec. Two turns with spirals in and out, an optional tri-oval kink centred
 * on the line, and the back straight's length worked out so the loop closes. The start/finish
 * line is in the middle of the front straight (on the kink's apex for a tri-oval), heading
 * east, and the oval is centred on the origin. Gives exactly the numbers the hand-written oval
 * helper of prompt 08 gave, so the converted ovals drive bit for bit the same.
 */
import { abs } from "../math/index.js";
import { expandPieces } from "./pieces.js";
import type { OvalTemplateSpec, PieceSpec } from "./spec.js";
import { traceSegments } from "./track.js";
import type { Pose, TrackSegmentDef } from "./types.js";

/** Where things are on an oval built from the template, m along the centreline. */
export interface OvalLayout {
  readonly turn1Start: number;
  readonly turn1ArcStart: number;
  readonly turn1Apex: number;
  readonly turn1ArcEnd: number;
  readonly turn1End: number;
  readonly backStraightStart: number;
  readonly backStraightEnd: number;
  readonly turn2Apex: number;
  /** Kink: where its entry spiral starts (before the line, so negative) and its exit ends. */
  readonly kinkStart: number;
  readonly kinkEnd: number;
  readonly backStraight: number;
}

const lengthOf = (seg: TrackSegmentDef) =>
  seg.kind === "arc" ? abs(seg.angle) * seg.radius : seg.length;

/** The oval's pieces for a given back straight. */
function piecesFor(o: OvalTemplateSpec, back: number): PieceSpec[] {
  const { turn, kink } = o;
  const straight = (length: number, close?: "along"): PieceSpec => ({
    kind: "straight",
    length,
    bankingDeg: o.straightBankingDeg,
    ...(close ? { close } : {}),
  });
  const ovalTurn = (label: string): PieceSpec => ({
    kind: "turn",
    label,
    direction: "left",
    radius: turn.radius,
    closesHeading: true,
    bankingDeg: turn.bankingDeg,
    spiralIn: turn.spiral,
    spiralOut: turn.spiral,
  });
  const kinkHalf = (first: boolean): PieceSpec[] =>
    kink
      ? [
          {
            kind: "kink",
            label: "Kink",
            direction: "left",
            radius: kink.radius,
            angleDeg: kink.angleDeg / 2,
            bankingDeg: kink.bankingDeg,
            spiralIn: first ? 0 : kink.spiral,
            spiralOut: first ? kink.spiral : 0,
          },
        ]
      : [];
  return [
    ...kinkHalf(true),
    straight(o.frontStraight),
    ovalTurn("Turn 1"),
    straight(back, "along"),
    ovalTurn("Turn 2"),
    straight(o.frontStraight),
    ...kinkHalf(false),
  ];
}

/** Expands the template: the pieces, the start pose and the oval's layout. */
export function ovalTemplatePieces(
  id: string,
  o: OvalTemplateSpec,
): { readonly pieces: PieceSpec[]; readonly start: Pose; readonly layout: OvalLayout } {
  const probe = expandPieces(piecesFor(o, 1));
  if (probe.errors.length > 0) {
    throw new Error(`Track ${id}: ${probe.errors.join("; ")}`);
  }
  const list = probe.segments.map((e) => e.def);
  // The oval is mirror-symmetric about the line through the start point at right angles to
  // the track, so it closes when the middle of the back straight lies on that line: the
  // back straight is twice the distance the first half travels along the start heading.
  const kinkSegments = o.kink ? 2 : 0;
  const half = kinkSegments + 4;
  const first = traceSegments({ x: 0, y: 0, heading: 0 }, list, half);
  const back = 2 * first.end.x;
  const start = { x: 0, y: -first.end.y / 2, heading: 0 };
  const segments = expandPieces(piecesFor(o, back)).segments.map((e) => e.def);
  const kinkHalf = segments.slice(0, kinkSegments).reduce((a, seg) => a + lengthOf(seg), 0);
  const turnArc = segments[kinkSegments + 2] as TrackSegmentDef;
  const turnLength = 2 * o.turn.spiral + lengthOf(turnArc);
  const turn1Start = kinkHalf + o.frontStraight;
  const backStraightStart = turn1Start + turnLength;
  return {
    pieces: piecesFor(o, back),
    start,
    layout: {
      turn1Start,
      turn1ArcStart: turn1Start + o.turn.spiral,
      turn1Apex: turn1Start + turnLength / 2,
      turn1ArcEnd: turn1Start + turnLength - o.turn.spiral,
      turn1End: backStraightStart,
      backStraightStart,
      backStraightEnd: backStraightStart + back,
      turn2Apex: backStraightStart + back + turnLength / 2,
      kinkStart: -kinkHalf,
      kinkEnd: kinkHalf,
      backStraight: back,
    },
  };
}
