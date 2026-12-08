// Handling targets H1–H8 (docs/game-design/cars.md). H3 (keyboard tap) is measured in the
// client, because keyboard steering smoothing lives there: client/src/input/handling-tap.test.ts.
import { beforeAll, describe, expect, it } from "vitest";
import { stepCar } from "../car/physics.js";
import { createCarState } from "../car/state.js";
import { STOCK_CAR, STOCK_GRASS_TOP_SPEED, STOCK_MAX_SLIP_ANGLE } from "../car/stock.js";
import type { CarInput, CarState } from "../car/types.js";
import { PROVING_OVAL } from "../track/proving-oval.js";
import { buildTrack, projectToTrack } from "../track/track.js";
import { driverInput, laneSetup } from "./driver.js";
import { type BenchResult, benchResult, LANES, runHandlingBenchmark } from "./handling-bench.js";

const track = buildTrack(PROVING_OVAL);
const flatTrack = buildTrack({
  ...PROVING_OVAL,
  segments: PROVING_OVAL.segments.map((seg) => ({ ...seg, banking: 0 })),
});
const TURN_1_MIDDLE = 200 + (150 * Math.PI) / 2;
const DEG = Math.PI / 180;

let bench: BenchResult[];
beforeAll(() => {
  bench = runHandlingBenchmark();
});

function lap(r: BenchResult): number {
  expect(r.lapTime, `${r.name} must finish`).toBeDefined();
  return r.lapTime ?? Number.NaN;
}

function steps(state: CarState, input: CarInput, count: number, t = track): CarState {
  let s = state;
  for (let i = 0; i < count; i++) s = stepCar(s, input, STOCK_CAR, t);
  return s;
}

const FLAT_OUT: CarInput = { steer: 0, throttle: 1, brake: 0 };

describe("H1: lifting in the turns beats flat out", () => {
  it.each(LANES)("on the %s lane, the best 85–95%% lift is faster than flat out", (lane) => {
    const flat = benchResult(bench, "flat", lane);
    const lift = benchResult(bench, "lift", lane);
    expect(lap(lift)).toBeLessThan(lap(flat));
    // Flat out runs wide (further off the lane), or hits the wall.
    expect(flat.maxWide > lift.maxWide || flat.wallStepsPerLap > 0).toBe(true);
  });

  it("the fastest lap of all is a lifting lap", () => {
    const best = (kind: "flat" | "lift") =>
      Math.min(...LANES.map((lane) => lap(benchResult(bench, kind, lane))));
    expect(best("lift")).toBeLessThan(best("flat"));
  });
});

describe("H2: riding the wall is slow", () => {
  it("a lap leaning on the outer wall is at least 10% slower than a clean outside lap", () => {
    const ride = benchResult(bench, "wall ride", "outside");
    const clean = benchResult(bench, "lift", "outside");
    expect(ride.wallStepsPerLap).toBeGreaterThan(1000);
    expect(lap(ride)).toBeGreaterThanOrEqual(lap(clean) * 1.1);
  });
});

describe("H4: small, readable slides that recover", () => {
  it("a flat-out lap slides, but never past the slip-angle cap", () => {
    let state = createCarState(track, 0, -6);
    let maxSlip = 0;
    const setup = laneSetup("inside", { kind: "flat" });
    for (let i = 0; i < 60 * 60; i++) {
      state = stepCar(state, driverInput(state, track, setup), STOCK_CAR, track);
      maxSlip = Math.max(maxSlip, Math.abs(Math.atan2(state.lateralSpeed, state.speed)));
    }
    expect(maxSlip).toBeGreaterThan(1 * DEG);
    expect(maxSlip).toBeLessThanOrEqual(STOCK_MAX_SLIP_ANGLE + 1e-9);
  });

  it("releasing the steering ends the slide within half a second", () => {
    const start = { ...createCarState(track, TURN_1_MIDDLE - 200, 0), speed: 74 };
    const sliding = steps(start, { steer: -1, throttle: 1, brake: 0 }, 60);
    expect(Math.abs(sliding.lateralSpeed)).toBeGreaterThan(1);
    const recovered = steps(sliding, FLAT_OUT, 30);
    expect(Math.abs(recovered.lateralSpeed)).toBeLessThan(0.01);
  });
});

