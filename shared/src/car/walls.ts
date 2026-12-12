/**
 * Where the walls are for a car (ADR 0003): the limits on the lateral offset of a car's
 * centre at a point of the track, used by the physics step and by the contact pass, so both
 * keep cars inside the same walls. Pure.
 *
 * An oval has one wall at the outer edge of the racing surface; a road course a barrier on
 * each side (../track/road.ts). Where a track has a pit lane (prompt 15, ../track/pit.ts) the
 * pit wall and the garage wall add their limits, which depend on which side of the pit wall
 * the car was (`prevLateral`); on a road course they replace the barrier on the pit side.
 */
import { max, min } from "../math/index.js";
import { pitWallBounds } from "../track/pit.js";
import { barrierLateral } from "../track/road.js";
import type { Track } from "../track/types.js";

export interface WallBounds {
  /** Lowest lateral offset the car's centre may have (−∞ = no wall on the left). */
  readonly lower: number;
  /** Highest lateral offset (+∞ = no wall on the right). */
  readonly upper: number;
}

/**
 * Limits on the lateral offset of the centre of a car `halfWidth` wide at track distance
 * `s`; `prevLateral` is where its centre was before this move (only read near a pit lane).
 */
export function wallBounds(
  track: Track,
  s: number,
  prevLateral: number,
  halfWidth: number,
): WallBounds {
  const road = track.def.road !== undefined;
  let upper = road ? barrierLateral(track, s, "right") - halfWidth : track.halfWidth - halfWidth;
  let lower = road ? barrierLateral(track, s, "left") + halfWidth : Number.NEGATIVE_INFINITY;
  if (track.def.pit === undefined) return { lower, upper };
  const pit = pitWallBounds(track, s, prevLateral, halfWidth);
  if (pit === undefined) return { lower, upper };
  if (pit.replacesSide === "right") {
    // A road course's right-hand barrier gives way to the pit lane's walls (an oval keeps its
    // outer wall: its pit lane is always on the inside).
    upper = road ? pit.upper : min(upper, pit.upper);
    lower = max(lower, pit.lower);
  } else {
    lower = road ? pit.lower : max(lower, pit.lower);
    upper = min(upper, pit.upper);
  }
  return { lower, upper };
}
