/**
 * SRL GT class targets (prompt 17, docs/game-design/cars.md "The GT class"): G3 (each make
 * best in a measured category), G4 (character from the engine position) and the shared parts
 * of G5 (S1–S8 for every make; D-A1–D-A8 are in ./driving-fixes.test.ts, C1–C5 in
 * ./cornering.test.ts, W1–W6 in ./tyres.test.ts, K1–K4 and the keyboard and gamepad parts of
 * S4 and S7 in the client's input tests). G1 and G2 (lap times) are ./gt-balance.test.ts.
 * Numbers: `pnpm bench:handling gt`.
 */
import { describe, expect, it } from "vitest";
import { GT_DIMENSIONS, GT_MAKE_IDS, GT_MAKE_PARAMS, type GtMakeId } from "../car/gt.js";
import { OPEN_CAR } from "../car/open.js";
import { createCarState } from "../car/state.js";
import { STOCK_CAR } from "../car/stock.js";
import type { CarInput, CarParams, CarState } from "../car/types.js";
import { BRINECLIFF_SPEEDWAY } from "../track/brinecliff-speedway.js";
import { DUSTVALE_BOWL } from "../track/dustvale-bowl.js";
import { PROVING_OVAL, PROVING_OVAL_LAYOUT } from "../track/proving-oval.js";
import { buildTrack } from "../track/track.js";
import { driveLaps, laneSetup } from "./driver.js";
import {
  bestIn,
  brakingInTurnSlip,
  directionChangeTime,
  GT_CATEGORIES,
  type GtMakeBench,
  gtMakeBench,
  liftOffRotation,
  slowCornerTraction,
} from "./gt-bench.js";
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
const proving = buildTrack(PROVING_OVAL);
const brinecliff = buildTrack(BRINECLIFF_SPEEDWAY);
const short = buildTrack(DUSTVALE_BOWL);
const S1_MAX_SLIP = 1.5 * DEG;
const MAKES: readonly [GtMakeId, CarParams][] = GT_MAKE_IDS.map((m) => [m, GT_MAKE_PARAMS[m]]);

/** The make with the highest (or lowest) value of `measure`. */
function leader(measure: (p: CarParams) => number, highest: boolean): GtMakeId {
  let best: [GtMakeId, number] | undefined;
  for (const [m, p] of MAKES) {
    const v = measure(p);
    if (!best || (highest ? v > best[1] : v < best[1])) best = [m, v];
  }
  if (!best) throw new Error("no makes");
  return best[0];
}

describe("the makes' sizes (gt-proportions.md)", () => {
  it("each length is front overhang + wheelbase + rear overhang, and the physics uses the size", () => {
    for (const [m, p] of MAKES) {
      const d = GT_DIMENSIONS[m];
      expect(d.frontOverhang + d.wheelbase + d.rearOverhang, m).toBeCloseTo(d.length, 6);
      expect(p.halfLength * 2, m).toBeCloseTo(d.length, 9);
      expect(p.halfWidth * 2, m).toBeCloseTo(d.width, 9);
      expect(p.wheelbase, m).toBe(d.wheelbase);
      // The wheels sit inside the body.
      expect(d.frontTrackHalf + 0.15, m).toBeLessThan(d.width / 2);
      expect(d.rearTrackHalf + 0.15, m).toBeLessThan(d.width / 2);
    }
  });

  it("the class sits between the stock car and the open car: downforce, draft and contact", () => {
    for (const [m, p] of MAKES) {
      expect(p.downforce, m).toBeGreaterThan(0);
      expect(p.downforce, m).toBeLessThan(OPEN_CAR.downforce);
      expect(p.draftStrength, m).toBeLessThan(STOCK_CAR.draftStrength);
      expect(p.draftStrength, m).toBeGreaterThan(OPEN_CAR.draftStrength);
      expect(p.contactBumpLoss, m).toBeLessThan(OPEN_CAR.contactBumpLoss);
      expect(p.contactBumpLoss, m).toBeGreaterThan(STOCK_CAR.contactBumpLoss);
      expect(p.topSpeed, m).toBeGreaterThan(STOCK_CAR.topSpeed);
      expect(p.topSpeed, m).toBeLessThan(OPEN_CAR.topSpeed);
    }
  });
});

