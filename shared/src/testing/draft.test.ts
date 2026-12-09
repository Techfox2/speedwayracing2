/**
 * Drafting targets D1–D3 (docs/game-design/cars.md). D4 (the handling targets still pass)
 * is handling.test.ts. Numbers: `pnpm bench:handling`.
 */
import { describe, expect, it } from "vitest";
import { draftAmount } from "../car/draft.js";
import { createCarState } from "../car/state.js";
import { STOCK_CAR } from "../car/stock.js";
import type { CarState } from "../car/types.js";
import { PROVING_OVAL } from "../track/proving-oval.js";
import { buildTrack } from "../track/track.js";
import { alongside, LATE_PULL_OUT, passed, runDraftBenchmark } from "./draft-bench.js";

const track = buildTrack(PROVING_OVAL);
const params = STOCK_CAR;
const bench = runDraftBenchmark(track, params);

function moving(s: number, lateral: number, speed = 70): CarState {
  const c = createCarState(track, s, lateral);
  return {
    ...c,
    speed,
    vx: speed * Math.cos(c.heading),
    vy: speed * Math.sin(c.heading),
  };
}

describe("draftAmount", () => {
  const ahead = moving(300, 0);
  it("is strongest right behind and fades with distance", () => {
    const close = draftAmount(moving(300 - 2 * params.halfLength - 1, 0), ahead, params);
    const mid = draftAmount(moving(300 - 2 * params.halfLength - 14, 0), ahead, params);
    const far = draftAmount(moving(300 - 2 * params.halfLength - 30, 0), ahead, params);
    expect(close).toBeGreaterThan(0.9);
    expect(mid).toBeGreaterThan(0.2);
    expect(mid).toBeLessThan(close);
    expect(far).toBe(0);
  });
  it("fades to nothing sideways and is zero in front", () => {
    const back = 300 - 2 * params.halfLength - 5;
    expect(draftAmount(moving(back, 1.5), ahead, params)).toBeLessThan(
      draftAmount(moving(back, 0), ahead, params),
    );
    expect(draftAmount(moving(back, 3), ahead, params)).toBe(0);
    expect(draftAmount(moving(310, 0), ahead, params)).toBe(0);
  });
  it("needs both cars moving", () => {
    const back = 300 - 2 * params.halfLength - 5;
    expect(draftAmount(moving(back, 0, 5), ahead, params)).toBe(0);
    expect(draftAmount(moving(back, 0), moving(300, 0, 5), params)).toBe(0);
  });
});

// "The back straight" here is the 400 m between the half-way points of the spirals either
// side of it (DRAFT_STRAIGHT_END in draft-bench.ts), and "the turn" is its end.
describe("D1: a close draft closes a 1–2 car-length gap on the back straight", () => {
  for (const { draft, noDraft } of bench.close) {
    it(`${draft.startLengths} car lengths: closes, pulls out and is alongside by the turn`, () => {
      expect(draft.pulledOutAt).toBeDefined();
      expect(alongside(draft.gapAtTurn, params)).toBe(true);
      // Without drafting the same car gains nothing.
      expect(noDraft.gapAtTurn).toBeGreaterThan(draft.startLengths * 2 * params.halfLength - 1);
    });
  }
});

describe("D2: pulling out late with a run passes; without a run staying behind is faster", () => {
  it("a run from the draft, pulled out late on the straight, completes the pass by the turn", () => {
    const run = bench.passWithRun;
    expect(run.pulledOutAt).toBeGreaterThanOrEqual(LATE_PULL_OUT);
    expect(passed(run.gapAtTurn, params)).toBe(true);
    // ... and is still at least alongside at the middle of the turn. (Since prompt 06 the
    // lead car no longer lifts in the turn, so the passing car on the longer outside line
    // stops gaining there: the pass has to be made on the straight.)
    expect(alongside(run.gapAtApex, params)).toBe(true);
  });
  it("without a run, pulling out leaves the car further back than staying in the draft", () => {
    expect(bench.pullOutNoRun.gapAtTurn).toBeGreaterThan(bench.stayBehindNoRun.gapAtTurn);
    expect(bench.pullOutNoRun.gapAtApex).toBeGreaterThan(bench.stayBehindNoRun.gapAtApex);
    expect(alongside(bench.pullOutNoRun.gapAtTurn, params)).toBe(false);
  });
});

describe("D3: a line of drafting cars laps faster than a car alone", () => {
  const [solo, two, three, four] = bench.lines;
  it("2 and 3 cars in line beat 1 car by at least 0.05 s a lap, without contact", () => {
    if (!solo || !two || !three || !four) throw new Error("missing line runs");
    expect(two.leadLapTime).toBeLessThan(solo.leadLapTime - 0.05);
    expect(three.leadLapTime).toBeLessThan(solo.leadLapTime - 0.05);
    // The pack draft (prompt 09, #44): a line of 3 is faster than a line of 2.
    expect(three.leadLapTime).toBeLessThan(two.leadLapTime);
    // ... and a line of 4 a little faster again, gaining less than the third car did.
    expect(four.leadLapTime).toBeLessThan(three.leadLapTime);
    expect(three.leadLapTime - four.leadLapTime).toBeLessThan(two.leadLapTime - three.leadLapTime);
    expect(four.contacts).toBe(0);
    // The whole line stays together: the last car laps as fast as the leader.
    expect(Math.abs(three.lastLapTime - three.leadLapTime)).toBeLessThan(0.05);
    expect(two.contacts + three.contacts).toBe(0);
  });
});
