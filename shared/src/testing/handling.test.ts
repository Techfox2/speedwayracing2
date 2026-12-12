// Handling targets B1–B4, S1–S8 and H2, H4–H9 (docs/game-design/cars.md). B1–B5 replaced
// H1 in prompt 06 (banking carries the car through the turn at top speed); S1–S8 replaced
// B5 in prompt 09 (the two-axle tyre model: the car can oversteer and spin). H3 was replaced by
// the keyboard targets K1–K4, measured in the client because keyboard steering smoothing
// lives there: client/src/input/handling-tap.test.ts.
import { beforeAll, describe, expect, it } from "vitest";
import { stepCar } from "../car/physics.js";
import { createCarState } from "../car/state.js";
import { STOCK_CAR, STOCK_GRASS_TOP_SPEED } from "../car/stock.js";
import type { CarInput, CarState } from "../car/types.js";
import { DUSTVALE_BOWL } from "../track/dustvale-bowl.js";
import { PROVING_OVAL, PROVING_OVAL_LAYOUT } from "../track/proving-oval.js";
import { buildTrack, projectToTrack } from "../track/track.js";
import { C2_MAX_LOSS } from "./corner-bench.js";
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
import { withoutPitLane } from "./no-pit.js";
import {
  catchAfter,
  contactScenario,
  counterSteer,
  driveToMidTurn,
  hold,
  runScenario,
  SPIN_ANGLE,
  slidingCar,
  WALKING_PACE,
} from "./spin-bench.js";

// Without its pit lane: H7 drives on the infield grass, where the pit walls now stand.
const track = buildTrack(withoutPitLane(PROVING_OVAL));
const flatTrack = buildTrack(FLAT_PROVING_OVAL);
const { turn1Start, turn1ArcStart, turn1Apex, backStraightStart } = PROVING_OVAL_LAYOUT;
const DEG = Math.PI / 180;
/** B1, B2: at top speed the nose stays within this of the path (it does not slide). */
const B1_MAX_SLIP = 0.5 * DEG;
/**
 * B2: turn entry may be at most this much worse than mid-turn. 0.05° until prompt 12; since
 * the cornering drag the car slows 3–6% through the turn, so its mid-turn slip is lower than
 * at the faster entry (inside lane: 0.25° against 0.32° at top speed, 0.38° against 0.49°
 * at 80 m/s). A spike would be several times larger.
 */
const B2_SLIP_MARGIN = 0.15 * DEG;
const B2_WIDE_MARGIN = 0.1;
/** B4: flat out at a strong draft's speed on the inside lane runs at least this wide, m. */
const B4_MIN_WIDE = 2;
/**
 * B4 (restated in prompt 12): the speed at which flat out on the inside lane runs wide. At
 * 80 m/s the cornering drag now scrubs enough speed through the turn (to ~76 m/s) that the
 * inside lane holds (0.2 m wide); from about 83 m/s (a strong draft) it runs wide.
 */
const B4_SPEED = 83;
/** B3: lifting to hold the middle lane with no banking, share of top speed. */
const B3_MIN_SHARE = 0.75;
const B3_MAX_SHARE = 0.85;
/** S1: clean laps never slide wider than this (the geometric slip of a tight turn is ~1°). */
const S1_MAX_SLIP = 1.5 * DEG;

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
const FLAT_OUT_OFF: CarInput = { steer: 0, throttle: 0, brake: 0 };

