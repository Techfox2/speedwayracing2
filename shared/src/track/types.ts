/**
 * Track data. A track is a closed centreline made of segments, plus a width and banking.
 * Coordinates are 2D metres on the ground plane: x to the east, y to the north.
 * Headings are radians, counter-clockwise from +x. "Lateral" offsets are measured to the
 * RIGHT of the direction of travel (on a counter-clockwise oval, right = outside).
 */

export type TrackSegmentDef =
  | {
      readonly kind: "straight";
      /** Length in metres. */
      readonly length: number;
      /** Banking angle in radians (outside edge higher). */
      readonly banking: number;
    }
  | {
      readonly kind: "arc";
      /** Centreline radius in metres. */
      readonly radius: number;
      /** Turned angle in radians: positive = left (counter-clockwise), negative = right. */
      readonly angle: number;
      /** Banking angle in radians (outside edge higher). */
      readonly banking: number;
    }
  | {
      /**
       * Spiral (transition curve, "easement"): its curvature changes linearly along its
       * length from the curvature of the segment before to that of the segment after, and
       * its banking blends between theirs along an eased curve, so curvature and banking
       * build up together into a turn and fade out together after it. Its neighbours must
       * be straights or arcs. It turns by (k_before + k_after) / 2 × length radians.
       */
      readonly kind: "spiral";
      /** Length in metres. */
      readonly length: number;
    };

export interface TrackDef {
  readonly id: string;
  /** Display name (original, fictional). */
  readonly name: string;
  /** Racing surface width in metres. The outer wall sits at the outer edge. */
  readonly width: number;
  /** Start pose of the centreline. Distance 0 along the track is the start/finish line. */
  readonly start: { readonly x: number; readonly y: number; readonly heading: number };
  /**
   * Distance in metres over which banking blends between neighbouring segments that meet
   * without a spiral between them, centred on the boundary, along an eased curve. Must not
   * be longer than any segment. Spirals carry their own banking change.
   */
  readonly bankingTransition: number;
  /**
   * Width in metres of the paved apron inside the racing surface. Its surface curves from
   * flat (meeting the infield) up to the banking at the inner edge, so there is no step in
   * height or slope. Shape only: the apron still drives like grass (open question #30).
   */
  readonly apronWidth: number;
  /** Wall height in metres (used for rendering). */
  readonly wallHeight: number;
  readonly segments: readonly TrackSegmentDef[];
  /**
   * Checkpoint gates as distances along the centreline, in metres, in driving order.
   * The first must be 0 (the start/finish line); a lap counts only if every gate is
   * passed in order. Each gate spans the racing surface plus a small margin.
   */
  readonly checkpoints: readonly number[];
  /**
   * Optional AI tuning for this track (general AI rules read these numbers; there is no
   * per-track AI code). Leaving a value out keeps the default.
   */
  readonly ai?: TrackAiTuning;
  /**
   * How hard this track's surface is on tyres (prompt 13, open question #50): multiplies the
   * race's `tyreWear` setting in `stepCar`, like rougher (more) or smoother (less) tarmac.
   * 1 = the Proving Oval's surface; leaving it out means 1. Part of the game rules (it
   * changes the simulation), so the server re-checks races with the same number.
   */
  readonly tyreWear?: number;
  /**
   * Road-course features (prompt 14 part 2): width changes, elevation, kerbs, run-off and
   * barriers on both sides. Leaving it out keeps the oval rules exactly (one outer wall at
   * the edge, grass inside, flat infield), so the ovals' data and hashes do not change.
   */
  readonly road?: RoadDef;
  /**
   * The pit lane (prompt 15, ./pit.ts): a paved lane beside the track on one side, behind a
   * pit wall, with a speed limit and a box per car. Leaving it out means no pit lane (the
   * track drives exactly as before).
   */
  readonly pit?: PitLaneDef;
}

/**
 * A track's pit lane (prompt 15; read through ./pit.ts). Distances are measured along the
 * centreline; widths and offsets sideways from the edge of the racing surface on `side`.
 * The lane leaves the track at `entry`, runs forward over the start/finish line and is back on
 * the track at `exit`.
 */
