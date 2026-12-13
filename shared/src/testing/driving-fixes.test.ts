// Prompt 16 part A: the driving fixes after the owner's third playtest ("When sliding and
// pressing brakes, the wheels spin backwards. Handling at mid to slow speeds feels weird, and
// braking is also weird."). Targets D-A1–D-A8 in docs/game-design/cars.md, for every class
// and, since prompt 17 (G5), every SRL GT make.
// The keyboard parts of D-A6 and D-A7 (snap angle by speed) are client tests:
// client/src/input/handling-tap.test.ts; the wheel animation of D-A2 is
// client/src/render/car-motion.test.ts.
import { describe, expect, it } from "vitest";
import { GT_MAKE_IDS, GT_MAKE_PARAMS } from "../car/gt.js";
import { OPEN_CAR } from "../car/open.js";
import { BRAKE_RAMP_TIME, REVERSE_DELAY, STANDSTILL_SPEED, stepCar } from "../car/physics.js";
import { STOCK_CAR } from "../car/stock.js";
import type { CarInput, CarParams, CarState } from "../car/types.js";
import { abs, atan2, cos, max, min, PI, sin } from "../math/index.js";
import { STEPS_PER_SECOND } from "../sim/timestep.js";
import { DUSTVALE_BOWL } from "../track/dustvale-bowl.js";
import { FERNHALLOW_PARK } from "../track/fernhallow-park.js";
import { PORT_VELLAMY } from "../track/port-vellamy.js";
import { buildTrack } from "../track/track.js";
import { racingLineSetup } from "./driver.js";
import {
  brakeRun,
  brakingDistance,
  FULL_BRAKE,
  onStraight,
  proving,
  SETTLE_WINDOW,
  steerResponse,
  velocity,
} from "./driving-bench.js";
import { driveToMidTurn, isSpinning, slidingCar, slipAngle } from "./spin-bench.js";

const DEG = PI / 180;
const CARS: readonly CarParams[] = [
  STOCK_CAR,
  OPEN_CAR,
  ...GT_MAKE_IDS.map((m) => GT_MAKE_PARAMS[m]),
];
/** A car's name in the test titles: its class, and its make for SRL GT. */
const carName = (params: CarParams) => (params.make ? `gt ${params.make}` : params.id);
const dustvale = buildTrack(DUSTVALE_BOWL);
const fernhallow = buildTrack(FERNHALLOW_PARK);
const portVellamy = buildTrack(PORT_VELLAMY);
/** The start of the Proving Oval's front straight (it is split in two at the line). */

