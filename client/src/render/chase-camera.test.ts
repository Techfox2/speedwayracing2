import { describe, expect, it } from "vitest";
import { cameraHeading } from "./chase-camera.js";

const FRAME = 1 / 60;

describe("chase camera heading (prompt 09)", () => {
  it("sits behind the car when nose and travel agree", () => {
    let h = 0;
    for (let i = 0; i < 120; i++)
      h = cameraHeading(h, 0.5, 30 * Math.cos(0.5), 30 * Math.sin(0.5), FRAME);
    expect(h).toBeCloseTo(0.5, 3);
  });

  it("never swings faster than 2.5 rad/s, however fast the car spins", () => {
    let h = 0;
    let heading = 0;
    for (let i = 0; i < 180; i++) {
      heading += 6 * FRAME; // a fast spin, ~1 turn a second
      const next = cameraHeading(h, heading, 30, 0, FRAME); // still travelling along +x
      expect(Math.abs(next - h)).toBeLessThanOrEqual(2.5 * FRAME + 1e-12);
      h = next;
    }
  });

  it("looks between the nose and the travel direction in a slide", () => {
    let h = 0;
    for (let i = 0; i < 240; i++) h = cameraHeading(h, 0.6, 30, 0, FRAME); // nose 0.6 rad left
    expect(h).toBeGreaterThan(0.1);
    expect(h).toBeLessThan(0.5);
  });

  it("settles behind the car once it has stopped", () => {
    let h = 2;
    for (let i = 0; i < 300; i++) h = cameraHeading(h, 0.3, 0, 0, FRAME);
    expect(h).toBeCloseTo(0.3, 3);
  });
});