export interface PitLaneDef {
  /** The side of the track the lane is on (an oval's infield; a road course's pit side). */
  readonly side: "left" | "right";
  /** Where the lane leaves the racing surface, m along the lap. */
  readonly entry: number;
  /** Where it is back on the racing surface, m along the lap (ahead of `entry`, wrapping). */
  readonly exit: number;
  /**
   * Length of the entry and the exit, m: over it the lane eases from the track edge out to its
   * full offset (entry) and back (exit). The pit wall starts where the entry ends (the pit-in
   * line) and runs on through the exit until it meets the track edge.
   */
  readonly taper: number;
  /** Track edge to the pit wall's track-side face, m. */
  readonly wallGap: number;
  /** Thickness of the pit wall, m. */
  readonly wallThickness: number;
  /** Pit wall to the garage wall, m: the fast lane (inner half) and the boxes (outer half). */
  readonly laneWidth: number;
  /** Speed limit in the lane, m/s (between the pit-in and pit-out lines). */
  readonly speedLimit: number;
  /** Number of boxes (one per car of a full grid). */
  readonly boxes: number;
  /** Length of a box along the lane, m. */
  readonly boxSpacing: number;
}

/** Surface beyond the kerb, up to the barrier. */
export type RunoffSurface = "grass" | "gravel" | "paved";

/** A value at a distance along the track; values ease (smootherstep) from knot to knot. */
export interface RoadKnot {
  readonly s: number;
  readonly value: number;
}

/** One side of the track in a span: kerb, run-off and barrier. */
export interface RoadSide {
  /** Kerb width beyond the edge of the racing surface, m (0 = none). */
  readonly kerb: number;
  /** Surface from the kerb's outer edge to the barrier. */
  readonly runoff: RunoffSurface;
  /** Distance from the edge of the racing surface to the barrier face, m. */
  readonly barrier: number;
}

/** Road settings from `s0` up to the next span's `s0` (the last runs on round the line). */
export interface RoadSpan {
  readonly s0: number;
  readonly left: RoadSide;
  readonly right: RoadSide;
}

/** Road-course data of a track (see ./road.ts for how it is read). */
export interface RoadDef {
  /** Racing-surface width knots, m; empty = `TrackDef.width` everywhere. */
  readonly widths: readonly RoadKnot[];
  /** Centreline height knots, m; empty = flat at 0. */
  readonly elevation: readonly RoadKnot[];
  /** Kerbs, run-off and barriers, in order of `s0`; the first starts at 0. */
  readonly spans: readonly RoadSpan[];
  /** Length over which a barrier eases between two spans' distances, m. */
  readonly barrierBlend: number;
}

/** Track-specific numbers the AI driver reads (see ../ai/driver.ts). */
export interface TrackAiTuning {
  /**
   * Deceleration the AI plans with when slowing for a turn ahead, m/s² (default 4: it lifts
   * early and gently, enough on banking that holds nearly flat out). Tracks whose turns
   * need a real brake (a short oval) plan with more, or the AI lifts half a straight early.
   */
  readonly planDecel?: number;
  /**
   * Curvature (1/m) up to which the AI still treats the track as straight when it decides
   * on drafts and passes (default 0: any bend is a turn). A tri-oval kink that is taken flat
   * out is no reason to give up a pass.
   */
  readonly straightCurvature?: number;
}

/** Kinds of track, for menus and docs. */
export type TrackType =
  | "practice-oval"
  | "short-oval"
  | "tri-oval"
  | "superspeedway"
  | "flat-oval"
  | "egg-oval"
  | "roval"
  | "road-course"
  | "street-circuit";

/**
 * Environment of a venue. The client maps each to colours tuned to the palette (design
 * language, "Venue themes"); nothing here is a colour.
 */
export type VenueEnvironment = "parkland" | "desert" | "coastal" | "plains" | "city" | "woodland";

/** Scenery kinds placed around a venue (props in venue_props_01.glb). */
export type SceneryKind = "conifer" | "broadleaf" | "palm" | "cactus" | "rock" | "bush";

/**
 * A venue's identity: environment, scenery mix, grandstand sizes and the made-up sponsors on
 * its signs. Purely visual; read by the client's venue builder, never by the simulation.
 */