describe("G3: each make is best in at least one measured category", () => {
  const rows: GtMakeBench[] = GT_MAKE_IDS.map((m) => gtMakeBench(m));
  it("top speed, 0–200, 200–80 braking, fast and medium corners, hairpin exit: every make leads one", () => {
    const leaders = new Set(GT_CATEGORIES.map((c) => bestIn(rows, c)));
    for (const m of GT_MAKE_IDS) expect(leaders.has(m), m).toBe(true);
  });
  it("CFT Racing has the top speed and the fastest fast corner, Brennvik the medium corner, Ostvald the braking, Ilvane the acceleration", () => {
    const best = (id: string) => {
      const c = GT_CATEGORIES.find((x) => x.id === id);
      if (!c) throw new Error(id);
      return bestIn(rows, c);
    };
    expect(best("top")).toBe("cft");
    expect(best("fast")).toBe("cft");
    expect(best("medium")).toBe("brennvik");
    expect(best("brake")).toBe("ostvald");
    expect(best("accel")).toBe("ilvane");
  });
});

describe("G4: character from the layout", () => {
  it("Ostvald (rear engine) has the best traction out of slow corners", () => {
    expect(leader(slowCornerTraction, true)).toBe("ostvald");
  });
  it("Ostvald rotates most on a lift, CFT Racing (long, front engine) least", () => {
    expect(leader(liftOffRotation, true)).toBe("ostvald");
    expect(leader(liftOffRotation, false)).toBe("cft");
  });
  it("CFT Racing is the most stable under braking in a turn, clearly", () => {
    expect(leader(brakingInTurnSlip, false)).toBe("cft");
    const cft = brakingInTurnSlip(GT_MAKE_PARAMS.cft);
    for (const [m, p] of MAKES)
      if (m !== "cft") expect(brakingInTurnSlip(p), m).toBeGreaterThan(2 * cft);
  });
  it("Ilvane (mid engine) changes direction fastest", () => {
    expect(leader(directionChangeTime, false)).toBe("ilvane");
  });
});

/** Fastest clean flat-out lap over the three lanes, and the widest slip on it. */
function flatLaps(track: ReturnType<typeof buildTrack>, params: CarParams) {
  return LANES.map((lane) => driveLaps(track, params, laneSetup(lane, { kind: "flat" }, track), 2));
}

describe("G5 (S1): stable within the limit on the ovals", () => {
  for (const [m, p] of MAKES) {
    it(`${m}: flat out holds every lane of the Proving Oval and Brinecliff, under 1.5° of slip, no wall`, () => {
      for (const track of [proving, brinecliff]) {
        for (const r of flatLaps(track, p)) {
          expect(r.wallStepsPerLap, `${m} ${track.def.id}`).toBe(0);
          expect(r.maxWide, `${m} ${track.def.id}`).toBeLessThan(1);
          expect(r.maxSlip, `${m} ${track.def.id}`).toBeLessThan(S1_MAX_SLIP);
        }
      }
    });
  }
});

