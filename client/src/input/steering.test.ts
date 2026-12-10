import { describe, expect, it } from "vitest";
import { type DigitalControls, digitalToCarInput, KEYBOARD_STEERING } from "./steering.js";

const none: DigitalControls = { left: false, right: false, throttle: false, brake: false };
const steerOf = (controls: Partial<DigitalControls>) =>
  digitalToCarInput({ ...none, ...controls }).steer;

describe("digitalToCarInput: snap steering (prompt 13)", () => {
  it("maps throttle and brake keys to full values", () => {
    const input = digitalToCarInput({ ...none, throttle: true, brake: true });
    expect(input.throttle).toBe(1);
    expect(input.brake).toBe(1);
  });

  it("a held key gives the snap angle at once, letting go gives straight at once", () => {
    expect(steerOf({ right: true })).toBe(KEYBOARD_STEERING.snapAngle);
    expect(steerOf({ left: true })).toBe(-KEYBOARD_STEERING.snapAngle);
    expect(steerOf({})).toBe(0);
  });

  it("holding longer never steers more: every step of a hold gives the same steering", () => {
    const held = Array.from({ length: 120 }, () => steerOf({ right: true }));
    expect(new Set(held)).toEqual(new Set([KEYBOARD_STEERING.snapAngle]));
  });

  it("both keys held: straight; switching keys goes straight to the other side", () => {
    expect(steerOf({ left: true, right: true })).toBe(0);
    expect(steerOf({ left: true })).toBe(-KEYBOARD_STEERING.snapAngle);
    expect(steerOf({ right: true })).toBe(KEYBOARD_STEERING.snapAngle);
  });

  it("the snap angle is a share of full lock", () => {
    expect(KEYBOARD_STEERING.snapAngle).toBeGreaterThan(0);
    expect(KEYBOARD_STEERING.snapAngle).toBeLessThanOrEqual(1);
  });

  it("takes a custom snap angle", () => {
    expect(digitalToCarInput({ ...none, left: true }, { snapAngle: 0.5 }).steer).toBe(-0.5);
  });
});
