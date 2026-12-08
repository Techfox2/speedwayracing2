import { describe, expect, it } from "vitest";
import { degToRad, PI } from "../math/index.js";
import { PROVING_OVAL } from "./proving-oval.js";
import {
  bankingAt,
  buildTrack,
  curvatureAt,
  distanceAlongTrack,
  isOnTrack,
  poseAt,
  projectToTrack,
  startLineCrossing,
} from "./track.js";

const track = buildTrack(PROVING_OVAL);

describe("proving oval", () => {
  it("closes into a loop of the expected length", () => {
    expect(track.length).toBeCloseTo(2 * 400 + 2 * PI * 150, 6);
  });

  it("starts at the start/finish line on the front straight", () => {
    const p = poseAt(track, 0);
    expect(p.x).toBeCloseTo(0);
    expect(p.y).toBeCloseTo(-150);
    expect(p.heading).toBeCloseTo(0);
  });

  it("projects centreline points back to the same distance with zero lateral offset", () => {
    for (let s = 0; s < track.length; s += 37) {
      const p = poseAt(track, s);
      const proj = projectToTrack(track, p.x, p.y);
      expect(proj.s).toBeCloseTo(s, 6);
      expect(proj.lateral).toBeCloseTo(0, 6);
    }
  });

  it("measures lateral offset positive to the right (outside)", () => {
    // Start line heads east; right is south, i.e. more negative y, i.e. outside the oval.
    expect(projectToTrack(track, 0, -155).lateral).toBeCloseTo(5);
    // Middle of turn 1 (east end): outside is further east.
    expect(projectToTrack(track, 200 + 150 + 4, 0).lateral).toBeCloseTo(4);
  });

  it("knows what is on the track", () => {
    expect(isOnTrack(track, 0, -150)).toBe(true);
    expect(isOnTrack(track, 0, -158.9)).toBe(true);
    expect(isOnTrack(track, 0, -130)).toBe(false); // infield
    expect(isOnTrack(track, 0, 0)).toBe(false); // centre of the infield
  });

  it("gives distance along the track", () => {
    expect(distanceAlongTrack(track, 100, -150)).toBeCloseTo(100);
  });

  it("banks the turns more than the straights, with smooth transitions", () => {
    const turnMid = 200 + (PI * 150) / 2;
    expect(bankingAt(track, turnMid)).toBeCloseTo(degToRad(18));
    expect(bankingAt(track, 100)).toBeCloseTo(degToRad(4));
    const boundary = 200;
    expect(bankingAt(track, boundary)).toBeCloseTo(degToRad(11));
  });

  it("reports curvature: zero on straights, 1/radius in the left turns", () => {
    expect(curvatureAt(track, 100)).toBe(0);
    expect(curvatureAt(track, 200 + 10)).toBeCloseTo(1 / 150);
    expect(curvatureAt(track, track.length - 10)).toBe(0);
  });

  it("detects start line crossings", () => {
    expect(startLineCrossing(track, track.length - 1, 0.5)).toBe(1);
    expect(startLineCrossing(track, 0.5, track.length - 1)).toBe(-1);
    expect(startLineCrossing(track, 10, 11)).toBe(0);
  });

  it("rejects tracks that do not close", () => {
    expect(() => buildTrack({ ...PROVING_OVAL, segments: PROVING_OVAL.segments.slice(1) })).toThrow(
      /does not close/,
    );
  });

  it("rejects bad checkpoint lists", () => {
    const bad = (checkpoints: number[]) => () => buildTrack({ ...PROVING_OVAL, checkpoints });
    expect(bad([0])).toThrow(/checkpoints/);
    expect(bad([10, 500])).toThrow(/checkpoints/);
    expect(bad([0, 500, 400])).toThrow(/out of order/);
    expect(bad([0, 500, 1e6])).toThrow(/off the track/);
    expect(buildTrack(PROVING_OVAL).checkpoints).toEqual(PROVING_OVAL.checkpoints);
  });
});
