import { describe, expect, it } from "vitest";
import { PROVING_OVAL } from "../track/proving-oval.js";
import { buildTrack, projectToTrack } from "../track/track.js";
import { CONTACT_TOUCH_MARGIN, resolveContacts } from "./contact.js";
import { stepCar } from "./physics.js";
import { createCarState } from "./state.js";
import { STOCK_CAR } from "./stock.js";
import type { CarState } from "./types.js";

const track = buildTrack(PROVING_OVAL);
const params = STOCK_CAR;

/** A car at distance `s`, `lateral` m right of the centre line, moving forward at `speed`. */
function movingCar(s: number, lateral: number, speed: number, lateralSpeed = 0): CarState {
  const c = createCarState(track, s, lateral);
  const fx = Math.cos(c.heading);
  const fy = Math.sin(c.heading);
  return {
    ...c,
    speed,
    lateralSpeed,
    vx: speed * fx + lateralSpeed * fy,
    vy: speed * fy - lateralSpeed * fx,
  };
}

function distance(a: CarState, b: CarState): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

describe("resolveContacts", () => {
  it("leaves cars that do not touch unchanged and reports no contact", () => {
    const cars = [movingCar(100, -3, 50), movingCar(100, 3, 50), movingCar(130, 0, 50)];
    const out = resolveContacts(cars, params, track);
    expect(out.contacts).toEqual([]);
    out.cars.forEach((c, i) => {
      expect(c).toBe(cars[i]);
    });
  });

  it("separates overlapping cars side by side to within a small tolerance", () => {
    // 1 m apart sideways: 0.9 m overlap (car width 1.9 m).
    const cars = [movingCar(100, -0.5, 50), movingCar(100, 0.5, 50)];
    const out = resolveContacts(cars, params, track);
    const [a, b] = out.cars as [CarState, CarState];
    expect(distance(a, b)).toBeGreaterThanOrEqual(2 * params.halfWidth - 1e-6);
    expect(distance(a, b)).toBeLessThan(2 * params.halfWidth + CONTACT_TOUCH_MARGIN);
    expect(out.contacts).toHaveLength(1);
  });

  it("separates a nose-to-tail overlap along the track", () => {
    const cars = [movingCar(100, 0, 50), movingCar(100 + 2 * params.halfLength - 1, 0, 50)];
    const out = resolveContacts(cars, params, track);
    const [a, b] = out.cars as [CarState, CarState];
    expect(distance(a, b)).toBeGreaterThanOrEqual(2 * params.halfLength - 0.01);
  });

  it("separates a pile of overlapping cars", () => {
    const cars = [
      movingCar(100, 0, 50),
      movingCar(101, 0.5, 50),
      movingCar(101.5, -0.5, 50),
      movingCar(102, 0, 50),
    ];
    const out = resolveContacts(cars, params, track);
    // Several passes: the worst remaining overlap is small, not necessarily zero.
    for (let i = 0; i < out.cars.length; i++) {
      for (let j = i + 1; j < out.cars.length; j++) {
        const a = out.cars[i] as CarState;
        const b = out.cars[j] as CarState;
        const along = Math.abs(
          (a.x - b.x) * Math.cos(a.heading) + (a.y - b.y) * Math.sin(a.heading),
        );
        const side = Math.abs(
          (a.x - b.x) * Math.sin(a.heading) - (a.y - b.y) * Math.cos(a.heading),
        );
        // Capsule cores: the gap between them may be at most 0.3 m short of a car width.
        const coreAlong = Math.max(0, along - 2 * (params.halfLength - params.halfWidth));
        expect(Math.hypot(coreAlong, side)).toBeGreaterThan(2 * params.halfWidth - 0.3);
      }
    }
  });

  it("keeps a car pushed toward the outer wall inside it", () => {
    const limit = track.halfWidth - params.halfWidth;
    // Car b rides the wall; car a comes in from the inside, overlapping and moving outward.
    const cars = [movingCar(100, limit - 1, 50, 6), movingCar(100, limit, 50)];
    const out = resolveContacts(cars, params, track);
    for (const c of out.cars) {
      expect(projectToTrack(track, c.x, c.y).lateral).toBeLessThanOrEqual(limit + 1e-6);
    }
    expect((out.cars[1] as CarState).wallContact).toBe(true);
  });

  it("keeps a car inside the wall after many steps of being leaned on", () => {
    const limit = track.halfWidth - params.halfWidth;
    let cars = [movingCar(50, limit - 2, 50), movingCar(50, limit, 50)];
    for (let i = 0; i < 300; i++) {
      // Car a steers right (into car b) all the time; car b holds its line.
      const stepped = [
        stepCar(cars[0] as CarState, { throttle: 0.9, brake: 0, steer: 0.4 }, params, track),
        stepCar(cars[1] as CarState, { throttle: 0.9, brake: 0, steer: 0 }, params, track),
      ];
      cars = resolveContacts(stepped, params, track).cars;
      for (const c of cars) {
        expect(projectToTrack(track, c.x, c.y).lateral).toBeLessThanOrEqual(limit + 1e-6);
      }
    }
  });

  it("slows both cars when they rub side by side", () => {
    const steps = 120;
    let rub = [movingCar(50, -0.95, 50), movingCar(50, 0.95, 50)];
    let free = [movingCar(50, -4, 50), movingCar(50, 4, 50)];
    let rubSteps = 0;
    const input = { throttle: 0.9, brake: 0, steer: 0 };
    for (let i = 0; i < steps; i++) {
      // Each car steers slightly toward the other, so they keep leaning together.
      const r = resolveContacts(
        [
          stepCar(rub[0] as CarState, { ...input, steer: 0.03 }, params, track),
          stepCar(rub[1] as CarState, { ...input, steer: -0.03 }, params, track),
        ],
        params,
        track,
      );
      rub = r.cars;
      if (r.contacts.length > 0) rubSteps++;
      free = resolveContacts(
        free.map((c) => stepCar(c, input, params, track)),
        params,
        track,
      ).cars;
    }
    expect(rubSteps).toBeGreaterThan(steps / 2);
    for (let k = 0; k < 2; k++) {
      expect((rub[k] as CarState).speed).toBeLessThan((free[k] as CarState).speed - 0.5);
    }
  });

  it("a rear hit gives the front car a small gain and the hitting car a loss", () => {
    const front = movingCar(200, 0, 50);
    // 4 m/s faster, nose just touching the front car's tail.
    const rear = movingCar(200 - 2 * params.halfLength + 0.05, 0, 54);
    const out = resolveContacts([rear, front], params, track);
    const [r, f] = out.cars as [CarState, CarState];
    expect(out.contacts).toHaveLength(1);
    expect(out.contacts[0]?.closingSpeed).toBeCloseTo(4, 1);
    // Front car: faster, but by less than the closing speed.
    expect(f.speed).toBeGreaterThan(front.speed);
    expect(f.speed - front.speed).toBeLessThan(4);
    // Rear car loses speed; together they lose a little (no free energy).
    expect(r.speed).toBeLessThan(rear.speed);
    expect(r.speed + f.speed).toBeLessThan(rear.speed + front.speed);
    // After the hit the rear car is not faster than the front car.
    expect(r.speed).toBeLessThanOrEqual(f.speed);
  });

  it("ignores inactive cars", () => {
    const cars = [movingCar(100, -0.5, 50), movingCar(100, 0.5, 50)];
    const out = resolveContacts(cars, params, track, [true, false]);
    expect(out.contacts).toEqual([]);
    expect(out.cars[0]).toBe(cars[0]);
  });

  it("is deterministic", () => {
    const cars = [movingCar(100, -0.5, 50), movingCar(101, 0.5, 52), movingCar(103, 0, 48)];
    const a = resolveContacts(cars, params, track);
    const b = resolveContacts(cars, params, track);
    expect(a).toEqual(b);
  });
});
