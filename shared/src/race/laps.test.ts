import { describe, expect, it } from "vitest";
import { STEPS_PER_SECOND } from "../sim/timestep.js";
import { PROVING_OVAL } from "../track/proving-oval.js";
import { buildTrack } from "../track/track.js";
import {
  createLapProgress,
  gateCrossing,
  isWrongWay,
  type LapProgress,
  lapDistance,
  type TrackPoint,
  updateLapProgress,
  WRONG_WAY_STEPS,
} from "./laps.js";

const track = buildTrack(PROVING_OVAL);
const L = track.length;
const wrap = (s: number) => ((s % L) + L) % L;

/** Feeds a path of points (one per step) through updateLapProgress. */
function drive(points: readonly TrackPoint[], start = createLapProgress(0)): LapProgress {
  let progress = start;
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1] as TrackPoint;
    const next = points[i] as TrackPoint;
    progress = updateLapProgress(progress, track, prev, next, i);
  }
  return progress;
}

/** Points along the centreline from s0 to s1 (s1 may be past one lap), `ds` metres apart. */
function along(s0: number, s1: number, ds = 1, lateral = 0): TrackPoint[] {
  const pts: TrackPoint[] = [];
  const n = Math.round(Math.abs(s1 - s0) / ds);
  for (let i = 0; i <= n; i++) pts.push({ s: wrap(s0 + Math.sign(s1 - s0) * i * ds), lateral });
  return pts;
}

describe("checkpoints", () => {
  it("the proving oval has the start/finish line plus at least four gates", () => {
    expect(track.checkpoints[0]).toBe(0);
    expect(track.checkpoints.length).toBeGreaterThanOrEqual(5);
  });

  it("gates count crossings in both directions, only within the gate width", () => {
    const g = track.checkpoints[1] ?? 0;
    expect(gateCrossing(track, { s: g - 1, lateral: 0 }, { s: g + 0.5, lateral: 0 }, g)).toBe(1);
    expect(gateCrossing(track, { s: g + 0.5, lateral: 0 }, { s: g - 1, lateral: 0 }, g)).toBe(-1);
    expect(gateCrossing(track, { s: g - 1, lateral: -40 }, { s: g + 1, lateral: -40 }, g)).toBe(0);
    // The line at distance 0 is crossed across the wrap-around.
    expect(gateCrossing(track, { s: L - 0.5, lateral: 0 }, { s: 0.5, lateral: 0 }, 0)).toBe(1);
  });

  it("a jump in track distance (nearest point flipping across the infield) never counts", () => {
    const g = track.checkpoints[2] ?? 0;
    expect(gateCrossing(track, { s: g - 300, lateral: 5 }, { s: g + 1, lateral: 5 }, g)).toBe(0);
  });
});

describe("lap validation", () => {
  it("counts a normal lap that passes every gate in order", () => {
    const progress = drive(along(3, L + 3));
    expect(progress.lapsCompleted).toBe(1);
    expect(progress.laps).toEqual([{ steps: Math.ceil(L - 3), valid: true }]);
    expect(progress.nextCheckpoint).toBe(1);
  });

  it("does not count a lap that cuts the infield and misses a gate", () => {
    const cp1 = track.checkpoints[1] ?? 0;
    const cp2 = track.checkpoints[2] ?? 0;
    // Front straight, then off across the infield (far inside every gate), rejoining on
    // the back straight before gate 2, then the rest of the lap.
    const cut: TrackPoint[] = [
      ...along(3, 150),
      ...along(150, cp1 + 100, 1, -60),
      ...along(cp1 + 100, L + 3),
    ];
    expect(cp1 + 100).toBeLessThan(cp2);
    const progress = drive(cut);
    expect(progress.lapsCompleted).toBe(0);
    expect(progress.laps).toHaveLength(1);
    expect(progress.laps[0]?.valid).toBe(false);
  });

  it("does not count reversing over the line and driving back across it", () => {
    const wobble = [...along(3, -20), ...along(-20, 30)];
    const progress = drive(wobble);
    expect(progress.lapsCompleted).toBe(0);
    expect(progress.laps).toHaveLength(0);
  });

  it("does not count a lap twice by reversing over the line right after finishing it", () => {
    const path = [...along(3, L + 3), ...along(L + 3, L - 20), ...along(L - 20, L + 30)];
    const progress = drive(path);
    expect(progress.lapsCompleted).toBe(1);
    expect(progress.laps).toHaveLength(1);
  });

  it("a gate passed backwards has to be passed again", () => {
    const cp1 = track.checkpoints[1] ?? 0;
    const progress = drive([...along(3, cp1 + 10), ...along(cp1 + 10, cp1 - 10)]);
    expect(progress.nextCheckpoint).toBe(1);
  });
});

describe("wrong way", () => {
  const backwards = (steps: number) => along(500, 500 - (steps * 6) / STEPS_PER_SECOND, 0.1);

  it("is shown after a second of driving backwards along the track", () => {
    expect(isWrongWay(drive(backwards(WRONG_WAY_STEPS)))).toBe(true);
    expect(isWrongWay(drive(backwards(WRONG_WAY_STEPS - 1)))).toBe(false);
  });

  it("clears as soon as the car moves forwards again", () => {
    const back = backwards(2 * WRONG_WAY_STEPS);
    const last = back[back.length - 1] as TrackPoint;
    expect(isWrongWay(drive([...back, { s: last.s + 0.1, lateral: 0 }]))).toBe(false);
  });
});

describe("lapDistance", () => {
  it("measures progress but never past the next gate still to pass", () => {
    const start = createLapProgress(0);
    expect(lapDistance(track, start, { s: 100, lateral: 0 })).toBe(100);
    // Behind the line at the start counts as zero, not as almost a full lap.
    expect(lapDistance(track, start, { s: L - 5, lateral: 0 })).toBe(0);
    // Far beyond gate 1 without having passed it: capped at gate 1.
    expect(lapDistance(track, start, { s: 800, lateral: 0 })).toBe(track.checkpoints[1]);
  });
});
