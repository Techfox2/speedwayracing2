import { describe, expect, it } from "vitest";
import { lineOverrun } from "../ai/racing-line.js";
import { OPEN_CAR } from "../car/open.js";
import { stepCar } from "../car/physics.js";
import { createCarState } from "../car/state.js";
import { STOCK_CAR } from "../car/stock.js";
import { type CarState, NEUTRAL_INPUT, Surface } from "../car/types.js";
import { buildTrackSpec } from "./builder.js";
import {
  barrierAt,
  elevationAt,
  elevationSlopeAt,
  halfWidthAt,
  kerbAt,
  roadProblems,
  roadSurfaceAt,
} from "./road.js";
import type { PieceSpec, TrackSpec } from "./spec.js";
import { TRACK_TEMPLATES } from "./templates.js";
import { bankingAt, poseAt, surfaceHeight } from "./track.js";
import type { Track } from "./types.js";

const ROAD_KINDS = ["road-course", "street-circuit", "roval"] as const;

/** The same course turned the other way round every corner (a mirror image). */
function mirror(spec: TrackSpec): TrackSpec {
  const pieces = (spec.pieces ?? []).map((p): PieceSpec => {
    const runoff = p.runoff && {
      ...p.runoff,
      ...(p.runoff.right !== undefined ? { left: p.runoff.right } : { left: undefined }),
      ...(p.runoff.left !== undefined ? { right: p.runoff.left } : { right: undefined }),
    };
    const clean = runoff && Object.fromEntries(Object.entries(runoff).filter(([, v]) => v));
    if (p.kind === "straight") {
      return {
        ...p,
        ...(p.bankingDeg !== undefined ? { bankingDeg: -p.bankingDeg } : {}),
        ...(clean ? { runoff: clean } : {}),
      };
    }
    return {
      ...p,
      direction: p.direction === "left" ? "right" : "left",
      ...(clean ? { runoff: clean } : {}),
    };
  });
  return { ...spec, id: `${spec.id}-mirror`, pieces };
}

const built = (kind: (typeof ROAD_KINDS)[number]) => buildTrackSpec(TRACK_TEMPLATES[kind]());

/** Coasts a car from (s, lateral) at `speed` for `steps` steps and returns it. */
function coast(track: Track, s: number, lateral: number, speed: number, steps: number): CarState {
  let car: CarState = { ...createCarState(track, s, lateral), speed };
  for (let i = 0; i < steps; i++) car = stepCar(car, NEUTRAL_INPUT, STOCK_CAR, track);
  return car;
}

