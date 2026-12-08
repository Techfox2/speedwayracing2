import { FIXED_DT } from "@game/shared";
import { describe, expect, it } from "vitest";
import {
  type DigitalControls,
  digitalToCarInput,
  KEYBOARD_STEERING,
  keyboardSteerRate,
} from "./steering.js";

const none: DigitalControls = { left: false, right: false, throttle: false, brake: false };

function hold(controls: DigitalControls, steps: number, start = 0, speed = 0): number {
  let steer = start;
  for (let i = 0; i < steps; i++) {
    steer = digitalToCarInput(controls, steer, FIXED_DT, speed).steer;
  }
  return steer;
}

describe("digitalToCarInput", () => {
  it("maps throttle and brake keys to full values", () => {
    const input = digitalToCarInput({ ...none, throttle: true, brake: true }, 0, FIXED_DT, 0);
    expect(input.throttle).toBe(1);
    expect(input.brake).toBe(1);
  });

  it("ramps steering instead of snapping to full lock", () => {
    const first = digitalToCarInput({ ...none, right: true }, 0, FIXED_DT, 0).steer;
    expect(first).toBeCloseTo(KEYBOARD_STEERING.steerRate * FIXED_DT);
    expect(hold({ ...none, right: true }, 60)).toBe(1);
    expect(hold({ ...none, left: true }, 60)).toBe(-1);
  });

  it("returns to centre when released, faster than it steers in", () => {
    const steps = Math.ceil(1 / (KEYBOARD_STEERING.returnRate * FIXED_DT));
    expect(hold(none, steps, 1)).toBe(0);
  });

  it("ramps more slowly at speed, so a tap at racing speed is a lane change (H3)", () => {
    expect(keyboardSteerRate(0, KEYBOARD_STEERING)).toBe(KEYBOARD_STEERING.steerRate);
    expect(keyboardSteerRate(-KEYBOARD_STEERING.highSpeed, KEYBOARD_STEERING)).toBe(
      KEYBOARD_STEERING.highSpeedSteerRate,
    );
    expect(keyboardSteerRate(200, KEYBOARD_STEERING)).toBe(KEYBOARD_STEERING.highSpeedSteerRate);
    const halfSecond = 30;
    expect(hold({ ...none, right: true }, halfSecond, 0, 75)).toBeCloseTo(0.5);
    expect(hold({ ...none, right: true }, halfSecond, 0, 0)).toBe(1);
  });

  it("returns to centre at the same rate at any speed", () => {
    const steps = Math.ceil(1 / (KEYBOARD_STEERING.returnRate * FIXED_DT));
    expect(hold(none, steps, 1, 75)).toBe(0);
  });

  it("cancels out when both directions are held", () => {
    expect(hold({ ...none, left: true, right: true }, 30)).toBe(0);
  });
});
