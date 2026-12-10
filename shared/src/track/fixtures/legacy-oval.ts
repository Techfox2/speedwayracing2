// Frozen copy of the prompt-08 oval helper, kept only so tests can check that the track
// builder (ADR 0011) reproduces its output bit for bit. Do not use in game code.
/**
 * Builds oval track definitions from a few numbers (docs/game-design/tracks.md, "How to add
 * a track"): two turns with spirals in and out, an optional tri-oval kink in the middle of
 * the front straight, and the back straight's length worked out so the loop closes. The
 * start/finish line is in the middle of the front straight (on the kink's apex for a
 * tri-oval), heading east, and the oval is centred on the origin. Checkpoints come from the
 * layout (`ovalCheckpoints`). Pure: the same spec always gives the same numbers.
 */
import { abs, degToRad, PI, sign } from "../../math/index.js";
import { traceSegments } from "../track.js";
import type { TrackAiTuning, TrackDef, TrackSegmentDef } from "../types.js";

/** A turn: spiral in, constant-radius arc, spiral out. */
export interface OvalTurnSpec {
  /** Radius of the arc (the tightest part), m. */
  readonly radius: number;
  /** Length of each spiral, m. */
  readonly spiral: number;
  /** Banking of the arc, degrees. */
  readonly bankingDeg: number;
}

/** A tri-oval kink: a gentle left bend in the middle of the front straight. */
export interface OvalKinkSpec extends OvalTurnSpec {
  /** How far the whole kink turns, degrees. Each turn turns 180° minus half of it. */
  readonly angleDeg: number;
}

export interface OvalSpec {
  readonly id: string;
  readonly name: string;
  readonly width: number;
  readonly apronWidth: number;
  readonly wallHeight: number;
  readonly straightBankingDeg: number;
  /**
   * Straight between the line (or the end of the kink) and turn 1, m; the same length runs
   * from turn 2 to the line (or to the kink).
   */
  readonly frontStraight: number;
  readonly turn: OvalTurnSpec;
  readonly kink?: OvalKinkSpec;
  /** The last gate this far before the line, m (so the last turn cannot be skipped). */
  readonly finalGateBeforeLine: number;
  readonly ai?: TrackAiTuning;
  /** Tyre wear factor of the surface (`TrackDef.tyreWear`; default 1). */
  readonly tyreWear?: number;
}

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
export function ovalCheckpoints(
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

/** Where things are on an oval built by `ovalTrack`, m along the centreline. */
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

/** Builds the definition and layout of an oval from its spec (see the module comment). */
export function ovalTrack(spec: OvalSpec): { readonly def: TrackDef; readonly layout: OvalLayout } {
  const { turn, kink } = spec;
  const kinkAngle = kink ? degToRad(kink.angleDeg) : 0;
  const straight = (length: number): TrackSegmentDef => ({
    kind: "straight",
    length,
    banking: degToRad(spec.straightBankingDeg),
  });
  const turnArc: TrackSegmentDef = {
    kind: "arc",
    radius: turn.radius,
    angle: PI - kinkAngle / 2 - turn.spiral / turn.radius,
    banking: degToRad(turn.bankingDeg),
  };
  const turnSpiral: TrackSegmentDef = { kind: "spiral", length: turn.spiral };
  const kinkHalfArc: TrackSegmentDef[] = kink
    ? [
        {
          kind: "arc",
          radius: kink.radius,
          angle: (kinkAngle - kink.spiral / kink.radius) / 2,
          banking: degToRad(kink.bankingDeg),
        },
      ]
    : [];
  const kinkSpiral: TrackSegmentDef[] = kink ? [{ kind: "spiral", length: kink.spiral }] : [];
  if (turnArc.kind === "arc" && !(turnArc.angle > 0)) {
    throw new Error(`Track ${spec.id}: turn spirals are too long for the radius`);
  }
  const k0 = kinkHalfArc[0];
  if (k0 && k0.kind === "arc" && !(k0.angle > 0)) {
    throw new Error(`Track ${spec.id}: kink spirals are too long for the kink angle`);
  }
  const list = (back: number): TrackSegmentDef[] => [
    ...kinkHalfArc,
    ...kinkSpiral,
    straight(spec.frontStraight),
    turnSpiral,
    turnArc,
    turnSpiral,
    straight(back),
    turnSpiral,
    turnArc,
    turnSpiral,
    straight(spec.frontStraight),
    ...kinkSpiral,
    ...kinkHalfArc,
  ];
  // The oval is mirror-symmetric about the line through the start point at right angles to
  // the track, so it closes when the middle of the back straight lies on that line: the
  // back straight is twice the distance the first half travels along the start heading.
  const half = kinkHalfArc.length + kinkSpiral.length + 4;
  const first = traceSegments({ x: 0, y: 0, heading: 0 }, list(1), half);
  const back = 2 * first.end.x;
  const segments = list(back);
  const start = { x: 0, y: -first.end.y / 2, heading: 0 };
  const lengthOf = (seg: TrackSegmentDef) =>
    seg.kind === "arc" ? abs(seg.angle) * seg.radius : seg.length;
  const kinkHalf = [...kinkHalfArc, ...kinkSpiral].reduce((a, seg) => a + lengthOf(seg), 0);
  const turnLength = 2 * turn.spiral + lengthOf(turnArc);
  const turn1Start = kinkHalf + spec.frontStraight;
  const backStraightStart = turn1Start + turnLength;
  const def: TrackDef = {
    id: spec.id,
    name: spec.name,
    width: spec.width,
    start,
    bankingTransition: 0,
    apronWidth: spec.apronWidth,
    wallHeight: spec.wallHeight,
    segments,
    checkpoints: ovalCheckpoints(segments, spec.finalGateBeforeLine),
    ...(spec.ai ? { ai: spec.ai } : {}),
    ...(spec.tyreWear !== undefined ? { tyreWear: spec.tyreWear } : {}),
  };
  return {
    def,
    layout: {
      turn1Start,
      turn1ArcStart: turn1Start + turn.spiral,
      turn1Apex: turn1Start + turnLength / 2,
      turn1ArcEnd: turn1Start + turnLength - turn.spiral,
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
