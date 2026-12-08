import { describe, expect, it } from "vitest";
import { clamp, degToRad, moveTowards, PI, wrapAngle, wrapPositive } from "./index.js";

describe("math helpers", () => {
  it("wraps angles into [-PI, PI)", () => {
    expect(wrapAngle(0)).toBe(0);
    expect(wrapAngle(PI)).toBeCloseTo(-PI);
    expect(wrapAngle(3 * PI + 0.5)).toBeCloseTo(-PI + 0.5);
    expect(wrapAngle(-PI / 2)).toBeCloseTo(-PI / 2);
  });

  it("wraps positive values into [0, period)", () => {
    expect(wrapPositive(-1, 10)).toBe(9);
    expect(wrapPositive(25, 10)).toBe(5);
  });

  it("clamps and moves towards a target without overshooting", () => {
    expect(clamp(5, 0, 1)).toBe(1);
    expect(clamp(-5, 0, 1)).toBe(0);
    expect(moveTowards(10, 0, 3)).toBe(7);
    expect(moveTowards(1, 0, 3)).toBe(0);
    expect(moveTowards(-1, 0, 3)).toBe(0);
  });

  it("converts degrees to radians", () => {
    expect(degToRad(180)).toBe(PI);
  });
});