describe("D-A1: no reverse while moving", () => {
  const slides = [
    { name: "a 40° slide at 30 m/s", car: () => slidingCar(dustvale, 120, 0, 30, 40 * DEG) },
    { name: "a 70° slide at 40 m/s", car: () => slidingCar(dustvale, 120, 0, 40, 70 * DEG) },
    { name: "a 120° spin at 25 m/s", car: () => slidingCar(dustvale, 120, 0, 25, 120 * DEG) },
    { name: "sliding backwards at 15 m/s", car: () => slidingCar(dustvale, 120, 0, 15, PI) },
  ];
  for (const params of CARS) {
    for (const { name, car } of slides) {
      it(`${carName(params)}: full brake in ${name} never drives the car backwards`, () => {
        const start = car();
        const startDir = atan2(start.vy, start.vx);
        let state = start;
        let steps = 0;
        // Until the car first comes to a standstill: the brake only brakes.
        while (velocity(state) >= STANDSTILL_SPEED && steps < 6 * STEPS_PER_SECOND) {
          state = stepCar(state, FULL_BRAKE, params, dustvale);
          steps++;
          // Reverse never engages while the car is moving ...
          expect(state.reverseHold).toBeLessThan(REVERSE_DELAY);
          // ... nothing pushes the car backwards along its nose beyond what the spin's own
          // rotation swings onto it (up to ~1.2 m/s for the open car; reverse would add up
          // to 10 m/s) ...
          expect(state.speed).toBeGreaterThanOrEqual(min(start.speed, 0) - 2);
          // ... and the car never goes back the way it came.
          const along = state.vx * cos(startDir) + state.vy * sin(startDir);
          expect(along).toBeGreaterThanOrEqual(-0.1);
        }
        expect(velocity(state)).toBeLessThan(STANDSTILL_SPEED);
      });
    }

    it(`${carName(params)}: reverse starts only after the brake is held ${REVERSE_DELAY} s at a stop`, () => {
      let car = onStraight(20, params);
      let still: number | undefined;
      let reverse: number | undefined;
      for (let i = 0; i < 5 * STEPS_PER_SECOND && reverse === undefined; i++) {
        car = stepCar(car, FULL_BRAKE, params, proving);
        if (still === undefined && velocity(car) < STANDSTILL_SPEED) still = i;
        if (car.reverseHold >= REVERSE_DELAY) reverse = i;
        // Until reverse engages the car never moves backwards.
        else expect(car.speed).toBeGreaterThanOrEqual(-1e-9);
      }
      if (still === undefined || reverse === undefined) throw new Error("no stop or no reverse");
      // The hold counts from the first step that starts at a standstill.
      expect((reverse - still) / STEPS_PER_SECOND).toBeGreaterThanOrEqual(REVERSE_DELAY - 1e-9);
      // Then it reverses, slowly, and the brake lights are off.
      for (let i = 0; i < STEPS_PER_SECOND; i++) car = stepCar(car, FULL_BRAKE, params, proving);
      expect(car.reverseHold).toBe(REVERSE_DELAY);
      expect(car.speed).toBeLessThan(-2);
      expect(car.speed).toBeGreaterThanOrEqual(-params.reverseTopSpeed);
      expect(car.brake).toBe(0);
      // The throttle ends reverse: it brakes the car, then drives it forwards.
      for (let i = 0; i < 2 * STEPS_PER_SECOND; i++) {
        car = stepCar(car, { steer: 0, throttle: 1, brake: 0 }, params, proving);
      }
      expect(car.reverseHold).toBe(0);
      expect(car.speed).toBeGreaterThan(2);
    });

    it(`${carName(params)}: letting go of the brake before the hold is up restarts it`, () => {
      const { states } = brakeRun(onStraight(10, params), params, 5);
      let car = states[states.length - 1] as CarState;
      for (let i = 0; i < 10; i++) car = stepCar(car, FULL_BRAKE, params, proving);
      car = stepCar(car, { steer: 0, throttle: 0, brake: 0 }, params, proving);
      expect(car.reverseHold).toBe(0);
      for (let i = 0; i < 10; i++) car = stepCar(car, FULL_BRAKE, params, proving);
      expect(car.reverseHold).toBeLessThan(REVERSE_DELAY);
      expect(car.speed).toBe(0);
    });
  }
});

describe("D-A2: the wheels roll with the ground; heavy braking slows them clearly", () => {
  for (const params of CARS) {
    it(`${carName(params)}: slip is 0 (rolling) to −1 (locked) under braking, never a backward spin`, () => {
      const { states } = brakeRun(onStraight(params.topSpeed, params), params, 5);
      let mostFront = 0;
      for (const car of states) {
        expect(car.wheelSlip.front).toBeLessThanOrEqual(0);
        expect(car.wheelSlip.front).toBeGreaterThanOrEqual(-1);
        expect(car.wheelSlip.rear).toBeLessThanOrEqual(0);
        expect(car.wheelSlip.rear).toBeGreaterThanOrEqual(-1);
        mostFront = min(mostFront, car.wheelSlip.front);
      }
      // Full braking slows the wheels clearly below the ground speed (a near lock) ...
      expect(mostFront).toBeLessThan(-0.4);
      // ... light braking hardly at all.
      const light = brakeRun(onStraight(40, params), params, 1, () => ({
        ...FULL_BRAKE,
        brake: 0.2,
      }));
      for (const car of light.states) expect(car.wheelSlip.front).toBeGreaterThan(-0.05);
    });

    it(`${carName(params)}: braking in a slide locks the wheels rather than turning them backwards`, () => {
      let car = slidingCar(dustvale, 120, 0, 30, 60 * DEG);
      for (let i = 0; i < 2 * STEPS_PER_SECOND; i++) {
        car = stepCar(car, FULL_BRAKE, params, dustvale);
        // Tread speed = ground speed along the wheel × (1 + slip): same sign as the ground.
        expect((1 + car.wheelSlip.front) * car.speed * car.speed).toBeGreaterThanOrEqual(0);
        expect(car.wheelSlip.front).toBeGreaterThanOrEqual(-1);
      }
    });

    it(`${carName(params)}: full throttle from a standstill spins the rear wheels briefly`, () => {
      let car = onStraight(0, params);
      car = stepCar(car, { steer: 0, throttle: 1, brake: 0 }, params, proving);
      expect(car.wheelSlip.rear).toBeGreaterThan(0);
      for (let i = 0; i < 3 * STEPS_PER_SECOND; i++) {
        car = stepCar(car, { steer: 0, throttle: 1, brake: 0 }, params, proving);
      }
      expect(car.wheelSlip.rear).toBe(0);
    });
  }
});

