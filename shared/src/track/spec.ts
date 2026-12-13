/**
 * Track specs (ADR 0011, docs/game-design/tracks.md "How to add a track"). A spec is the only
 * source of truth for a track: a list of high-level pieces (straights, turns, kinks) plus the
 * width, apron, walls, checkpoint rule, series, lap choices, wear factor and venue theme. The
 * builder (./builder.ts) turns it into the `TrackDef` and layout data the game reads; those
 * are build output and never edited by hand.
 *
 * A spec is plain data (no functions, no class instances), so the track editor can read and
 * write it as JSON; the spec files in ./specs/ are typed TypeScript so the compiler checks
 * them and a reviewer can read them.
 *
 * Conventions: lengths in metres, angles and banking in degrees. Pieces run in driving order
 * from the start/finish line. A left turn turns counter-clockwise seen from above.
 */
import type { RunoffSurface, TrackAiTuning, TrackType, VenueTheme } from "./types.js";

/** Run-off on one side: its surface and the distance from the track edge to the barrier. */
export interface RunoffSpec {
  readonly surface: RunoffSurface;
  /** Distance from the edge of the racing surface to the barrier face, m. */
  readonly width: number;
}

/**
 * Road-course settings of a piece (prompt 14 part 2). All optional: a piece without them
 * uses the spec's `road` defaults.
 */
export interface RoadPieceFields {
  /** Racing-surface width along this piece, m (eases from the neighbours' widths). */
  readonly width?: number;
  /** Height of the centreline at the end of this piece, m (eases from the last one set). */
  readonly elevation?: number;
  /** Kerbs on this piece (default: "both" on turns and kinks, "none" on straights). */
  readonly kerbs?: "none" | "inside" | "outside" | "both";
  /**
   * Run-off overrides: by side, or (turns only) by the inside and outside of the turn.
   * A side and a turn side both given: the turn side wins.
   */
  readonly runoff?: {
    readonly left?: Partial<RunoffSpec>;
    readonly right?: Partial<RunoffSpec>;
    readonly inside?: Partial<RunoffSpec>;
    readonly outside?: Partial<RunoffSpec>;
  };
}

/**
 * A spec's road-course defaults. A spec with `road` gets kerbs, run-off and barriers on both
 * sides (and may use the pieces' width and elevation); a spec without it is an oval (one
 * outer wall at the edge).
 */
export interface RoadSpec {
  /** Kerb width, m. */
  readonly kerbWidth: number;
  /** Default run-off on both sides. */
  readonly runoff: RunoffSpec;
  /** Width changes ease over this length, centred on the piece boundary, m (default 40). */
  readonly widthBlend?: number;
  /** Barrier distance changes ease over this length, m (default 40). */
  readonly barrierBlend?: number;
}

/** A straight. */
export interface StraightPiece extends RoadPieceFields {
  readonly kind: "straight";
  readonly length: number;
  /**
   * Banking of the straight, degrees: positive raises the right-hand edge (the outside of a
   * counter-clockwise oval). Default 0.
   */
  readonly bankingDeg?: number;
  /**
   * Automatic closing (see the builder): "along" adjusts this straight's length so the loop
   * closes along its direction; "across" adjusts a second, non-parallel straight for the
   * other direction. A spec has at most one of each.
   */
  readonly close?: "along" | "across";
  /** Name shown in the editor and the report (optional). */
  readonly label?: string;
}

/** A turn: an optional spiral in, a constant-radius arc and an optional spiral out. */
export interface TurnPiece extends RoadPieceFields {
  /** "kink": a gentle bend, listed as a kink rather than a corner (otherwise the same). */
  readonly kind: "turn" | "kink";
  readonly direction: "left" | "right";
  /** Radius of the arc (its tightest part), m. */
  readonly radius: number;
  /**
   * How far the whole turn turns, degrees, spirals included. Leave it out and set
   * `closesHeading` to let the builder choose it so the loop's heading closes.
   */
  readonly angleDeg?: number;
  /**
   * The builder sets this turn's angle so the total turning of the loop is exactly 360°
   * (shared equally by every turn with this flag).
   */
  readonly closesHeading?: boolean;
  /** Banking of the arc, degrees: positive raises the outside of the turn. */
  readonly bankingDeg: number;
  /**
   * Length of the spiral (easement) into and out of the arc, m; 0 or left out = none.
   * Between two turns that meet directly the two spirals become one, from one arc's
   * curvature to the other's.
   */
  readonly spiralIn?: number;
  readonly spiralOut?: number;
  readonly label?: string;
}

export type PieceSpec = StraightPiece | TurnPiece;

/** Checkpoints from the layout, or a fixed list (distances along the lap, m). */
export type CheckpointSpec =
  | {
      /**
       * The line, the apex of every turn of 60° or more, the middle of every stretch between
       * two such turns, and a last gate this far before the line.
       */
      readonly auto: { readonly finalGateBeforeLine: number };
    }
  | { readonly at: readonly number[] };

