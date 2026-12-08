import { describe, expect, it } from "vitest";
import { createCarMotion, TYRE_RADIUS, updateCarMotion } from "./car-motion.js";

const DT = 1 / 60;

function run(frames: number, pose: (i: number) => { speed: number; heading: number }) {
  const m = createCarMotion();
  for (let i = 0; i < frames; i++) updateCarMotion(m, pose(i), DT);
  return m;
}

describe("car motion (visual only)", () => {
  it("spins the wheels at speed / radius", () => {
    const m = createCarMotion();
    updateCarMotion(m, { speed: 10, heading: 0 }, 0.1);
    expect(m.wheelAngle).toBeCloseTo((10 * 0.1) / TYRE_RADIUS, 6);
  });

  it("stays level and straight at a constant speed on a straight", () => {
    const m = run(120, () => ({ speed: 60, heading: 0.3 }));
    expect(Math.abs(m.steer)).toBeLessThan(1e-9);
    expect(Math.abs(m.roll)).toBeLessThan(1e-9);
    expect(Math.abs(m.pitch)).toBeLessThan(1e-9);
    expect(m.braking).toBe(false);
  });

  it("steers left and leans right in a left turn", () => {
    // 60 m/s around a 300 m radius: yaw rate 0.2 rad/s to the left.
    const m = run(180, (i) => ({ speed: 60, heading: 0.2 * i * DT }));
    expect(m.steer).toBeGreaterThan(0);
    expect(m.steer).toBeCloseTo(Math.atan((0.2 * 2.72) / 60), 3);
    expect(m.roll).toBeGreaterThan(0);
    expect(m.roll).toBeLessThanOrEqual(0.05);
  });

  it("lights the brakes and dips the nose under hard braking", () => {
    const m = run(60, (i) => ({ speed: 70 - 25 * i * DT, heading: 0 }));
    expect(m.braking).toBe(true);
    expect(m.pitch).toBeLessThan(0);
  });

  it("does not light the brakes when coasting", () => {
    const m = run(60, (i) => ({ speed: 70 - 8 * i * DT, heading: 0 }));
    expect(m.braking).toBe(false);
  });

  it("ignores long frames instead of seeing a huge acceleration", () => {
    const m = createCarMotion();
    updateCarMotion(m, { speed: 60, heading: 0 }, DT);
    updateCarMotion(m, { speed: 0, heading: 2 }, 1.5);
    expect(m.braking).toBe(false);
    expect(m.steer).toBe(0);
  });
});