describe("D-A3: progressive braking", () => {
  for (const params of CARS) {
    it(`${carName(params)}: full brake builds up over ${BRAKE_RAMP_TIME} s, then holds`, () => {
      const start = onStraight(40, params);
      const { states } = brakeRun(start, params, 1);
      const decel = (i: number) =>
        (velocity(i === 0 ? start : (states[i - 1] as CarState)) -
          velocity(states[i] as CarState)) *
        STEPS_PER_SECOND;
      const coast = brakeRun(start, params, 0.1, () => ({ ...FULL_BRAKE, brake: 0 }));
      const coastDecel =
        (velocity(start) - velocity(coast.states[0] as CarState)) * STEPS_PER_SECOND;
      const rampSteps = Math.ceil(BRAKE_RAMP_TIME * STEPS_PER_SECOND);
      // The first step brakes with a share of the pressure, not all of it ...
      expect(decel(0) - coastDecel).toBeLessThan(0.3 * params.braking);
      // ... rising every step to the full brakes at the end of the ramp.
      for (let i = 1; i < rampSteps; i++) expect(decel(i)).toBeGreaterThan(decel(i - 1));
      expect((states[rampSteps - 1] as CarState).brake).toBe(1);
      expect(decel(rampSteps)).toBeGreaterThan(params.braking);
    });

    it(`${carName(params)}: the brakes take what the tyres give: less on grass and on worn tyres`, () => {
      const decelOver = (car: CarState) => {
        const { states } = brakeRun(car, params, 0.6);
        return (velocity(car) - velocity(states[states.length - 1] as CarState)) / 0.6;
      };
      const clean = decelOver(onStraight(30, params));
      const worn = decelOver({
        ...onStraight(30, params),
        tyreWear: { fl: 0.9, fr: 0.9, rl: 0.9, rr: 0.9 },
      });
      // Half the car on the grass: the outside wheels beyond the edge.
      const grass = decelOver(onStraight(30, params, -(proving.halfWidth + 0.2)));
      expect(worn).toBeLessThan(clean * 0.95);
      expect(grass - params.offTrackDrag).toBeLessThan(clean * 0.9);
    });
  }

  it("stopping distances (stated in cars.md), and O4: the open car stops clearly shorter", () => {
    const stockTop = brakingDistance(STOCK_CAR, STOCK_CAR.topSpeed);
    const openTop = brakingDistance(OPEN_CAR, OPEN_CAR.topSpeed);
    const stockMid = brakingDistance(STOCK_CAR, 35);
    const openMid = brakingDistance(OPEN_CAR, 35);
    expect(stockTop).toBeGreaterThan(90);
    expect(stockTop).toBeLessThan(110);
    expect(openTop).toBeGreaterThan(55);
    expect(openTop).toBeLessThan(75);
    expect(stockMid).toBeGreaterThan(22);
    expect(stockMid).toBeLessThan(30);
    expect(openMid).toBeLessThan(stockMid * 0.7);
    // O4 (prompt 10): top speed to half speed.
    const stockHalf = brakingDistance(STOCK_CAR, STOCK_CAR.topSpeed, STOCK_CAR.topSpeed / 2);
    const openHalf = brakingDistance(OPEN_CAR, OPEN_CAR.topSpeed, OPEN_CAR.topSpeed / 2);
    expect(openHalf).toBeLessThan(stockHalf * 0.85);
  });

  it("GT makes (prompt 17): strong braking, between the stock car and the open car", () => {
    for (const m of GT_MAKE_IDS) {
      const params = GT_MAKE_PARAMS[m];
      const top = brakingDistance(params, params.topSpeed);
      const mid = brakingDistance(params, 35);
      expect(top, m).toBeLessThan(brakingDistance(STOCK_CAR, STOCK_CAR.topSpeed));
      expect(top, m).toBeGreaterThan(brakingDistance(OPEN_CAR, OPEN_CAR.topSpeed));
      expect(mid, m).toBeLessThan(brakingDistance(STOCK_CAR, 35));
      expect(mid, m).toBeGreaterThan(brakingDistance(OPEN_CAR, 35));
    }
  });
});

