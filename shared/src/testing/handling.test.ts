// Handling targets B1–B5 and H2, H4–H8 (docs/game-design/cars.md). B1–B5 replaced H1 in
// prompt 06 (banking carries the car through the turn at top speed). H3 was replaced by
// the keyboard targets K1–K4, measured in the client because keyboard steering smoothing
// lives there: client/src/input/handling-tap.test.ts.
import { beforeAll, describe, expect, it } from "vitest";
import { availableGrip, stepCar } from "../car/physics.js";
import { createCarState } from "../car/state.js";
import { STOCK_CAR, STOCK_GRASS_TOP_SPEED, STOCK_MAX_SLIP_ANGLE } from "../car/stock.js";
import type { CarInput, CarState } from "../car/types.js";
import { PROVING_OVAL, PROVING_OVAL_LAYOUT } from "../track/proving-oval.js";
import { buildTrack, projectToTrack } from "../track/track.js";
import { driverInput, laneSetup } from "./driver.js";
import {
  type BenchResult,
  benchResult,
  DRAFT_SPEED,
  FLAT_PROVING_OVAL,
  HOLD_MAX_WIDE,
  LANES,
  runHandlingBenchmark,
  turnEntry,
} from "./handling-bench.js";

const track = buildTrack(PROVING_OVAL);
const flatTrack = buildTrack(FLAT_PROVING_OVAL);
const { turn1Start, turn1ArcStart, turn1Apex, backStraightStart } = PROVING_OVAL_LAYOUT;
const DEG = Math.PI / 180;
/** B1, B2: at top speed the nose stays within this of the path (it does not slide). */
const B1_MAX_SLIP = 0.5 * DEG;
/** B2: turn entry may be at most this much worse than mid-turn (rounding). */
const B2_SLIP_MARGIN = 0.05 * DEG;
const B2_WIDE_MARGIN = 0.1;
/** B4: flat out at draft speed on the inside lane runs at least this wide, m. */
const B4_MIN_WIDE = 2;
/** B3: lifting to hold the middle lane with no banking, share of top speed. */
const B3_MIN_SHARE = 0.75;
const B3_MAX_SHARE = 0.85;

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

describe("B1: at top speed, flat out holds every lane with steering only", () => {
  it.each(LANES)("the %s lane: at most 1 m wide, slip under 0.5°, no wall", (lane) => {
    const r = benchResult(bench, "flat", lane);
    lap(r);
    expect(r.minSpeed).toBeGreaterThan(STOCK_CAR.topSpeed - 1);
    expect(r.maxWide).toBeLessThanOrEqual(HOLD_MAX_WIDE);
    expect(r.maxSlip).toBeLessThan(B1_MAX_SLIP);
    expect(r.wallStepsPerLap).toBe(0);
  });
});

describe("B2: no slide spike where the straight meets the turn", () => {
  it.each(LANES)("the %s lane, at top speed and at draft speed", (lane) => {
    for (const speed of [STOCK_CAR.topSpeed, DRAFT_SPEED]) {
      const { entry, middle } = turnEntry(lane, speed);
      expect(entry.maxSlip, `${lane} ${speed}`).toBeLessThanOrEqual(
        middle.maxSlip + B2_SLIP_MARGIN,
      );
      expect(entry.maxWide, `${lane} ${speed}`).toBeLessThanOrEqual(
        Math.max(0, middle.maxWide) + B2_WIDE_MARGIN,
      );
    }
  });
});

describe("B3: banking matters", () => {
  it("with no banking, holding the middle lane takes a lift to 75–85% of top speed", () => {
    const hold = benchResult(bench, "no banking hold", "centre");
    const share = (hold.turnSpeed ?? Number.NaN) / STOCK_CAR.topSpeed;
    expect(share).toBeGreaterThanOrEqual(B3_MIN_SHARE);
    expect(share).toBeLessThanOrEqual(B3_MAX_SHARE);
    // Flat out on the unbanked copy runs far wide into the wall.
    const flat = benchResult(bench, "no banking flat", "centre");
    expect(flat.wallStepsPerLap).toBeGreaterThan(0);
  });
});

