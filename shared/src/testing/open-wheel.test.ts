/**
 * SRL Open open-wheel class targets O1–O7 (docs/game-design/cars.md, prompt 10). O8 (the AI)
 * is tracks-ai-open-*.test.ts. Numbers: `pnpm bench:handling open`.
 */
import { describe, expect, it } from "vitest";
import { draftAmount } from "../car/draft.js";
import { OPEN_CAR } from "../car/open.js";
import { availableGrip, stepCar } from "../car/physics.js";
import { createCarState } from "../car/state.js";
import { STOCK_CAR } from "../car/stock.js";
import type { CarInput, CarParams, CarState } from "../car/types.js";
import { BRINECLIFF_SPEEDWAY } from "../track/brinecliff-speedway.js";
import { DUSTVALE_BOWL } from "../track/dustvale-bowl.js";
import { LARKMOOR_SUPERSPEEDWAY } from "../track/larkmoor-superspeedway.js";
import { PROVING_OVAL, PROVING_OVAL_LAYOUT } from "../track/proving-oval.js";
import { buildTrack } from "../track/track.js";
import type { TrackDef } from "../track/types.js";
import { C2_MAX_LOSS } from "./corner-bench.js";
import { driveLaps, laneSetup } from "./driver.js";
import {
  catchAfter,
  contactScenario,
  counterSteer,
  driveToMidTurn,
  hold,
  runScenario,
  slidingCar,
  WALKING_PACE,
} from "./spin-bench.js";

const DEG = Math.PI / 180;
const LANES = ["inside", "centre", "outside"] as const;
const OPEN_TRACKS: readonly TrackDef[] = [
  PROVING_OVAL,
  BRINECLIFF_SPEEDWAY,
  LARKMOOR_SUPERSPEEDWAY,
];
const proving = buildTrack(PROVING_OVAL);
const short = buildTrack(DUSTVALE_BOWL);
const S1_MAX_SLIP = 1.5 * DEG;

/** Fastest clean flat-out lap over the three lanes. */
function bestFlatLap(track: ReturnType<typeof buildTrack>, params: CarParams): number {
  return Math.min(
    ...LANES.map((lane) => driveLaps(track, params, laneSetup(lane, { kind: "flat" }, track), 2))
      .filter((r) => r.wallStepsPerLap === 0)
      .map((r) => r.lapTime ?? Number.POSITIVE_INFINITY),
  );
}

describe("O1: faster than the stock car on its three tracks", () => {
  for (const def of OPEN_TRACKS) {
    it(`${def.name}: a clean open-wheel lap is 10–20% quicker`, () => {
      const t = buildTrack(def);
      const stock = bestFlatLap(t, STOCK_CAR);
      const open = bestFlatLap(t, OPEN_CAR);
      const gain = 1 - open / stock;
      expect(gain).toBeGreaterThan(0.1);
      expect(gain).toBeLessThan(0.2);
    });
  }
});

describe("O2: downforce, grip grows with speed", () => {
  it("the open car's grip advantage is small at low speed and large at high speed", () => {
    const ratio = (v: number) =>
      availableGrip(OPEN_CAR, 0, 0, 0, v) / availableGrip(STOCK_CAR, 0, 0, 0, v);
    expect(ratio(20)).toBeLessThan(1.12);
    expect(ratio(80)).toBeGreaterThan(1.35);
    expect(ratio(80) - ratio(20)).toBeGreaterThan(0.25);
  });
});

describe("O3 (and S1): flat out at its own top speed holds every lane", () => {
  for (const def of OPEN_TRACKS) {
    it(`${def.name}: every lane holds within 1 m, no wall, under 1.5° of slip`, () => {
      const t = buildTrack(def);
      for (const lane of LANES) {
        const r = driveLaps(t, OPEN_CAR, laneSetup(lane, { kind: "flat" }, t), 2);
        expect(r.wallStepsPerLap, lane).toBe(0);
        expect(r.maxWide, lane).toBeLessThan(1);
        expect(r.maxSlip, lane).toBeLessThan(S1_MAX_SLIP);
        // Prompt 12: the cornering drag may cost up to C2's 8% through the turns.
        expect(r.minSpeed, lane).toBeGreaterThan(OPEN_CAR.topSpeed * (1 - C2_MAX_LOSS));
      }
    });
  }
});

