import { describe, expect, it } from "vitest";
import { STOCK_CAR } from "../car/stock.js";
import { buildTrackSpec } from "../track/builder.js";
import { PROVING_OVAL } from "../track/proving-oval.js";
import { halfWidthAt, kerbAt } from "../track/road.js";
import { TRACK_TEMPLATES } from "../track/templates.js";
import { buildTrack } from "../track/track.js";
import type { TrackPoint } from "./laps.js";
import { racePositions } from "./race.js";
import {
  beyondTrackLimits,
  NO_TRACK_LIMITS,
  TRACK_LIMIT_MIN_CUT,
  TRACK_LIMIT_PENALTY_SECONDS,
  TRACK_LIMIT_WARNINGS_PER_PENALTY,
  type TrackLimitState,
  trackLimitPenaltySeconds,
  updateTrackLimits,
} from "./track-limits.js";

const course = buildTrackSpec(TRACK_TEMPLATES["road-course"]());
const track = course.track;
const hw = STOCK_CAR.halfWidth;
/** Turn 1 is a left: its inside is the left (negative lateral). */
const turn1 = course.layout[1] as { s0: number; s1: number; arcStart?: number; arcEnd?: number };

/** Lateral offset that puts the whole car `extra` metres past the kerb on `side`. */
function pastKerb(s: number, side: "left" | "right", extra = 1): number {
  const d = halfWidthAt(track, s) + kerbAt(track, s, side) + hw + extra;
  return side === "left" ? -d : d;
}

/** Drives a path of points through the limit rules, one point a metre. */
function drive(path: readonly TrackPoint[], start: TrackLimitState = NO_TRACK_LIMITS) {
  let state = start;
  for (let i = 1; i < path.length; i++) {
    state = updateTrackLimits(
      state,
      track,
      path[i - 1] as TrackPoint,
      path[i] as TrackPoint,
      hw,
      i,
    );
  }
  return state;
}

/** Through Turn 1's arc: on the track, then `lateral(s)` between `from` and `to`, then back. */
function through(from: number, to: number, lateral: (s: number) => number): TrackPoint[] {
  const a = (turn1.arcStart ?? turn1.s0) - 20;
  const b = (turn1.arcEnd ?? turn1.s1) + 20;
  const path: TrackPoint[] = [];
  for (let s = a; s <= b; s += 1) {
    path.push({ s, lateral: s >= from && s < to ? lateral(s) : 0 });
  }
  return path;
}

describe("track limits (prompt 14)", () => {
  const apexFrom = turn1.arcStart ?? turn1.s0;

  it("never apply on an oval (it has no road data)", () => {
    expect(beyondTrackLimits(buildTrack(PROVING_OVAL), { s: 100, lateral: -40 }, hw)).toBe(false);
  });

  it("the kerb is still inside the limits; the whole car past it is beyond", () => {
    const s = apexFrom + 5;
    const kerb = kerbAt(track, s, "left");
    expect(kerb).toBeGreaterThan(0);
    // One wheel on the kerb's far edge is fine.
    const onKerb = -(halfWidthAt(track, s) + kerb + hw - 0.5);
    expect(beyondTrackLimits(track, { s, lateral: onKerb }, hw)).toBe(false);
    expect(beyondTrackLimits(track, { s, lateral: pastKerb(s, "left") }, hw)).toBe(true);
  });

  it("cutting the inside of a turn is a warning once back on track", () => {
    const state = drive(through(apexFrom, apexFrom + 30, (s) => pastKerb(s, "left")));
    expect(state.warnings).toBe(1);
    expect(state.penalties).toBe(0);
    expect(state.beyond).toBe(false);
  });

  it("running wide on the outside is not a cut, nor is a brief touch", () => {
    expect(drive(through(apexFrom, apexFrom + 30, (s) => pastKerb(s, "right"))).warnings).toBe(0);
    const brief = TRACK_LIMIT_MIN_CUT - 2;
    expect(drive(through(apexFrom, apexFrom + brief, (s) => pastKerb(s, "left"))).warnings).toBe(0);
  });

  it(`every ${TRACK_LIMIT_WARNINGS_PER_PENALTY}rd warning is a ${TRACK_LIMIT_PENALTY_SECONDS} s penalty`, () => {
    const cut = through(apexFrom, apexFrom + 30, (s) => pastKerb(s, "left"));
    let state = NO_TRACK_LIMITS;
    for (let lap = 1; lap <= 2 * TRACK_LIMIT_WARNINGS_PER_PENALTY; lap++) {
      state = drive(cut, state);
      expect(state.warnings).toBe(lap);
      expect(state.penalties).toBe(Math.floor(lap / TRACK_LIMIT_WARNINGS_PER_PENALTY));
    }
    expect(trackLimitPenaltySeconds(state)).toBe(2 * TRACK_LIMIT_PENALTY_SECONDS);
  });

  it("a penalty counts in the finishing order", () => {
    const entries = [
      { finishStep: 1000, lapsCompleted: 3, lapDistance: 0, penaltySteps: 180 },
      { finishStep: 1100, lapsCompleted: 3, lapDistance: 0 },
    ];
    expect(racePositions(entries)).toEqual([2, 1]);
  });
});