describe("B4: skill at draft speed", () => {
  it("flat out at ~80 m/s on the inside lane runs more than 2 m wide (or hits the wall)", () => {
    const r = turnEntry("inside", DRAFT_SPEED);
    expect(r.middle.maxWide > B4_MIN_WIDE || r.wall).toBe(true);
  });

  it("the middle and outside lanes hold at ~80 m/s flat out", () => {
    for (const lane of ["centre", "outside"] as const) {
      const r = turnEntry(lane, DRAFT_SPEED);
      expect(r.middle.maxWide, lane).toBeLessThanOrEqual(HOLD_MAX_WIDE);
      expect(r.wall, lane).toBe(false);
    }
  });

  it("lifting a little (to 77 m/s in the turns) holds the inside lane in a draft", () => {
    const r = benchResult(bench, "draft lift", "inside");
    expect(r.maxWide).toBeLessThanOrEqual(HOLD_MAX_WIDE);
    expect(r.wallStepsPerLap).toBe(0);
  });
});

describe("B5: past the grip the car understeers, nose and path together", () => {
  it("running wide at draft speed, the nose stays within 3° of the direction of travel", () => {
    const draft = turnEntry("inside", DRAFT_SPEED);
    expect(draft.middle.maxWide).toBeGreaterThan(B4_MIN_WIDE);
    expect(draft.middle.maxSlip).toBeLessThanOrEqual(STOCK_MAX_SLIP_ANGLE + 1e-9);
  });

  it("far past the grip (no banking, flat out) the path never turns faster than the grip allows", () => {
    const setup = laneSetup("centre", { kind: "flat" });
    let state = { ...createCarState(flatTrack, turn1Start - 150, 0), speed: STOCK_CAR.topSpeed };
    let maxSlip = 0;
    let maxWide = 0;
    let maxPathAccel = 0;
    for (let i = 0; i < 60 * 6; i++) {
      const before = Math.atan2(state.vy, state.vx);
      state = stepCar(state, driverInput(state, flatTrack, setup), STOCK_CAR, flatTrack);
      const p = projectToTrack(flatTrack, state.x, state.y);
      maxWide = Math.max(maxWide, p.lateral);
      maxSlip = Math.max(maxSlip, Math.abs(Math.atan2(state.lateralSpeed, state.speed)));
      if (state.wallContact) break;
      const delta = Math.atan2(state.vy, state.vx) - before;
      const turn = Math.atan2(Math.sin(delta), Math.cos(delta));
      maxPathAccel = Math.max(maxPathAccel, Math.abs(turn) * 60 * Math.hypot(state.vx, state.vy));
    }
    expect(maxWide).toBeGreaterThan(B4_MIN_WIDE);
    expect(maxSlip).toBeLessThanOrEqual(STOCK_MAX_SLIP_ANGLE + 1e-9);
    // Within 1%: while it slips, engine thrust along the nose (pointing a little inside the
    // path) turns the path a sliver more (measured: under 0.1%).
    expect(maxPathAccel).toBeLessThanOrEqual(availableGrip(STOCK_CAR, 0, 1, 0) * 1.01);
  });
});

