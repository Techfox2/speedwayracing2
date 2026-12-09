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