/**
 * An oval described by a few numbers (the oval template, ./templates.ts): two turns with
 * spirals in and out, an optional tri-oval kink in the middle of the front straight, and the
 * back straight's length worked out so the loop closes. The builder expands it into pieces.
 */
export interface OvalTemplateSpec {
  readonly straightBankingDeg: number;
  /**
   * Straight between the line (or the end of the kink) and turn 1, m; the same length runs
   * from turn 2 to the line (or to the kink).
   */
  readonly frontStraight: number;
  readonly turn: {
    /** Radius of the arc (the tightest part), m. */
    readonly radius: number;
    /** Length of each spiral, m. */
    readonly spiral: number;
    /** Banking of the arc, degrees. */
    readonly bankingDeg: number;
  };
  /** A tri-oval kink: a gentle left bend centred on the line. */
  readonly kink?: {
    readonly radius: number;
    readonly spiral: number;
    readonly bankingDeg: number;
    /** How far the whole kink turns, degrees. Each turn turns 180° minus half of it. */
    readonly angleDeg: number;
  };
}

/**
 * A pit lane (prompt 15, ./pit.ts): a paved lane on one side of the track with a speed limit
 * and a box per car, behind a pit wall. It leaves the track `entry` m before the start/finish
 * line, runs over the line (the timing line reaches across it) and is back on the track
 * `exit` m after it. The pit-in line (limiter on, start of the pit wall) is `taper` m after
 * the entry; the boxes follow, then the pit-out line (limiter off); the wall runs on through
 * the exit.
 */
export interface PitLaneSpec {
  /** The track's side the lane is on: the infield of an oval, the pit side of a road course. */
  readonly side: "left" | "right";
  /** Where the lane leaves the track, m before the start/finish line. */
  readonly entry: number;
  /** Where it is back on the track, m after the line. */
  readonly exit: number;
  /** Speed limit between the pit-in and pit-out lines, km/h. */
  readonly speedLimitKmh: number;
  /** Boxes, one per car (12 for a full grid). */
  readonly boxes: number;
  /** Length of the entry and of the exit, m (default 60). */
  readonly taper?: number;
  /** Track edge to the pit wall, m (default 3). */
  readonly wallGap?: number;
  /** Pit wall to garage wall, m (default 12): the fast lane, then the boxes. */
  readonly laneWidth?: number;
  /** Length of a box, m (default 13). */
  readonly boxSpacing?: number;
}

/** Lap choices aimed at about 1.5, 3 and 5 minutes of racing, and the default. */
export interface LapChoices {
  readonly choices: readonly number[];
  readonly default: number;
}

export interface TrackSpec {
  /** Lowercase-hyphen id, unique in the roster. */
  readonly id: string;
  /** Display name (original, fictional). */
  readonly name: string;
  readonly type: TrackType;
  /**
   * The series the track belongs to (its home series: "open" for the street circuit, "gt"
   * for the hill road course of prompt 17), or "practice" for the practice track. Which
   * classes race here follows the lap choices.
   */
  readonly series: "stock" | "open" | "gt" | "practice";
  /** Racing surface width, m. */
  readonly width: number;
  /** Paved apron inside the racing surface, m. */
  readonly apronWidth: number;
  /** Wall height, m. */
  readonly wallHeight: number;
  /** Banking blend where a straight meets an arc with no spiral, m (default 0). */
  readonly bankingTransition?: number;
  /** Start pose of the centreline (default: the origin, heading east). */
  readonly start?: { readonly x: number; readonly y: number; readonly heading: number };
  /** The track's pieces in driving order (leave out when `oval` is given). */
  readonly pieces?: readonly PieceSpec[];
  /** The oval template's numbers instead of pieces. */
  readonly oval?: OvalTemplateSpec;
  readonly checkpoints: CheckpointSpec;
  /** SRL Stock (or practice) lap choices; a track hosts SRL Stock races only if it has them. */
  readonly laps?: LapChoices;
  /** SRL Open lap choices; a track hosts SRL Open races only if it has them. */
  readonly openLaps?: LapChoices;
  /** SRL GT lap choices (prompt 17); a track hosts SRL GT races only if it has them. */
  readonly gtLaps?: LapChoices;
  readonly ai?: TrackAiTuning;
  /** Tyre wear factor of the surface (1 = the Proving Oval's). */
  readonly tyreWear?: number;
  /** The race's High tyre-wear multiplier here (`TrackData.highTyreWear`, prompt 16). */
  readonly highTyreWear?: number;
  /** Road-course features (kerbs, run-off, barriers both sides, width, elevation). */
  readonly road?: RoadSpec;
  /** The pit lane (prompt 15); leave out for a track without one. */
  readonly pit?: PitLaneSpec;
  readonly venue: VenueTheme;
}