describe("Skill in the turns: smoothness still costs speed", () => {
  // Through turn 1 on the middle lane, flat out from top speed.
  function throughTurn1(modify: (input: CarInput, step: number, s: number) => CarInput) {
    const setup = laneSetup("centre", { kind: "flat" });
    let state = { ...createCarState(track, track.length - turn1Start, 0), speed: 75 };
    let wall = false;
    for (let i = 0; i < 60 * 15; i++) {
      const s = projectToTrack(track, state.x, state.y).s;
      if (s > backStraightStart && s < track.length / 2) return { state, steps: i, wall };
      state = stepCar(state, modify(driverInput(state, track, setup), i, s), STOCK_CAR, track);
      wall ||= state.wallContact;
    }
    throw new Error("did not get through turn 1");
  }
  const inTurn = (s: number) => s > turn1Start && s < track.length / 2;
  const smooth = throughTurn1((input) => input);

  it("sawing at the steering through the turn is slower than steering smoothly", () => {
    const saw = throughTurn1((input, step, s) =>
      inTurn(s)
        ? {
            ...input,
            steer: Math.max(-1, Math.min(1, input.steer + (step % 24 < 12 ? 0.3 : -0.3))),
          }
        : input,
    );
    expect(saw.state.speed).toBeLessThan(smooth.state.speed);
    expect(saw.steps).toBeGreaterThanOrEqual(smooth.steps);
  });

  it("turning in late (straight on until the arc) scrubs speed and runs into the wall", () => {
    const late = throughTurn1((input, _step, s) =>
      s > turn1Start - 20 && s < turn1ArcStart ? { ...input, steer: 0 } : input,
    );
    expect(late.wall).toBe(true);
    expect(late.state.speed).toBeLessThan(smooth.state.speed - 2);
  });
});

describe("H2: riding the wall is slow", () => {
  it("a lap leaning on the outer wall is at least 10% slower than a clean outside lap", () => {
    const ride = benchResult(bench, "wall ride", "outside");
    const clean = benchResult(bench, "flat", "outside");
    expect(ride.wallStepsPerLap).toBeGreaterThan(1000);
    expect(lap(ride)).toBeGreaterThanOrEqual(lap(clean) * 1.1);
  });
});

describe("H4: small, readable slides that recover", () => {
  it("pushing past the grip slides a little, but never past the slip-angle cap", () => {
    const draft = benchResult(bench, "draft", "inside");
    expect(draft.maxSlip).toBeGreaterThan(1 * DEG);
    expect(draft.maxSlip).toBeLessThanOrEqual(STOCK_MAX_SLIP_ANGLE + 1e-9);
  });

  it("releasing the steering ends the slide within half a second", () => {
    const start = { ...createCarState(track, turn1Apex - 200, 0), speed: 74 };
    const sliding = steps(start, { steer: -1, throttle: 1, brake: 0 }, 60);
    expect(Math.abs(sliding.lateralSpeed)).toBeGreaterThan(1);
    const recovered = steps(sliding, FLAT_OUT, 30);
    expect(Math.abs(recovered.lateralSpeed)).toBeLessThan(0.01);
  });
});

describe("H5: wall hits", () => {
  // Front straight before the line (heading 0); the outer wall is on the right (-y).
  // `lost` is the speed lost to the wall in the first 0.5 s after the hit: a coasting car
  // left parallel to the wall keeps scraping for as long as rounding keeps it touching,
  // and the cost of leaning on the wall is H2's business.
  const HIT_WINDOW_STEPS = 30;
  function hit(angleDeg: number) {
    const base = createCarState(track, track.length - 120, 6);
    let state: CarState = { ...base, heading: -angleDeg * DEG, speed: 60 };
    const offsets: number[] = [];
    let lost = 0;
    let firstContact = -1;
    for (let i = 0; i < 120; i++) {
      const before = state.speed;
      state = stepCar(state, { steer: 0, throttle: 0, brake: 0 }, STOCK_CAR, track);
      if (state.wallContact) {
        if (firstContact < 0) firstContact = i;
        offsets.push(Math.abs(state.heading) / DEG);
        if (i - firstContact < HIT_WINDOW_STEPS) lost += before - state.speed;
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
  const inTurn = { ...createCarState(track, turn1Apex, 0), speed: 70 };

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
    const clean = benchResult(bench, "flat", "inside");
    expect(grass.grassStepsPerLap).toBeGreaterThan(100);
    expect(lap(grass)).toBeGreaterThanOrEqual(lap(clean) * 1.05);
  });
});

describe("H8: lap time", () => {
  it.each(LANES)("a clean flying lap on the %s lane takes 22–30 s", (lane) => {
    const t = lap(benchResult(bench, "flat", lane));
    expect(t).toBeGreaterThanOrEqual(22);
    expect(t).toBeLessThanOrEqual(30);
  });
});