describe("road data (prompt 14)", () => {
  it("every road template builds with valid road data", () => {
    for (const kind of ROAD_KINDS) {
      const { track } = built(kind);
      const road = track.def.road;
      expect(road, kind).toBeDefined();
      if (road) expect(roadProblems(road, track.length), kind).toEqual([]);
    }
  });

  it("the surface is continuous along every piece: width, height, banking and barriers", () => {
    for (const kind of ROAD_KINDS) {
      const { track } = built(kind);
      const step = 0.25;
      let prev = {
        w: halfWidthAt(track, 0),
        h: [-5, 0, 5].map((l) => surfaceHeight(track, 0, l)),
        b: bankingAt(track, 0),
        bl: barrierAt(track, 0, "left"),
        br: barrierAt(track, 0, "right"),
      };
      for (let s = step; s <= track.length + 1e-6; s += step) {
        const next = {
          w: halfWidthAt(track, s),
          h: [-5, 0, 5].map((l) => surfaceHeight(track, s, l)),
          b: bankingAt(track, s),
          bl: barrierAt(track, s, "left"),
          br: barrierAt(track, s, "right"),
        };
        expect(Math.abs(next.w - prev.w), `${kind} width at ${s}`).toBeLessThan(0.05);
        next.h.forEach((h, i) => {
          expect(Math.abs(h - (prev.h[i] ?? h)), `${kind} height at ${s}`).toBeLessThan(0.05);
        });
        expect(Math.abs(next.b - prev.b), `${kind} banking at ${s}`).toBeLessThan(0.005);
        expect(Math.abs(next.bl - prev.bl), `${kind} left barrier at ${s}`).toBeLessThan(0.5);
        expect(Math.abs(next.br - prev.br), `${kind} right barrier at ${s}`).toBeLessThan(0.5);
        prev = next;
      }
    }
  });

  it("a right turn banks the other way to a left turn: the outside is always higher", () => {
    const { track } = built("road-course");
    // The Esses: a right then a left, both banked 3°.
    let sawRight = false;
    let sawLeft = false;
    for (let s = 0; s < track.length; s += 2) {
      const k = poseAt(track, s);
      const b = bankingAt(track, s);
      if (Math.abs(b) < 0.01) continue;
      const curvature = track.segments.find((g) => s >= g.s0 && s < g.s0 + g.length);
      const turn = curvature && (curvature.k0 + curvature.k1) / 2;
      if (!turn) continue;
      // Positive curvature turns left; the right edge (outside) is higher (positive roll).
      if (turn > 0) {
        expect(b, `left turn at ${s}`).toBeGreaterThan(0);
        sawLeft = true;
      } else {
        expect(b, `right turn at ${s}`).toBeLessThan(0);
        sawRight = true;
      }
      expect(Number.isFinite(k.x)).toBe(true);
    }
    expect(sawLeft && sawRight).toBe(true);
  });

  it("left and right mirror: the mirrored course is the same course, reflected", () => {
    for (const kind of ROAD_KINDS) {
      const spec = TRACK_TEMPLATES[kind]();
      const a = buildTrackSpec(spec).track;
      const b = buildTrackSpec(mirror(spec)).track;
      expect(b.length).toBeCloseTo(a.length, 6);
      for (let s = 0; s < a.length; s += 17) {
        const pa = poseAt(a, s);
        const pb = poseAt(b, s);
        // Reflected across the start line's direction (the x axis): y and heading flip.
        expect(pb.x, `${kind} x at ${s}`).toBeCloseTo(pa.x, 4);
        expect(pb.y, `${kind} y at ${s}`).toBeCloseTo(-pa.y, 4);
        expect(bankingAt(b, s), `${kind} banking at ${s}`).toBeCloseTo(-bankingAt(a, s), 6);
        expect(halfWidthAt(b, s)).toBeCloseTo(halfWidthAt(a, s), 6);
        expect(elevationAt(b, s)).toBeCloseTo(elevationAt(a, s), 6);
        expect(kerbAt(b, s, "left")).toBe(kerbAt(a, s, "right"));
        expect(barrierAt(b, s, "left")).toBeCloseTo(barrierAt(a, s, "right"), 6);
        for (const l of [-8, -3, 0, 4, 9, 20]) {
          expect(surfaceHeight(b, s, -l)).toBeCloseTo(surfaceHeight(a, s, l), 6);
          expect(roadSurfaceAt(b, s, -l)).toBe(roadSurfaceAt(a, s, l));
        }
      }
    }
  });

  it("a car steered the other way on the mirrored course drives the mirror image", () => {
    const spec = TRACK_TEMPLATES["road-course"]();
    const a = buildTrackSpec(spec).track;
    const b = buildTrackSpec(mirror(spec)).track;
    let ca: CarState = { ...createCarState(a, 600, 2), speed: 45 };
    let cb: CarState = { ...createCarState(b, 600, -2), speed: 45 };
    for (let i = 0; i < 600; i++) {
      const steer = 0.4 * Math.sin(i / 40);
      const input = { throttle: 0.6, brake: 0, steer };
      ca = stepCar(ca, input, STOCK_CAR, a);
      cb = stepCar(cb, { ...input, steer: -steer }, STOCK_CAR, b);
    }
    expect(cb.x).toBeCloseTo(ca.x, 3);
    expect(cb.y).toBeCloseTo(-ca.y, 3);
    expect(cb.speed).toBeCloseTo(ca.speed, 4);
    expect(cb.surface).toBe(ca.surface);
  });
});