describe("G5 (S2–S5, S8): still catchable, for every make", () => {
  for (const [m, p] of MAKES) {
    const atLimit = () =>
      driveToMidTurn(short, laneSetup("inside", { kind: "grip", use: 0.98, decel: 8 }, short), p);
    it(`${m}, S2: lifting at the limit steps the rear out; held it spins, a quick counter-steer (20% throttle) catches it`, () => {
      const { car, input } = atLimit();
      const lift: CarInput = { steer: input.steer, throttle: 0, brake: 0 };
      expect(runScenario(short, car, hold(lift), 5, p).spun).toBe(true);
      expect(runScenario(short, car, hold(lift), 1, p).maxSlip).toBeGreaterThan(2 * DEG);
      const caught = runScenario(short, car, catchAfter(0.25, lift, 0.2), 5, p);
      expect(caught.spun).toBe(false);
      expect(caught.wallContact).toBe(false);
      expect(caught.endSlip).toBeLessThan(S1_MAX_SLIP);
    });
    it(`${m}, S3: brake and full lock spins; straightening after 0.25 s does not`, () => {
      const { car } = atLimit();
      const brakeTurned: CarInput = { steer: -1, throttle: 0, brake: 1 };
      expect(runScenario(short, car, hold(brakeTurned), 5, p).spun).toBe(true);
      const straightened = runScenario(
        short,
        car,
        (c, t) => (t < 0.25 ? brakeTurned : { steer: counterSteer(c), throttle: 0, brake: 1 }),
        5,
        p,
      );
      expect(straightened.spun).toBe(false);
    });
    it(`${m}, S4: a 25° slide is caught and a 35° slide spins, at 50 and 75 m/s`, () => {
      const steerOut = (c: CarState): CarInput => ({
        steer: counterSteer(c),
        throttle: 0,
        brake: 0,
      });
      const s = PROVING_OVAL_LAYOUT.turn1Apex;
      for (const speed of [50, 75]) {
        expect(
          runScenario(proving, slidingCar(proving, s, -3, speed, 25 * DEG), steerOut, 5, p).spun,
          `${speed}`,
        ).toBe(false);
        expect(
          runScenario(proving, slidingCar(proving, s, -3, speed, 35 * DEG), steerOut, 5, p).spun,
          `${speed}`,
        ).toBe(true);
      }
    });
    it(`${m}, S5: spins end below walking pace within 8 s, never faster, inside the wall`, () => {
      const s = PROVING_OVAL_LAYOUT.turn1Apex;
      for (const slip of [40, 60, 90]) {
        const r = runScenario(
          proving,
          slidingCar(proving, s, -3, p.topSpeed, slip * DEG),
          hold({ steer: 0, throttle: 0, brake: 0 }),
          10,
          p,
        );
        expect(r.spun).toBe(true);
        expect(r.secondsToWalkingPace).toBeLessThan(8);
        expect(r.maxSpeedGain).toBeLessThanOrEqual(1e-3);
        expect(r.maxLateral).toBeLessThanOrEqual(proving.halfWidth - p.halfWidth + 1e-9);
        expect(r.endSpeed).toBeLessThan(WALKING_PACE);
      }
    });
    it(`${m}, S8: two wheels on the grass for a second unsettles it; straightening up recovers`, () => {
      for (const speed of [60, 75]) {
        const c = createCarState(proving, 745, -proving.halfWidth);
        const start = {
          ...c,
          speed,
          vx: speed * Math.cos(c.heading),
          vy: speed * Math.sin(c.heading),
        };
        const flat: CarInput = { steer: 0, throttle: 1, brake: 0 };
        expect(runScenario(proving, start, hold(flat), 1, p).maxYawRate).toBeGreaterThan(0.05);
        const recovered = runScenario(
          proving,
          start,
          (car, t) => (t < 1 ? flat : { steer: counterSteer(car), throttle: 0.5, brake: 0 }),
          4,
          p,
        );
        expect(recovered.spun, `${speed}`).toBe(false);
        expect(recovered.endSlip).toBeLessThan(S1_MAX_SLIP);
      }
    });
  }
});

describe("G5 (S6): contact spins, and costs between the stock car and the open car", () => {
  /** Closing speed (m/s) from which a rear-quarter hit spins the hit car. */
  const spinsAt = (params: CarParams) => {
    for (let closing = 4; closing <= 34; closing += 1) {
      if (contactScenario(proving, 745, 50, closing, 1.2, 4, params).hit.spun) return closing;
    }
    return Number.POSITIVE_INFINITY;
  };
  /** Speed two cars lose together in a 10 m/s push, against passing without touching. */
  const lost = (params: CarParams) => {
    const both = (r: ReturnType<typeof contactScenario>) => r.hit.endSpeed + r.hitterEndSpeed;
    return (
      both(contactScenario(proving, 745, 50, 10, 4, 1, params)) -
      both(contactScenario(proving, 745, 50, 10, 0, 1, params))
    );
  };
  for (const [m, p] of MAKES) {
    it(`${m}: a rear-quarter hit spins it, a straight push and a bump-draft tap do not`, () => {
      expect(spinsAt(p)).toBeLessThan(Number.POSITIVE_INFINITY);
      expect(contactScenario(proving, 745, 50, 20, 0, 4, p).hit.maxSlip).toBeLessThan(DEG);
      expect(contactScenario(proving, 745, 50, 5, 1.2, 4, p).hit.maxSlip).toBeLessThan(5 * DEG);
    });
  }
  it("the same push costs a GT car more than a stock car and less than an open car", () => {
    for (const [m, p] of MAKES) {
      expect(lost(p), m).toBeGreaterThan(lost(STOCK_CAR));
      expect(lost(p), m).toBeLessThan(lost(OPEN_CAR));
    }
  });
});
