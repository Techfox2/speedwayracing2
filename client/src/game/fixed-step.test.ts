import { FIXED_DT } from "@game/shared";
import { describe, expect, it } from "vitest";
import { advanceClock, MAX_FRAME_SECONDS } from "./fixed-step.js";

describe("advanceClock", () => {
  it("runs one step per 1/60 s and carries the remainder", () => {
    const r = advanceClock(0, FIXED_DT * 2.5);
    expect(r.steps).toBe(2);
    expect(r.accumulator).toBeCloseTo(FIXED_DT * 0.5);
    expect(r.alpha).toBeCloseTo(0.5);
  });

  it("averages to 60 steps per second at any frame rate", () => {
    for (const fps of [30, 60, 75, 144]) {
      let acc = 0;
      let steps = 0;
      for (let i = 0; i < fps * 10; i++) {
        const r = advanceClock(acc, 1 / fps);
        acc = r.accumulator;
        steps += r.steps;
      }
      expect(Math.abs(steps - 600)).toBeLessThanOrEqual(1);
    }
  });

  it("clamps long gaps so it never runs hundreds of steps", () => {
    const r = advanceClock(0, 30);
    expect(r.steps).toBe(Math.floor(MAX_FRAME_SECONDS / FIXED_DT));
    expect(r.dropped).toBeCloseTo(30 - MAX_FRAME_SECONDS);
  });

  it("ignores negative or invalid frame times", () => {
    expect(advanceClock(0, -1).steps).toBe(0);
    expect(advanceClock(0, Number.NaN).steps).toBe(0);
  });
});