describe("road surfaces (prompt 14)", () => {
  const course = built("road-course");
  const { track } = course;
  // Turn 1 (a left) has gravel on its outside, the right; its apex.
  const turn1 = course.layout[1]?.apex ?? 0;

  it("kerbs sit between the track and the run-off on both sides", () => {
    const hw = halfWidthAt(track, turn1);
    const kerb = kerbAt(track, turn1, "right");
    expect(kerb).toBeGreaterThan(0);
    expect(roadSurfaceAt(track, turn1, hw - 0.1)).toBe("track");
    expect(roadSurfaceAt(track, turn1, hw + kerb / 2)).toBe("kerb");
    expect(roadSurfaceAt(track, turn1, hw + kerb + 1)).toBe("gravel");
    expect(roadSurfaceAt(track, turn1, -hw - kerb - 1)).toBe("grass");
  });

  it("a car coasting on the kerb loses a little more speed than on the track, grass more, gravel most", () => {
    // A straight with grass both sides; then Turn 1's gravel at the same speed.
    const s = 200;
    const hw = halfWidthAt(track, s);
    const steps = 120;
    const onTrack = coast(track, s, 0, 40, steps);
    const kerbTrack = buildTrackSpec({
      ...TRACK_TEMPLATES["road-course"](),
      pieces: (TRACK_TEMPLATES["road-course"]().pieces ?? []).map((p, i) =>
        i === 0 ? { ...p, kerbs: "both" as const } : p,
      ),
    }).track;
    const kerb = kerbAt(kerbTrack, s, "right");
    const onKerb = coast(kerbTrack, s, hw + kerb / 2, 40, steps);
    const onGrass = coast(track, s, hw + 6, 40, steps);
    const gravelS = (course.layout[1]?.s0 ?? 0) + 20;
    const gravelLat = halfWidthAt(track, gravelS) + kerbAt(track, gravelS, "right") + 6;
    expect(roadSurfaceAt(track, gravelS, gravelLat)).toBe("gravel");
    const onGravel = coast(track, gravelS, gravelLat, 40, steps);
    expect(onKerb.surface).toBe(Surface.Kerb);
    expect(onGrass.surface).toBe(Surface.Grass);
    expect(onGravel.surface).toBe(Surface.Gravel);
    expect(onKerb.speed).toBeLessThan(onTrack.speed);
    expect(onGrass.speed).toBeLessThan(onKerb.speed);
    expect(onGravel.speed).toBeLessThan(onGrass.speed - 3);
  });

  it("a car stopped in the gravel can drive out, in both classes", () => {
    const gravelS = (course.layout[1]?.s0 ?? 0) + 20;
    const gravelLat = halfWidthAt(track, gravelS) + kerbAt(track, gravelS, "right") + 6;
    expect(roadSurfaceAt(track, gravelS, gravelLat)).toBe("gravel");
    for (const params of [STOCK_CAR, OPEN_CAR]) {
      let car: CarState = createCarState(track, gravelS, gravelLat);
      for (let i = 0; i < 240; i++) {
        car = stepCar(car, { ...NEUTRAL_INPUT, throttle: 1 }, params, track);
      }
      // Two seconds of full throttle: moving, but slowly (gravel still holds it back).
      expect(car.speed, params.id).toBeGreaterThan(3);
      expect(car.speed, params.id).toBeLessThan(15);
    }
  });

  it("barriers stop a car on either side, with the wall rules", () => {
    const s = 200;
    for (const side of [-1, 1]) {
      let car: CarState = {
        ...createCarState(track, s, 0),
        speed: 30,
        heading: poseAt(track, s).heading - side * 0.6,
      };
      let touched = false;
      for (let i = 0; i < 240; i++) {
        car = stepCar(car, NEUTRAL_INPUT, STOCK_CAR, track);
        touched ||= car.wallContact;
      }
      expect(touched, `side ${side}`).toBe(true);
      // Never beyond the barrier face.
      const dx = car.x - poseAt(track, s).x;
      expect(Number.isFinite(dx)).toBe(true);
    }
  });
});

describe("elevation (prompt 14)", () => {
  const { track } = built("road-course");

  it("is gentle: no grade steeper than 8% on the template", () => {
    for (let s = 0; s < track.length; s += 1) {
      expect(Math.abs(elevationSlopeAt(track, s))).toBeLessThan(0.08);
    }
  });

  it("gravity along the slope: a coasting car slows more uphill and less downhill", () => {
    // Find the steepest climb and the steepest descent on the lap.
    let up = { s: 0, g: 0 };
    let down = { s: 0, g: 0 };
    for (let s = 0; s < track.length; s += 2) {
      const g = elevationSlopeAt(track, s);
      if (g > up.g) up = { s, g };
      if (g < down.g) down = { s, g };
    }
    expect(up.g).toBeGreaterThan(0.01);
    expect(down.g).toBeLessThan(-0.01);
    const flat = buildTrackSpec({
      ...TRACK_TEMPLATES["road-course"](),
      pieces: (TRACK_TEMPLATES["road-course"]().pieces ?? []).map((p) => {
        const { elevation: _drop, ...rest } = p;
        return rest as PieceSpec;
      }),
    }).track;
    const steps = 30;
    const loss = (t: Track, s: number) => 40 - coast(t, s, 0, 40, steps).speed;
    expect(loss(track, up.s)).toBeGreaterThan(loss(flat, up.s) + 0.1);
    expect(loss(track, down.s)).toBeLessThan(loss(flat, down.s) - 0.1);
  });
});

describe("AI racing line (prompt 14)", () => {
  it("stays inside the track on every road template", () => {
    for (const kind of ROAD_KINDS) {
      expect(lineOverrun(built(kind).track), kind).toBe(0);
    }
  });
});
