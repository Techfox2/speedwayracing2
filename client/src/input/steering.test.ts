import { FIXED_DT } from "@game/shared";
import { describe, expect, it } from "vitest";
import { type DigitalControls, digitalToCarInput, KEYBOARD_STEERING } from "./steering.js";

const none: DigitalControls = { left: false, right: false, throttle: false, brake: false };

function hold(controls: DigitalControls, steps: number, start = 0): number {
  let steer = start;
  for (let i = 0; i < steps; i++) steer = digitalToCarInput(controls, steer, FIXED_DT).steer;
  return steer;
}

describe("digitalToCarInput", () => {
  it("maps throttle and brake keys to full values", () => {
    const input = digitalToCarInput({ ...none, throttle: true, brake: true }, 0, FIXED_DT);
    expect(input.throttle).toBe(1);
    expect(input.brake).toBe(1);
  });

  it("ramps steering instead of snapping to full lock", () => {
    const first = digitalToCarInput({ ...none, right: true }, 0, FIXED_DT).steer;
    expect(first).toBeCloseTo(KEYBOARD_STEERING.steerRate * FIXED_DT);
    expect(hold({ ...none, right: true }, 60)).toBe(1);
    expect(hold({ ...none, left: true }, 60)).toBe(-1);
  });

  it("returns to centre when released, faster than it steers in", () => {
    const steps = Math.ceil(1 / (KEYBOARD_STEERING.returnRate * FIXED_DT));
    expect(hold(none, steps, 1)).toBe(0);
  });

  it("cancels out when both directions are held", () => {
    expect(hold({ ...none, left: true, right: true }, 30)).toBe(0);
  });
});