/** Straight-line distance from top speed to half of it, full brake, on the front straight. */
function brakingDistance(params: CarParams): number {
  const s0 = PROVING_OVAL_LAYOUT.turn1Start - 400;
  let car: CarState = createCarState(proving, s0, 0);
  const v = params.topSpeed;
  car = { ...car, speed: v, vx: v * Math.cos(car.heading), vy: v * Math.sin(car.heading) };
  const brake: CarInput = { steer: 0, throttle: 0, brake: 1 };
  let distance = 0;
  while (car.speed > v / 2) {
    const next = stepCar(car, brake, params, proving);
    distance += Math.hypot(next.x - car.x, next.y - car.y);
    car = next;
  }
  return distance;
}

describe("O4: harder braking", () => {
  it("top speed to half speed takes clearly less distance than in the stock car", () => {
    const stock = brakingDistance(STOCK_CAR);
    const open = brakingDistance(OPEN_CAR);
    expect(open).toBeLessThan(stock * 0.85);
  });
});

describe("O5: a smaller draft", () => {
  it("at the same gap the open car's drag drops much less than the stock car's", () => {
    const moving = (s: number): CarState => {
      const c = createCarState(proving, s, 0);
      return { ...c, speed: 70, vx: 70 * Math.cos(c.heading), vy: 70 * Math.sin(c.heading) };
    };
    const tow = (params: CarParams, gap: number) => {
      const lead = moving(400);
      const back = moving(400 - 2 * params.halfLength - gap);
      return draftAmount(back, lead, params) * params.draftStrength;
    };
    for (const gap of [2, 8, 15]) {
      expect(tow(OPEN_CAR, gap)).toBeLessThan(tow(STOCK_CAR, gap) * 0.6);
    }
  });
});

describe("O6: costly contact", () => {
  it("the same hit costs the open car more speed, and a rear-quarter hit spins it at a lower closing speed", () => {
    // Speed the two cars lose together against the same run with the hitting car passing
    // alongside without touching.
    const both = (r: ReturnType<typeof contactScenario>) => r.hit.endSpeed + r.hitterEndSpeed;
    const lost = (params: CarParams) =>
      both(contactScenario(proving, 745, 50, 10, 4, 1, params)) -
      both(contactScenario(proving, 745, 50, 10, 0, 1, params));
    expect(lost(OPEN_CAR)).toBeGreaterThan(lost(STOCK_CAR) + 0.5);
    const spinsAt = (params: CarParams) => {
      for (let closing = 4; closing <= 30; closing += 1) {
        if (contactScenario(proving, 745, 50, closing, 1.2, 4, params).hit.spun) return closing;
      }
      return Number.POSITIVE_INFINITY;
    };
    const stock = spinsAt(STOCK_CAR);
    const open = spinsAt(OPEN_CAR);
    expect(open).toBeLessThan(stock);
  });
});

