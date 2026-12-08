import { buildTrack, createCarState, PROVING_OVAL } from "@game/shared";
import { describe, expect, it } from "vitest";
import { angleDelta, interpolateCar } from "./interpolate.js";

describe("interpolateCar", () => {
  const base = createCarState(buildTrack(PROVING_OVAL), 0);

  it("blends position and speed", () => {
    const next = { ...base, x: base.x + 10, speed: 20 };
    const mid = interpolateCar(base, next, 0.25);
    expect(mid.x).toBeCloseTo(base.x + 2.5);
    expect(mid.speed).toBeCloseTo(5);
  });

  it("turns the short way across the ±PI boundary", () => {
    expect(angleDelta(3.1, -3.1)).toBeCloseTo(2 * Math.PI - 6.2);
    const a = { ...base, heading: 3.1 };
    const b = { ...base, heading: -3.1 };
    expect(Math.abs(interpolateCar(a, b, 0.5).heading)).toBeGreaterThan(3.1);
  });
});
