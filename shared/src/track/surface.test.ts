/**
 * Regression test for the banking snap (playtest 01, prompt 05): the ground must be
 * continuous everywhere a car can drive, so the car's height, roll and pitch, and the grip
 * bonus from banking, never jump between two physics steps.
 *
 * Tolerances (per 1/60 s physics step):
 *   - height: the second difference (change of slope) ≤ 1 cm; the step itself is bounded
 *     by speed × slope;
 *   - roll and pitch of a car resting on its four wheels: ≤ 0.35° driving along the track
 *     at 75 m/s (the smooth banking change itself is up to 0.27° per step), ≤ 1.5°
 *     crossing the apron sideways at 15 m/s (a hard swerve);
 *   - sin(sideways slope), which sets the banking grip (`bankedGrip`, a smooth function
 *     of it): ≤ 0.01 along the track, ≤ 0.03 crossing the apron sideways at 15 m/s (it
 *     fades over the 4 m apron).
 * The pre-fix code failed these by far: the drawn roll jumped 18° in one step when the
 * car's centre crossed the inner edge in a turn, and the grip bonus jumped 0.31.
 */
import { describe, expect, it } from "vitest";
import { stepCar } from "../car/physics.js";
import { createCarState } from "../car/state.js";
import { STOCK_CAR } from "../car/stock.js";
import { FIXED_DT } from "../sim/timestep.js";
import { driverInput } from "../testing/driver.js";
import { withoutPitLane } from "../testing/no-pit.js";
import { PROVING_OVAL } from "./proving-oval.js";
import {
  bankingAt,
  bankingEase,
  buildTrack,
  poseAt,
  projectToTrack,
  surfaceBankAt,
  surfaceHeight,
  surfacePose,
} from "./track.js";

// Without its pit lane: the runs here cross the inner edge, where the pit walls now stand.
const track = buildTrack(withoutPitLane(PROVING_OVAL));
const DEG = Math.PI / 180;
/** Wheel layout of the stock car model (client/src/render/car-motion.ts). */
const HALF_TRACK = 0.8;
const HALF_WHEELBASE = 1.36;
const HEIGHT_CURVE_TOLERANCE = 0.01;
const ALONG_ANGLE_TOLERANCE = 0.35 * DEG;
const ACROSS_ANGLE_TOLERANCE = 1.5 * DEG;
const GRIP_TOLERANCE = 0.01;
const ACROSS_GRIP_TOLERANCE = 0.03;

/** Every boundary between segments (turn entries and exits, and the start line). */
const BOUNDARIES = track.segments.map((seg) => seg.s0);
/** Infield, apron, inner edge, inside lane, middle, outside lane near the wall. */
const LATERALS = [-14, -11.5, -9.5, -8, -6, 0, 6, 7.5];

interface Sample {
  readonly height: number;
  readonly roll: number;
  readonly pitch: number;
  readonly grip: number;
  readonly s: number;
}

function sampleAt(x: number, y: number, heading: number): Sample {
  const pose = surfacePose(track, x, y, heading, HALF_TRACK, HALF_WHEELBASE);
  const here = projectToTrack(track, x, y);
  return { ...pose, grip: Math.sin(surfaceBankAt(track, here.s, here.lateral)), s: here.s };
}

interface Jumps {
  heightCurve: number;
  roll: number;
  pitch: number;
  grip: number;
}

function worstJumps(samples: readonly Sample[]): Jumps {
  const worst: Jumps = { heightCurve: 0, roll: 0, pitch: 0, grip: 0 };
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1] as Sample;
    const b = samples[i] as Sample;
    worst.roll = Math.max(worst.roll, Math.abs(b.roll - a.roll));
    worst.pitch = Math.max(worst.pitch, Math.abs(b.pitch - a.pitch));
    worst.grip = Math.max(worst.grip, Math.abs(b.grip - a.grip));
    if (i >= 2) {
      const z = samples[i - 2] as Sample;
      worst.heightCurve = Math.max(worst.heightCurve, Math.abs(b.height - 2 * a.height + z.height));
    }
  }
  return worst;
}

describe("eased banking", () => {
  it("starts and ends each transition with zero slope and zero curvature", () => {
    expect(bankingEase(0)).toBe(0);
    expect(bankingEase(0.5)).toBe(0.5);
    expect(bankingEase(1)).toBe(1);
    const h = 1e-4;
    for (const t of [0, 1]) {
      const slope = (bankingEase(t + h) - bankingEase(t - h)) / (2 * h);
      expect(Math.abs(slope)).toBeLessThan(1e-6);
    }
  });

  it("blends 4° to 18° along the 120 m entry spiral (140–260 m), smoothly", () => {
    expect(bankingAt(track, 140) / DEG).toBeCloseTo(4, 9);
    expect(bankingAt(track, 200) / DEG).toBeCloseTo(11, 9);
    expect(bankingAt(track, 260) / DEG).toBeCloseTo(18, 9);
    // No kink at either end: the banking's rate of change is continuous.
    for (const s of [140, 260]) {
      const before = bankingAt(track, s) - bankingAt(track, s - 1);
      const after = bankingAt(track, s + 1) - bankingAt(track, s);
      // (The old straight-line blend changed its rate by 4e-3 rad/m here.)
      expect(Math.abs(after - before)).toBeLessThan(1e-5);
    }
  });

  it("rejects a transition longer than a segment", () => {
    expect(() => buildTrack({ ...PROVING_OVAL, bankingTransition: 450 })).toThrow(/shorter/);
  });
});

