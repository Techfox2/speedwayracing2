/**
 * Track limits (prompt 14 part 2, docs/game-design/game-modes.md). Pure and deterministic,
 * like the lap rules: the server re-runs them on the same inputs.
 *
 * Only on road courses (tracks with `TrackDef.road`): an oval's infield is grass and its
 * checkpoints already void a cut lap (open question on oval aprons, see the docs).
 *
 * A car is **beyond the limits** when its whole width is past the outer edge of the kerb
 * (or of the racing surface, where there is no kerb). It **cuts a corner** when, while
 * beyond the limits on the INSIDE of a turn, it covers at least `TRACK_LIMIT_MIN_CUT` m of
 * track distance: running wide on the outside of a turn costs time by itself, so it is not
 * a cut, and the minimum keeps a wheel dropped over a kerb for a moment from counting.
 * Each cut is a **warning**; every `TRACK_LIMIT_WARNINGS_PER_PENALTY`th warning adds
 * `TRACK_LIMIT_PENALTY_SECONDS` to the car's race time.
 */
import { abs, max } from "../math/index.js";
import { onPitSurface } from "../track/pit.js";
import { halfWidthAt, kerbAt } from "../track/road.js";
import { curvatureAt } from "../track/track.js";
import type { Track } from "../track/types.js";
import type { TrackPoint } from "./laps.js";

/** Track distance (m) covered beyond the limits on the inside of a turn that is a cut. */
export const TRACK_LIMIT_MIN_CUT = 5;
/** Bends tighter than this (1/m, radius 600 m) count as turns for corner cutting. */
export const TRACK_LIMIT_TURN_CURVATURE = 1 / 600;
/** Every this many warnings adds a time penalty (the third, the sixth, ...). */
export const TRACK_LIMIT_WARNINGS_PER_PENALTY = 3;
/** Time added to the race time per penalty, s. */
export const TRACK_LIMIT_PENALTY_SECONDS = 3;
/** Larger moves in one step are not driving (see laps.ts `MAX_STEP_DISTANCE`), m. */
const MAX_STEP = 20;

export interface TrackLimitState {
  /** The car is beyond the limits now. */
  readonly beyond: boolean;
  /** Track distance covered beyond the limits on the inside of a turn in this excursion, m. */
  readonly cut: number;
  /** Warnings so far in the race. */
  readonly warnings: number;
  /** Time penalties so far (each `TRACK_LIMIT_PENALTY_SECONDS`). */
  readonly penalties: number;
  /** Step of the latest warning (for the HUD), or -1. */
  readonly lastWarningStep: number;
}

export const NO_TRACK_LIMITS: TrackLimitState = {
  beyond: false,
  cut: 0,
  warnings: 0,
  penalties: 0,
  lastWarningStep: -1,
};

/** True if a car `halfWidth` wide at `point` is wholly beyond the kerb (or track edge). */
export function beyondTrackLimits(track: Track, point: TrackPoint, halfWidth: number): boolean {
  // TODO(open-question #54): ovals have no track limits (their apron drives like grass).
  if (!track.def.road) return false;
  // The pit lane and its entry and exit are not off the track (prompt 15).
  if (track.def.pit !== undefined && onPitSurface(track, point.s, point.lateral)) return false;
  const side = point.lateral < 0 ? "left" : "right";
  const limit = halfWidthAt(track, point.s) + kerbAt(track, point.s, side);
  return abs(point.lateral) - halfWidth > limit;
}

/** True if `point` is on the inside of a turn (the side the track turns towards). */
function insideOfTurn(track: Track, point: TrackPoint): boolean {
  const k = curvatureAt(track, point.s);
  // A left turn (k > 0) has its inside on the left (negative lateral).
  return abs(k) >= TRACK_LIMIT_TURN_CURVATURE && k * point.lateral < 0;
}

/** Advances a car's track-limit state by one step from `prev` to `next`. */
export function updateTrackLimits(
  state: TrackLimitState,
  track: Track,
  prev: TrackPoint,
  next: TrackPoint,
  halfWidth: number,
  step: number,
): TrackLimitState {
  if (!track.def.road) return state;
  const beyond = beyondTrackLimits(track, next, halfWidth);
  let d = next.s - prev.s;
  if (d < -track.length / 2) d += track.length;
  if (d > track.length / 2) d -= track.length;
  const forward = abs(d) <= MAX_STEP ? max(0, d) : 0;
  if (beyond) {
    const cut = insideOfTurn(track, next) ? state.cut + forward : state.cut;
    return state.beyond && cut === state.cut ? state : { ...state, beyond, cut };
  }
  if (!state.beyond) return state;
  // Back within the limits: a cut is a warning.
  if (state.cut < TRACK_LIMIT_MIN_CUT) return { ...state, beyond: false, cut: 0 };
  const warnings = state.warnings + 1;
  const penalties =
    warnings % TRACK_LIMIT_WARNINGS_PER_PENALTY === 0 ? state.penalties + 1 : state.penalties;
  return { beyond: false, cut: 0, warnings, penalties, lastWarningStep: step };
}

/** Time penalty of a car so far, s. */
export function trackLimitPenaltySeconds(state: TrackLimitState): number {
  return state.penalties * TRACK_LIMIT_PENALTY_SECONDS;
}