describe("H5: wall hits", () => {
  // Front straight (heading 0); the outer wall is on the right (-y).
  function hit(angleDeg: number) {
    const base = createCarState(track, 100, 6);
    let state: CarState = { ...base, heading: -angleDeg * DEG, speed: 60 };
    const offsets: number[] = [];
    let lost = 0;
    for (let i = 0; i < 120; i++) {
      const before = state.speed;
      state = stepCar(state, { steer: 0, throttle: 0, brake: 0 }, STOCK_CAR, track);
      if (state.wallContact) {
        offsets.push(Math.abs(state.heading) / DEG);
        lost += before - state.speed;
      }
    }
    return { offsets, lost };
  }

  it("turns the car parallel to the wall over several steps, not at once", () => {
    const { offsets } = hit(30);
    expect(offsets[0]).toBeGreaterThan(10);
    expect(offsets[2]).toBeGreaterThan(1);
    expect(offsets[6]).toBeLessThan(1);
  });

  it("a hard hit costs much more speed than a brush", () => {
    const hard = hit(30).lost;
    const brush = hit(3).lost;
    expect(brush).toBeGreaterThan(0);
    expect(hard).toBeGreaterThan(brush * 3);
  });
});

describe("H6: banking helps only when turning into the corner", () => {
  const inTurn = { ...createCarState(track, TURN_1_MIDDLE, 0), speed: 70 };

  it("turning into the corner (left on this oval) turns the car's path more", () => {
    const left: CarInput = { steer: -1, throttle: 1, brake: 0 };
    const travel = (s: CarState) => Math.atan2(s.vy, s.vx);
    const banked = steps(inTurn, left, 20, track);
    const flat = steps(inTurn, left, 20, flatTrack);
    // Counter-clockwise turn: the travel direction angle grows.
    expect(travel(banked)).toBeGreaterThan(travel(flat) + 0.5 * DEG);
  });

  it("turning away from the corner is identical with and without banking", () => {
    const right: CarInput = { steer: 1, throttle: 1, brake: 0 };
    expect(steps(inTurn, right, 20, track)).toEqual(steps(inTurn, right, 20, flatTrack));
  });
});

describe("H7: grass costs time", () => {
  it("flat out with the whole car on the grass settles at the grass top speed", () => {
    // Infield beside the front straight, pointing along it.
    const onGrass = createCarState(track, 50, -25);
    const atTopSpeed = steps({ ...onGrass, speed: STOCK_GRASS_TOP_SPEED }, FLAT_OUT, 120);
    expect(projectToTrack(track, atTopSpeed.x, atTopSpeed.y).lateral).toBeLessThan(-20);
    expect(atTopSpeed.speed).toBeCloseTo(STOCK_GRASS_TOP_SPEED, 1);
    // Arriving fast, the grass slows the car hard even with the throttle down.
    const fast = steps({ ...onGrass, speed: 70 }, FLAT_OUT, 120);
    expect(fast.speed).toBeLessThan(60);
  });

  it("two wheels on the grass along the straights costs at least 5% per lap", () => {
    const grass = benchResult(bench, "grass", "inside");
    const clean = benchResult(bench, "lift", "inside");
    expect(grass.grassStepsPerLap).toBeGreaterThan(100);
    expect(lap(grass)).toBeGreaterThanOrEqual(lap(clean) * 1.05);
  });
});

describe("H8: lap time", () => {
  it.each(LANES)("a clean flying lap on the %s lane takes 22–30 s", (lane) => {
    const t = lap(benchResult(bench, "lift", lane));
    expect(t).toBeGreaterThanOrEqual(22);
    expect(t).toBeLessThanOrEqual(30);
  });
});