export interface VenueTheme {
  readonly environment: VenueEnvironment;
  /** Relative share of each scenery kind among the trees and plants placed (0 = none). */
  readonly scenery: Readonly<Record<SceneryKind, number>>;
  /** Grandstand sections (each 24 m long). */
  readonly grandstands: {
    /** Sections along the outside of the front straight, centred on the line. */
    readonly front: number;
    /** Sections round the outside of each turn. */
    readonly turns: number;
    /** Sections along the outside of the back straight (a short-track bowl). */
    readonly back: number;
    /** Tall sections (more rows) on the front straight: a superspeedway's main stand. */
    readonly tall: boolean;
  };
  /** Sponsor names on the billboards (made-up decal sponsors), at most six. */
  readonly sponsors: readonly string[];
  /** Water on the outside of the back straight (a coastal venue), m from the centreline. */
  readonly shoreDistance?: number;
}

/**
 * Everything about a track a race needs beyond its geometry: what it is, which series races
 * there, its race lengths and its venue. One object per track; the roster is in
 * ../race/config.ts.
 */
export interface TrackData {
  readonly def: TrackDef;
  readonly type: TrackType;
  /**
   * The series the track belongs to (its home series: "open" for the street circuit, "gt"
   * for the hill road course of prompt 17), or "practice" for the practice track. Which
   * classes race here follows the lap choices.
   */
  readonly series: "stock" | "open" | "gt" | "practice";
  /**
   * SRL Stock lap counts the player can choose from (aimed at about 1.5, 3 and 5 minutes of
   * racing), and the default. A track hosts SRL Stock races only if it has them (Port
   * Vellamy, a street circuit, is SRL Open only). TODO(open-question #6): final numbers come
   * from playtests.
   */
  readonly laps?: { readonly choices: readonly number[]; readonly default: number };
  /**
   * SRL Open lap choices (prompt 10), aimed at the same race lengths with the faster car.
   * A track hosts SRL Open races only if it has them (Dustvale Bowl is too tight: none).
   * TODO(open-question #6): final numbers come from playtests.
   */
  readonly openLaps?: { readonly choices: readonly number[]; readonly default: number };
  /**
   * SRL GT lap choices (prompt 17), aimed at the same race lengths. A track hosts SRL GT races
   * only if it has them. TODO(open-question #6): final numbers come from playtests.
   */
  readonly gtLaps?: { readonly choices: readonly number[]; readonly default: number };
  /**
   * The race's tyre wear multiplier at the High setting on this track (prompt 16, open
   * question #59), in place of `TYRE_WEAR_CHOICES.high`: High should mean a stop worth
   * considering in the track's longest race, and the tracks' surfaces wear differently
   * (`TrackDef.tyreWear`). Leaving it out keeps `TYRE_WEAR_CHOICES.high`.
   */
  readonly highTyreWear?: number;
  readonly venue: VenueTheme;
}

export interface Pose {
  readonly x: number;
  readonly y: number;
  readonly heading: number;
}

/** A segment with its precomputed start pose and position along the track. */
export interface BuiltSegment {
  readonly def: TrackSegmentDef;
  /** Distance along the track where this segment starts. */
  readonly s0: number;
  readonly length: number;
  readonly start: Pose;
  /** Signed curvature (1/m, positive = left) at the start and end of the segment. */
  readonly k0: number;
  readonly k1: number;
  /** Banking (radians) at the start and end; they differ only on a spiral. */
  readonly bank0: number;
  readonly bank1: number;
  /**
   * Spiral only: poses every `sampleStep` metres from the start (both ends included), and
   * a circle containing the whole segment, used to skip it quickly when projecting.
   * Empty / zero for straights and arcs.
   */
  readonly samples: readonly Pose[];
  readonly sampleStep: number;
  readonly boundX: number;
  readonly boundY: number;
  readonly boundRadius: number;
  /** Arc only: centre, start angle (from centre to start point) and turn direction (+1 left, -1 right). */
  readonly cx: number;
  readonly cy: number;
  readonly a0: number;
  readonly dir: number;
}

/** A track ready for use by physics and rendering. Create with `buildTrack`. */
export interface Track {
  readonly def: TrackDef;
  readonly length: number;
  readonly halfWidth: number;
  readonly segments: readonly BuiltSegment[];
  /** Checkpoint distances, validated (copied from the definition). */
  readonly checkpoints: readonly number[];
}

export interface TrackProjection {
  /** Distance along the track of the nearest centreline point, in [0, length). */
  readonly s: number;
  /** Signed offset from the centreline: positive = right of travel direction (outside). */
  readonly lateral: number;
  /** Heading of the centreline at that point. */
  readonly heading: number;
  readonly segmentIndex: number;
}