describe("O7: still catchable (S2–S5, S8 for the open car; S1 is O3, S7 is a client test)", () => {
  const atLimit = driveToMidTurn(
    short,
    laneSetup("inside", { kind: "grip", use: 0.98, decel: 8 }, short),
    OPEN_CAR,
  );
  it("S2: lifting at the limit steps the rear out; held it spins, a quick counter-steer (40% throttle) catches it", () => {
    const lift: CarInput = { steer: atLimit.input.steer, throttle: 0, brake: 0 };
    const held = runScenario(short, atLimit.car, hold(lift), 5, OPEN_CAR);
    const caught = runScenario(short, atLimit.car, catchAfter(0.25, lift, 0.4), 5, OPEN_CAR);
    expect(held.spun).toBe(true);
    expect(runScenario(short, atLimit.car, hold(lift), 1, OPEN_CAR).maxSlip).toBeGreaterThan(
      2 * DEG,
    );
    expect(caught.spun).toBe(false);
    expect(caught.wallContact).toBe(false);
    expect(caught.endSlip).toBeLessThan(S1_MAX_SLIP);
  });
  // Prompt 12: straightening after 0.25 s (0.3 s before). The open car arrives at Dustvale's
  // turn 1 at 61 m/s (the stock car: 53), and the cornering drag of the locked fronts makes
  // the rear step out faster; at 0.3 s the slide reaches ~50° (0.25 s: 22°, caught).
  it("S3: brake and full lock spins; straightening after 0.25 s does not", () => {
    const brakeTurned: CarInput = { steer: -1, throttle: 0, brake: 1 };
    expect(runScenario(short, atLimit.car, hold(brakeTurned), 5, OPEN_CAR).spun).toBe(true);
    const straightened = runScenario(
      short,
      atLimit.car,
      (c, t) => (t < 0.25 ? brakeTurned : { steer: counterSteer(c), throttle: 0, brake: 1 }),
      5,
      OPEN_CAR,
    );
    expect(straightened.spun).toBe(false);
  });
  it("S4: on the Proving Oval a 25° slide is caught and a 35° slide spins, at 50 and 80 m/s", () => {
    const steerOut = (c: CarState): CarInput => ({ steer: counterSteer(c), throttle: 0, brake: 0 });
    const s = PROVING_OVAL_LAYOUT.turn1Apex;
    for (const speed of [50, 80]) {
      expect(
        runScenario(proving, slidingCar(proving, s, -3, speed, 25 * DEG), steerOut, 5, OPEN_CAR)
          .spun,
        `${speed}`,
      ).toBe(false);
      expect(
        runScenario(proving, slidingCar(proving, s, -3, speed, 35 * DEG), steerOut, 5, OPEN_CAR)
          .spun,
        `${speed}`,
      ).toBe(true);
    }
  });
  it("S5: spins end below walking pace within 8 s, never faster, inside the wall", () => {
    const s = PROVING_OVAL_LAYOUT.turn1Apex;
    for (const slip of [40, 60, 90]) {
      const r = runScenario(
        proving,
        slidingCar(proving, s, -3, OPEN_CAR.topSpeed, slip * DEG),
        hold({ steer: 0, throttle: 0, brake: 0 }),
        10,
        OPEN_CAR,
      );
      expect(r.spun).toBe(true);
      expect(r.secondsToWalkingPace).toBeLessThan(8);
      // Never faster (within 1 mm/s: the open car's slide can trade a few µm/s back).
      expect(r.maxSpeedGain).toBeLessThanOrEqual(1e-3);
      expect(r.maxLateral).toBeLessThanOrEqual(proving.halfWidth - OPEN_CAR.halfWidth + 1e-9);
      expect(r.endSpeed).toBeLessThan(WALKING_PACE);
    }
  });
  it("S8: two wheels on the grass for a second unsettles it; straightening up recovers", () => {
    for (const speed of [60, 80]) {
      const c = createCarState(proving, 745, -proving.halfWidth);
      const start = {
        ...c,
        speed,
        vx: speed * Math.cos(c.heading),
        vy: speed * Math.sin(c.heading),
      };
      const flat: CarInput = { steer: 0, throttle: 1, brake: 0 };
      expect(runScenario(proving, start, hold(flat), 1, OPEN_CAR).maxYawRate).toBeGreaterThan(0.05);
      const recovered = runScenario(
        proving,
        start,
        (car, t) => (t < 1 ? flat : { steer: counterSteer(car), throttle: 0.5, brake: 0 }),
        4,
        OPEN_CAR,
      );
      expect(recovered.spun, `${speed}`).toBe(false);
      expect(recovered.endSlip).toBeLessThan(S1_MAX_SLIP);
    }
  });
});