describe("D-A4: straight-line braking is stable", () => {
  for (const params of CARS) {
    for (const from of [params.topSpeed, params.topSpeed / 2, 15]) {
      it(`${carName(params)}: full brake from ${from} m/s without steering does not rotate the car`, () => {
        const start = onStraight(from, params);
        const { states } = brakeRun(start, params, 6);
        let worstYaw = 0;
        for (const car of states) worstYaw = max(worstYaw, abs(car.yawRate));
        const last = states[states.length - 1] as CarState;
        expect(worstYaw).toBeLessThan(0.01);
        expect(abs(last.heading - start.heading)).toBeLessThan(0.5 * DEG);
      });
    }
  }
});

/** A road course's first corner, the racing-line driver braking at 60%: the car and its steer. */
function cornerEntry(params: CarParams, track = fernhallow) {
  const setup = racingLineSetup({ kind: "grip", use: 0.9, decel: params.braking * 0.6 });
  return driveToMidTurn(track, setup, params, 0.05);
}

/** Holds `input` for `seconds` (then 2 s more); how far the car turned and whether it spun. */
function turnRun(start: CarState, input: CarInput, params: CarParams, track = fernhallow) {
  let car = start;
  let turned = 0;
  let spun = false;
  let frontLock = 0;
  for (let i = 0; i < 2.8 * STEPS_PER_SECOND; i++) {
    const before = car.heading;
    car = stepCar(car, i < 0.8 * STEPS_PER_SECOND ? input : { ...input, steer: 0 }, params, track);
    if (i < 0.8 * STEPS_PER_SECOND)
      turned += atan2(sin(car.heading - before), cos(car.heading - before));
    spun ||= isSpinning(car);
    frontLock = min(frontLock, car.wheelSlip.front);
  }
  return { turned: abs(turned), spun, frontLock };
}

describe("D-A5: trail braking", () => {
  for (const params of CARS) {
    for (const [name, track] of [
      ["Fernhallow Park", fernhallow],
      ["Port Vellamy", portVellamy],
    ] as const) {
      it(`${carName(params)}, ${name}: light braking while turning in tightens the line without a spin`, () => {
        const { car, input } = cornerEntry(params, track);
        const lift = turnRun(car, { steer: input.steer, throttle: 0, brake: 0 }, params, track);
        const trail = turnRun(car, { steer: input.steer, throttle: 0, brake: 0.2 }, params, track);
        expect(lift.spun).toBe(false);
        expect(trail.spun).toBe(false);
        expect(trail.turned).toBeGreaterThan(lift.turned);
      });

      it(`${carName(params)}, ${name}: hard braking with full lock rotates the car or locks the fronts`, () => {
        const { car, input } = cornerEntry(params, track);
        const lock = input.steer < 0 ? -1 : 1;
        const light = turnRun(car, { steer: lock, throttle: 0, brake: 0.2 }, params, track);
        const hard = turnRun(car, { steer: lock, throttle: 0, brake: 1 }, params, track);
        // Either it spins (S3), or the fronts lock and it turns less: it pushes wide.
        expect(hard.spun || (hard.frontLock < -0.9 && hard.turned < light.turned)).toBe(true);
      });
    }
  }
});