describe("the ground has no steps", () => {
  it("is continuous in height and slope across the inner edge and the apron", () => {
    for (const s of [100, 200, 230, 400, 671]) {
      const h = (l: number) => surfaceHeight(track, s, l);
      const edge = -track.halfWidth;
      const apron = edge - track.def.apronWidth;
      for (const l of [edge, apron]) {
        expect(Math.abs(h(l + 1e-6) - h(l - 1e-6))).toBeLessThan(1e-6);
        const slopeIn = (h(l) - h(l - 1e-3)) / 1e-3;
        const slopeOut = (h(l + 1e-3) - h(l)) / 1e-3;
        expect(Math.abs(slopeOut - slopeIn)).toBeLessThan(1e-3);
      }
      // The infield beyond the apron is flat at 0; the racing surface rises at the banking.
      expect(h(apron - 5)).toBe(0);
      expect(surfaceBankAt(track, s, 0)).toBeCloseTo(bankingAt(track, s), 12);
      expect(surfaceBankAt(track, s, apron - 1)).toBe(0);
    }
  });

  it.each(LATERALS)(
    "driving along every transition at lateral %f m: no jump in height, roll, pitch or grip",
    (lateral) => {
      const step = 75 * FIXED_DT; // metres per step at top speed
      for (const boundary of BOUNDARIES) {
        const samples: Sample[] = [];
        for (let d = -100; d <= 100; d += step) {
          const centre = poseAt(track, boundary + d);
          const x = centre.x + Math.sin(centre.heading) * lateral;
          const y = centre.y - Math.cos(centre.heading) * lateral;
          samples.push(sampleAt(x, y, centre.heading));
        }
        const worst = worstJumps(samples);
        const where = `boundary ${boundary.toFixed(0)} m`;
        expect(worst.heightCurve, where).toBeLessThan(HEIGHT_CURVE_TOLERANCE);
        expect(worst.roll, where).toBeLessThan(ALONG_ANGLE_TOLERANCE);
        expect(worst.pitch, where).toBeLessThan(ALONG_ANGLE_TOLERANCE);
        expect(worst.grip, where).toBeLessThan(GRIP_TOLERANCE);
        // The projection never jumps along the track when it switches segments.
        for (let i = 1; i < samples.length; i++) {
          const ds =
            ((samples[i] as Sample).s - (samples[i - 1] as Sample).s + track.length) % track.length;
          expect(ds, where).toBeGreaterThan(0.5 * step * (150 / (150 + 15)));
          expect(ds, where).toBeLessThan(1.5 * step * (150 / (150 - 15)));
        }
      }
    },
  );

  it("swerving across the apron onto the infield and back: no jump in roll or grip", () => {
    const perStep = 15 * FIXED_DT; // sideways speed of a hard swerve
    for (const s of [100, 200, 230, 400, 650, 671]) {
      const centre = poseAt(track, s);
      const samples: Sample[] = [];
      for (let l = -16; l <= 4; l += perStep) {
        const x = centre.x + Math.sin(centre.heading) * l;
        const y = centre.y - Math.cos(centre.heading) * l;
        samples.push(sampleAt(x, y, centre.heading));
      }
      const worst = worstJumps(samples);
      expect(worst.roll, `s ${s}`).toBeLessThan(ACROSS_ANGLE_TOLERANCE);
      expect(worst.pitch, `s ${s}`).toBeLessThan(ACROSS_ANGLE_TOLERANCE);
      expect(worst.grip, `s ${s}`).toBeLessThan(ACROSS_GRIP_TOLERANCE);
      expect(worst.heightCurve, `s ${s}`).toBeLessThan(HEIGHT_CURVE_TOLERANCE);
    }
  });

  it("a car driven through turn entry and exit, and across the inner edge, never snaps", () => {
    // The physics drives (test driver, lift 0.92), the pose is read every step.
    const runs: { name: string; target: (s: number) => number }[] = [
      ...LATERALS.filter((l) => l > -10).map((l) => ({ name: `lane ${l}`, target: () => l })),
      { name: "drop onto the apron mid-turn", target: (s) => (s > 300 && s < 520 ? -12 : -6) },
      { name: "drop onto the apron at turn exit", target: (s) => (s > 600 && s < 760 ? -12 : -6) },
    ];
    for (const run of runs) {
      let car = { ...createCarState(track, 60, run.target(60)), speed: 68 };
      car = { ...car, vx: 68 * Math.cos(car.heading), vy: 68 * Math.sin(car.heading) };
      const samples: Sample[] = [];
      for (let i = 0; i < 60 * 12; i++) {
        const lane = run.target(projectToTrack(track, car.x, car.y).s);
        const setup = {
          straightLateral: lane,
          turnLateral: lane,
          plan: { kind: "lift", turnThrottle: 0.92 } as const,
        };
        car = stepCar(car, driverInput(car, track, setup), STOCK_CAR, track);
        samples.push(sampleAt(car.x, car.y, car.heading));
      }
      const worst = worstJumps(samples);
      // The car also turns and moves sideways over the apron here, so allow the swerve
      // tolerances (the pre-fix renderer jumped 18° in one step on these runs).
      expect(worst.roll, run.name).toBeLessThan(0.75 * DEG);
      expect(worst.pitch, run.name).toBeLessThan(0.75 * DEG);
      expect(worst.grip, run.name).toBeLessThan(ACROSS_GRIP_TOLERANCE);
      expect(worst.heightCurve, run.name).toBeLessThan(2 * HEIGHT_CURVE_TOLERANCE);
    }
  });
});