describe("B1: at top speed, flat out holds every lane with steering only", () => {
  // Restated in prompt 12: no lift is needed, but the cornering drag may cost up to C2's 8%
  // of top speed through the turn (it is gained back on the straight).
  it.each(LANES)("the %s lane: at most 1 m wide, slip under 0.5°, no wall", (lane) => {
    const r = benchResult(bench, "flat", lane);
    lap(r);
    expect(r.minSpeed).toBeGreaterThan(STOCK_CAR.topSpeed * (1 - C2_MAX_LOSS));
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
  it("flat out at 83 m/s on the inside lane runs more than 2 m wide (or hits the wall)", () => {
    const r = turnEntry("inside", B4_SPEED);
    expect(r.middle.maxWide > B4_MIN_WIDE || r.wall).toBe(true);
  });

  it("at ~80 m/s the inside lane is the closest to the limit: it runs wider than the others", () => {
    const inside = turnEntry("inside", DRAFT_SPEED);
    for (const lane of ["centre", "outside"] as const) {
      expect(inside.middle.maxWide, lane).toBeGreaterThan(
        turnEntry(lane, DRAFT_SPEED).middle.maxWide,
      );
    }
  });

  it("the middle and outside lanes hold at 80 and 83 m/s flat out", () => {
    for (const lane of ["centre", "outside"] as const) {
      const r = turnEntry(lane, B4_SPEED);
      expect(r.middle.maxWide, lane).toBeLessThanOrEqual(HOLD_MAX_WIDE);
      expect(r.wall, lane).toBe(false);
    }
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

describe("S1: stable within the limit", () => {
  it("clean flat-out laps (every lane) never slide wider than 1.5° and never spin", () => {
    for (const lane of LANES) {
      const r = benchResult(bench, "flat", lane);
      lap(r);
      expect(r.maxSlip, lane).toBeLessThanOrEqual(S1_MAX_SLIP);
    }
  });
});

describe("S2: lift-off oversteer at the limit (Dustvale Bowl, the short oval)", () => {
  const short = buildTrack(DUSTVALE_BOWL);
  // The T1 best-lap driver (inside lane, 98% of the grip), mid turn 1 on lap 2.
  const { car, input } = driveToMidTurn(
    short,
    laneSetup("inside", { kind: "grip", use: 0.98, decel: 8 }, short),
  );
  const lift: CarInput = { steer: input.steer, throttle: 0, brake: 0 };

  it("dropping from full throttle to zero makes the rear step out more than 2° within 1 s", () => {
    expect(input.throttle).toBe(1);
    expect(runScenario(short, car, hold(lift), 1).maxSlip).toBeGreaterThan(2 * DEG);
  });
  it("with no correction the car spins", () => {
    expect(runScenario(short, car, hold(lift), 5).spun).toBe(true);
  });
  it("a counter-steer after a quarter of a second catches it", () => {
    const caught = runScenario(short, car, catchAfter(0.25, lift), 5);
    expect(caught.spun).toBe(false);
    expect(caught.maxSlip).toBeLessThan(5 * DEG);
    expect(caught.endSlip).toBeLessThan(S1_MAX_SLIP);
  });
});

describe("S3: braking in a turn", () => {
  const short = buildTrack(DUSTVALE_BOWL);
  const { car } = driveToMidTurn(
    short,
    laneSetup("inside", { kind: "grip", use: 0.98, decel: 8 }, short),
  );
  const brakeTurned: CarInput = { steer: -1, throttle: 0, brake: 1 };
  it("full brake while holding full lock at racing speed rotates the car into a spin", () => {
    expect(runScenario(short, car, hold(brakeTurned), 5).spun).toBe(true);
  });
  it("straightening the steering in time (still braking) keeps it from spinning", () => {
    const straightened = runScenario(
      short,
      car,
      (c, t) => (t < 0.3 ? brakeTurned : { steer: counterSteer(c), throttle: 0, brake: 1 }),
      5,
    );
    expect(straightened.spun).toBe(false);
  });
});

describe("S4: point of no return between 25° and 35°", () => {
  const short = buildTrack(DUSTVALE_BOWL);
  const tracks = [
    { name: "Proving Oval", t: track, s: turn1Apex },
    { name: "Dustvale Bowl", t: short, s: 220 },
  ];
  // Counter-steer from the first step, off the throttle. Raw input here; the keyboard and
  // gamepad paths (through their smoothing) are tested in client/src/input/spin-catch.test.ts.
  const steerOut = (c: CarState): CarInput => ({ steer: counterSteer(c), throttle: 0, brake: 0 });
  for (const { name, t, s } of tracks) {
    for (const speed of [50, 70]) {
      it(`${name} at ${speed} m/s: a 25° slide is caught, a 35° slide spins`, () => {
        expect(runScenario(t, slidingCar(t, s, -3, speed, 25 * DEG), steerOut, 5).spun).toBe(false);
        expect(runScenario(t, slidingCar(t, s, -3, speed, 35 * DEG), steerOut, 5).spun).toBe(true);
      });
    }
  }
});

describe("S5: spins end sensibly", () => {
  const short = buildTrack(DUSTVALE_BOWL);
  const cases = [
    { name: "Dustvale Bowl at 54 m/s", t: short, s: 220, speed: 54, seconds: 6 },
    { name: "Proving Oval at top speed", t: track, s: turn1Apex, speed: 75, seconds: 8 },
  ];
  for (const { name, t, s, speed, seconds } of cases) {
    it(`${name}: below walking pace within ${seconds} s, never faster, inside the wall`, () => {
      for (const slip of [40, 60, 90]) {
        const r = runScenario(t, slidingCar(t, s, -3, speed, slip * DEG), hold(FLAT_OUT_OFF), 10);
        expect(r.spun).toBe(true);
        expect(r.secondsToWalkingPace).toBeLessThan(seconds);
        expect(r.maxSpeedGain).toBeLessThanOrEqual(1e-9);
        expect(r.maxLateral).toBeLessThanOrEqual(t.halfWidth - STOCK_CAR.halfWidth + 1e-9);
        expect(r.endSpeed).toBeLessThan(WALKING_PACE);
      }
    });
  }
});

describe("S6: contact spins", () => {
  // Back straight of the Proving Oval at 50 m/s; car B does not try to catch anything.
  // 20 m/s until prompt 12: the cornering drag of the sliding tyres slows the slide a
  // little, so a 20 m/s hit now gives a ~44° slide and the spin starts at about 22 m/s.
  const S6_SPIN_CLOSING = 22;
  it("a hit on the rear quarter at 22 m/s closing speed spins the hit car", () => {
    expect(contactScenario(track, 745, 50, S6_SPIN_CLOSING, 1.2).hit.spun).toBe(true);
  });
  it("a straight push from behind at the same closing speed does not", () => {
    const push = contactScenario(track, 745, 50, S6_SPIN_CLOSING, 0);
    expect(push.contactSteps).toBeGreaterThan(0);
    expect(push.hit.spun).toBe(false);
    expect(push.hit.maxSlip).toBeLessThan(1 * DEG);
  });
  it("a bump at bump-drafting speed (5 m/s) on the rear quarter is a small twitch", () => {
    const bump = contactScenario(track, 745, 50, 5, 1.2);
    expect(bump.contactSteps).toBeGreaterThan(0);
    expect(bump.hit.maxSlip).toBeLessThan(5 * DEG);
  });
});

describe("S8: grass unsettles but is survivable", () => {
  // Two wheels on the inside grass along the back straight for a second, flat out.
  const offStart = (speed: number): CarState => {
    const c = createCarState(track, 745, -track.halfWidth);
    return { ...c, speed, vx: speed * Math.cos(c.heading), vy: speed * Math.sin(c.heading) };
  };
  for (const speed of [60, 75]) {
    it(`at ${speed} m/s: a yaw disturbance and lost speed; straightening up recovers`, () => {
      const start = offStart(speed);
      const second = runScenario(track, start, hold(FLAT_OUT), 1);
      const clean = runScenario(
        track,
        { ...createCarState(track, 745, 0), speed },
        hold(FLAT_OUT),
        1,
      );
      expect(second.maxYawRate).toBeGreaterThan(0.05);
      expect(clean.endSpeed - second.endSpeed).toBeGreaterThan(3);
      const recovered = runScenario(
        track,
        start,
        (c, t) => (t < 1 ? FLAT_OUT : { steer: counterSteer(c), throttle: 0.5, brake: 0 }),
        4,
      );
      expect(recovered.spun).toBe(false);
      expect(recovered.endSlip).toBeLessThan(S1_MAX_SLIP);
    });
  }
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
  // Restated in prompt 09: there is no slip-angle cap any more. Pushing past the grip at
  // a strong draft's speed runs wide (the front tyres give up first) and slides a little,
  // never spinning. Prompt 12: at 83 m/s (B4), since at 80 the cornering drag holds the lane.
  it("pushing past the grip at draft speed runs wide and slides a little, but never spins", () => {
    const r = turnEntry("inside", B4_SPEED);
    expect(r.middle.maxWide).toBeGreaterThan(B4_MIN_WIDE);
    expect(r.middle.maxSlip).toBeGreaterThan(0.4 * DEG);
    expect(r.middle.maxSlip).toBeLessThan(SPIN_ANGLE / 3);
  });

  it("releasing the steering ends the slide within half a second", () => {
    const start = { ...createCarState(track, turn1Apex - 200, 0), speed: 74 };
    const sliding = steps(start, { steer: -1, throttle: 1, brake: 0 }, 60);
    expect(Math.abs(sliding.lateralSpeed)).toBeGreaterThan(0.3);
    const recovered = steps(sliding, FLAT_OUT, 30);
    expect(Math.abs(recovered.lateralSpeed)).toBeLessThan(0.05);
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

  it("turning away from the corner is the same with and without banking", () => {
    // Restated in prompt 09: each axle gets the banking help only while its own force
    // points into the corner, and for a step or two after turn-in the rear axle's still
    // does, so the paths differ by micrometres instead of being bit-identical.
    const right: CarInput = { steer: 1, throttle: 1, brake: 0 };
    const banked = steps(inTurn, right, 20, track);
    const flat = steps(inTurn, right, 20, flatTrack);
    expect(Math.hypot(banked.x - flat.x, banked.y - flat.y)).toBeLessThan(1e-3);
    expect(Math.abs(banked.heading - flat.heading)).toBeLessThan(1e-4);
    expect(Math.abs(banked.speed - flat.speed)).toBeLessThan(1e-3);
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