describe("D-A6: proportionate response across speeds (stick input)", () => {
  for (const params of CARS) {
    it(`${carName(params)}: a fixed stick input's peak yaw rate and turn change smoothly from 10 to 75 m/s`, () => {
      let last: { peakYaw: number; turned: number } | undefined;
      for (let v = 10; v <= 75; v += 5) {
        const r = steerResponse(params, v, 0.3, 0.5);
        // A smooth curve: no jump of more than 25% between speeds 5 m/s apart, in the peak
        // yaw rate or in how far the input turns the car (its sideways move).
        if (last !== undefined) {
          expect(r.peakYaw / last.peakYaw).toBeGreaterThan(0.75);
          expect(r.peakYaw / last.peakYaw).toBeLessThan(1.25);
          expect(r.turned / last.turned).toBeGreaterThan(0.75);
          expect(r.turned / last.turned).toBeLessThan(1.25);
        }
        last = r;
      }
    });
  }
});

/**
 * D-A7's slip limit: 4°, or 4.5° for a car whose rear axle is more than 1.45 m behind its
 * centre of mass (prompt 17: CFT Racing's 2.91 m wheelbase gives 4.2° of geometric slip in a
 * full-lock turn at 20 m/s; a car following its wheels round a tight turn points its nose
 * inside its path by about that distance over the radius, which is not a slide).
 */
function settleSlipLimit(params: CarParams): number {
  const rearDistance = (1 - params.cgToFront) * params.wheelbase;
  return (rearDistance > 1.45 ? 4.5 : 4) * DEG;
}

describe("D-A7: the car settles after a steering input", () => {
  for (const params of CARS) {
    for (const v of [20, 35, 50]) {
      it(`${carName(params)} at ${v} m/s: the yaw rate is back near zero within 0.3 s of a release`, () => {
        for (const [steer, hold] of [
          [1, 0.1],
          [1, 0.3],
          [0.4, 0.5],
        ] as const) {
          const r = steerResponse(params, v, steer, hold);
          expect(r.settled).toBeLessThan(SETTLE_WINDOW);
          // No overshoot into a slide the other way.
          expect(r.overshoot).toBeLessThan(0.2 * r.peakYaw);
          expect(r.worstSlip).toBeLessThan(settleSlipLimit(params));
        }
      });
    }
  }
});

describe("D-A8: gentle throttle at low speed is safe", () => {
  // Dustvale's turn 1 (flat-out radius ~62 m), steering at half lock.
  for (const params of CARS) {
    for (const v of [5, 10, 15, 20]) {
      it(`${carName(params)} at ${v} m/s in a turn: throttle 0.3 does not step the rear out`, () => {
        let car = slidingCar(dustvale, 120, 0, v, 0);
        let worst = 0;
        for (let i = 0; i < 2 * STEPS_PER_SECOND; i++) {
          car = stepCar(car, { steer: -0.5, throttle: 0.3, brake: 0 }, params, dustvale);
          if (velocity(car) > 3) worst = max(worst, abs(slipAngle(car)));
        }
        // The geometric slip of a tight turn at low speed is a few degrees; a slide is more.
        expect(worst).toBeLessThan(8 * DEG);
      });
    }
  }
  it("stock: full throttle with (nearly) full lock from 5–10 m/s still steps the rear out", () => {
    let worst = 0;
    for (const steer of [-1, -0.8, -0.6]) {
      for (const v of [5, 10]) {
        let car = slidingCar(dustvale, 120, 0, v, 0);
        for (let i = 0; i < 4 * STEPS_PER_SECOND; i++) {
          car = stepCar(car, { steer, throttle: 1, brake: 0 }, STOCK_CAR, dustvale);
          if (velocity(car) > 3) worst = max(worst, abs(slipAngle(car)));
        }
      }
    }
    expect(worst).toBeGreaterThan(15 * DEG);
  });
});
