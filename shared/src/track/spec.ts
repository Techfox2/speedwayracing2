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
import type { TrackAiTuning, TrackType, VenueTheme } from "./types.js";

/** A straight. */
export interface StraightPiece {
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
export interface TurnPiece {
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
  /** The series that races here, or "practice" for the practice track. */
  readonly series: "stock" | "practice";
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
  /** SRL Stock (or practice) lap choices. */
  readonly laps: LapChoices;
  /** SRL Open lap choices; a track hosts SRL Open races only if it has them. */
  readonly openLaps?: LapChoices;
  readonly ai?: TrackAiTuning;
  /** Tyre wear factor of the surface (1 = the Proving Oval's). */
  readonly tyreWear?: number;
  readonly venue: VenueTheme;
}
