import { describe, expect, it } from "vitest";
import { degToRad, PI } from "../math/index.js";
import { PROVING_OVAL, PROVING_OVAL_LAYOUT } from "./proving-oval.js";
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
const L = PROVING_OVAL_LAYOUT;
/** The front straight runs along this y (the spirals push it 3.98 m out from the arcs). */
const FRONT_Y = PROVING_OVAL.start.y;

describe("proving oval", () => {
  it("closes into a loop of the expected length", () => {
    // Spirals keep the arcs' centres 400 m apart, so the lap is as long as without them.
    expect(track.length).toBeCloseTo(2 * 400 + 2 * PI * 150, 6);
  });

  it("starts at the start/finish line on the front straight, centred on the origin", () => {
    const p = poseAt(track, 0);
    expect(p.x).toBeCloseTo(0);
    expect(p.y).toBeCloseTo(-153.977, 3);
    expect(p.heading).toBeCloseTo(0);
    // Turn 1's apex is on the x axis and the back straight mirrors the front one.
    expect(poseAt(track, L.turn1Apex).y).toBeCloseTo(0, 2);
    expect(poseAt(track, (L.backStraightStart + L.backStraightEnd) / 2).y).toBeCloseTo(-FRONT_Y, 2);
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
    expect(projectToTrack(track, 0, FRONT_Y - 5).lateral).toBeCloseTo(5);
    // Middle of turn 1 (east end): outside is further east.
    const apex = poseAt(track, L.turn1Apex);
    expect(projectToTrack(track, apex.x + 4, apex.y).lateral).toBeCloseTo(4);
  });

  it("knows what is on the track", () => {
    expect(isOnTrack(track, 0, FRONT_Y)).toBe(true);
    expect(isOnTrack(track, 0, FRONT_Y - 8.9)).toBe(true);
    expect(isOnTrack(track, 0, -130)).toBe(false); // infield
    expect(isOnTrack(track, 0, 0)).toBe(false); // centre of the infield
  });

  it("gives distance along the track", () => {
    expect(distanceAlongTrack(track, 100, FRONT_Y)).toBeCloseTo(100);
  });

  it("banks the turns more than the straights, full where the curvature is full", () => {
    expect(bankingAt(track, L.turn1Apex)).toBeCloseTo(degToRad(18));
    expect(bankingAt(track, 100)).toBeCloseTo(degToRad(4));
    expect(bankingAt(track, L.turn1Start + L.spiralLength / 2)).toBeCloseTo(degToRad(11));
    expect(bankingAt(track, L.turn1ArcStart)).toBeCloseTo(degToRad(18), 12);
    expect(bankingAt(track, L.turn1ArcEnd)).toBeCloseTo(degToRad(18), 12);
  });

  it("reports curvature: zero on straights, 1/radius in the arcs, rising along the spirals", () => {
    expect(curvatureAt(track, 100)).toBe(0);
    expect(curvatureAt(track, L.turn1Start)).toBe(0);
    expect(curvatureAt(track, L.turn1Start + 30)).toBeCloseTo(0.25 / 150, 12);
    expect(curvatureAt(track, L.turn1Start + 90)).toBeCloseTo(0.75 / 150, 12);
    expect(curvatureAt(track, L.turn1ArcStart + 10)).toBeCloseTo(1 / 150);
    expect(curvatureAt(track, L.turn1ArcEnd + 60)).toBeCloseTo(0.5 / 150, 12);
    expect(curvatureAt(track, track.length - 10)).toBe(0);
  });

  it("detects start line crossings", () => {
    expect(startLineCrossing(track, track.length - 1, 0.5)).toBe(1);
    expect(startLineCrossing(track, 0.5, track.length - 1)).toBe(-1);
    expect(startLineCrossing(track, 10, 11)).toBe(0);
  });

  it("rejects a spiral next to another spiral", () => {
    const spiral = { kind: "spiral", length: 50 } as const;
    expect(() =>
      buildTrack({ ...PROVING_OVAL, segments: [...PROVING_OVAL.segments, spiral, spiral] }),
    ).toThrow(/spiral/);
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

describe("spirals", () => {
  const spirals = track.segments.filter((seg) => seg.def.kind === "spiral");

  it("the oval has four, each turning 0.4 rad between a straight and the arc", () => {
    expect(spirals).toHaveLength(4);
    for (const seg of spirals) {
      const turned = poseAt(track, seg.s0 + seg.length - 1e-9).heading - seg.start.heading;
      expect(Math.abs(Math.atan2(Math.sin(turned), Math.cos(turned)))).toBeCloseTo(0.4, 9);
    }
  });

  it("join their neighbours with no step in position or heading", () => {
    for (const seg of spirals) {
      for (const s of [seg.s0, seg.s0 + seg.length]) {
        const a = poseAt(track, s - 1e-7);
        const b = poseAt(track, s + 1e-7);
        expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeLessThan(1e-6);
        expect(Math.abs(b.heading - a.heading)).toBeLessThan(1e-8);
      }
    }
  });

  it("have the curvature they report: heading changes by the integral of the curvature", () => {
    for (const seg of spirals) {
      for (let t = 5; t < seg.length; t += 23) {
        const s = seg.s0 + t;
        const h = 1e-3;
        const dHeading = poseAt(track, s + h).heading - poseAt(track, s - h).heading;
        expect(dHeading / (2 * h)).toBeCloseTo(curvatureAt(track, s), 6);
        // And the position moves along the heading, one metre per metre.
        const a = poseAt(track, s - h);
        const b = poseAt(track, s + h);
        expect(Math.hypot(b.x - a.x, b.y - a.y) / (2 * h)).toBeCloseTo(1, 6);
      }
    }
  });

  it("project points beside them back to the same distance and offset", () => {
    for (const seg of spirals) {
      for (let t = 0; t <= seg.length; t += 7.3) {
        const p = poseAt(track, seg.s0 + t);
        for (const lateral of [-13, -6, 0, 6, 9, 20]) {
          const x = p.x + Math.sin(p.heading) * lateral;
          const y = p.y - Math.cos(p.heading) * lateral;
          const proj = projectToTrack(track, x, y);
          expect(proj.s).toBeCloseTo(seg.s0 + t, 6);
          expect(proj.lateral).toBeCloseTo(lateral, 6);
          expect(proj.heading).toBeCloseTo(p.heading, 9);
        }
      }
    }
  });
});
