import { describe, expect, it } from "vitest";
import { degToRad, PI } from "../math/index.js";
import { STEPS_PER_SECOND } from "../sim/timestep.js";
import { withoutPitLane } from "../testing/no-pit.js";
import { PROVING_OVAL, PROVING_OVAL_LAYOUT } from "../track/proving-oval.js";
import { buildTrack, projectToTrack } from "../track/track.js";
import type { TrackDef } from "../track/types.js";
import { availableGrip, bankedGrip, stepCar } from "./physics.js";
import { createCarState } from "./state.js";
import { STOCK_CAR, STOCK_GRASS_TOP_SPEED } from "./stock.js";
import { type CarInput, type CarState, NEUTRAL_INPUT, Surface } from "./types.js";

// Without its pit lane: these tests turn into the infield, where the pit walls now stand.
const oval = buildTrack(withoutPitLane(PROVING_OVAL));

// A test-only oval with very long straights, for top-speed checks.
const LONG_OVAL: TrackDef = {
  ...PROVING_OVAL,
  id: "test-long-oval",
  name: "Test long oval",
  segments: [
    { kind: "straight", length: 10_000, banking: 0 },
    { kind: "arc", radius: 150, angle: PI, banking: degToRad(18) },
    { kind: "straight", length: 20_000, banking: 0 },
    { kind: "arc", radius: 150, angle: PI, banking: degToRad(18) },
    { kind: "straight", length: 10_000, banking: 0 },
  ],
};
const longOval = buildTrack(LONG_OVAL);

const FULL_THROTTLE: CarInput = { steer: 0, throttle: 1, brake: 0 };
const FULL_BRAKE: CarInput = { steer: 0, throttle: 0, brake: 1 };

function run(state: CarState, input: CarInput, steps: number, track = oval): CarState[] {
  const out: CarState[] = [];
  let s = state;
  for (let i = 0; i < steps; i++) {
    s = stepCar(s, input, STOCK_CAR, track);
    out.push(s);
  }
  return out;
}

function last(states: CarState[]): CarState {
  const s = states[states.length - 1];
  if (!s) throw new Error("no states");
  return s;
}

function withSpeed(state: CarState, speed: number): CarState {
  return {
    ...state,
    speed,
    vx: speed * Math.cos(state.heading),
    vy: speed * Math.sin(state.heading),
  };
}

describe("stepCar – longitudinal", () => {
  it("accelerates under full throttle", () => {
    const start = createCarState(oval, 0);
    const after2s = last(run(start, FULL_THROTTLE, 2 * STEPS_PER_SECOND));
    expect(after2s.speed).toBeGreaterThan(15);
    expect(after2s.x).toBeGreaterThan(start.x);
  });

  it("never exceeds top speed and gets close to it on a long straight", () => {
    const states = run(
      createCarState(longOval, 0),
      FULL_THROTTLE,
      120 * STEPS_PER_SECOND,
      longOval,
    );
    const maxSpeed = Math.max(...states.map((s) => s.speed));
    expect(maxSpeed).toBeLessThanOrEqual(STOCK_CAR.topSpeed);
    expect(last(states).speed).toBeGreaterThan(0.97 * STOCK_CAR.topSpeed);
  });

  it("brakes to a stop, then reverses slowly when the brake is held", () => {
    const moving = withSpeed(createCarState(oval, 0), 40);
    const braking = run(moving, FULL_BRAKE, 2 * STEPS_PER_SECOND);
    for (let i = 1; i < braking.length; i++) {
      const prev = braking[i - 1];
      const cur = braking[i];
      if (prev && cur && prev.speed > 0) expect(cur.speed).toBeLessThan(prev.speed);
    }
    const reversing = last(run(last(braking), FULL_BRAKE, 10 * STEPS_PER_SECOND));
    expect(reversing.speed).toBeLessThan(0);
    expect(reversing.speed).toBeGreaterThanOrEqual(-STOCK_CAR.reverseTopSpeed);
  });

  it("coasts down without input", () => {
    const moving = withSpeed(createCarState(oval, 0), 30);
    expect(last(run(moving, NEUTRAL_INPUT, STEPS_PER_SECOND)).speed).toBeLessThan(30);
  });

  it("ignores out-of-range and non-numeric inputs", () => {
    const start = createCarState(oval, 0);
    const bad = stepCar(start, { steer: 5, throttle: Number.NaN, brake: -3 }, STOCK_CAR, oval);
    expect(bad.speed).toBe(0);
    const big = stepCar(start, { steer: 0, throttle: 50, brake: 0 }, STOCK_CAR, oval);
    const full = stepCar(start, FULL_THROTTLE, STOCK_CAR, oval);
    expect(big).toEqual(full);
  });
});

describe("stepCar – surface", () => {
  it("is slower on the infield grass than on the track", () => {
    const onTrack = withSpeed(createCarState(oval, 0), 40);
    const onGrass = withSpeed(createCarState(oval, 0, -oval.halfWidth - 20), 40);
    expect(stepCar(onGrass, NEUTRAL_INPUT, STOCK_CAR, oval).surface).toBe(Surface.Grass);
    const trackAfter = last(run(onTrack, NEUTRAL_INPUT, STEPS_PER_SECOND));
    const grassAfter = last(run(onGrass, NEUTRAL_INPUT, STEPS_PER_SECOND));
    expect(grassAfter.speed).toBeLessThan(trackAfter.speed - 5);

    // Flat out on the grass never gets past the grass top speed (≈ half the track's).
    const grassFlatOut = last(run(onGrass, FULL_THROTTLE, 3 * STEPS_PER_SECOND));
    expect(grassFlatOut.speed).toBeLessThanOrEqual(STOCK_GRASS_TOP_SPEED + 1e-6);
  });
});

describe("stepCar – steering and grip", () => {
  it("turns right with positive steer and left with negative steer", () => {
    const moving = withSpeed(createCarState(oval, 0), 20);
    expect(stepCar(moving, { ...NEUTRAL_INPUT, steer: 1 }, STOCK_CAR, oval).heading).toBeLessThan(
      0,
    );
    expect(
      stepCar(moving, { ...NEUTRAL_INPUT, steer: -1 }, STOCK_CAR, oval).heading,
    ).toBeGreaterThan(0);
  });

  it("cannot turn when stopped", () => {
    const stopped = createCarState(oval, 0);
    expect(stepCar(stopped, { ...NEUTRAL_INPUT, steer: 1 }, STOCK_CAR, oval).heading).toBe(0);
  });

  it("the path never turns faster than the tyres grip, and banking adds grip", () => {
    // Full lock and full throttle: the tyres saturate (the car may slide or spin, prompt
    // 09), but the path's sideways acceleration never beats the grip. The rear axle has
    // `rearGripBias` more grip than the front, so that is the bound.
    const speed = 70;
    const left: CarInput = { steer: -1, throttle: 1, brake: 0 };
    const pathAccel = (states: CarState[]): number[] =>
      states.slice(1).map((s, i) => {
        const before = states[i] as CarState;
        let turn = Math.atan2(s.vy, s.vx) - Math.atan2(before.vy, before.vx);
        turn = Math.atan2(Math.sin(turn), Math.cos(turn));
        return Math.abs(turn * STEPS_PER_SECOND * Math.hypot(s.vx, s.vy));
      });
    const onStraight = run(withSpeed(createCarState(oval, 100), speed), left, 120).filter(
      (s) => !s.wallContact,
    );
    const limit = bankedGrip(STOCK_CAR, degToRad(4)) * STOCK_CAR.rearGripBias;
    for (const a of pathAccel(onStraight)) expect(a).toBeLessThanOrEqual(limit + 1e-6);

    const turnMid = PROVING_OVAL_LAYOUT.turn1Apex;
    const banked = run(withSpeed(createCarState(oval, turnMid), speed), left, 20);
    const straight = run(withSpeed(createCarState(oval, 100), speed), left, 20);
    expect(Math.max(...pathAccel(banked))).toBeGreaterThan(Math.max(...pathAccel(straight)));
  });

  it("banking grip follows the banked-turn formula: tyre grip on the flat, more the steeper", () => {
    expect(bankedGrip(STOCK_CAR, 0)).toBe(STOCK_CAR.lateralGrip);
    expect(bankedGrip(STOCK_CAR, degToRad(4))).toBeCloseTo(28.68, 2);
    expect(bankedGrip(STOCK_CAR, degToRad(18))).toBeCloseTo(43.11, 2);
    // Each extra degree of banking adds more grip than the one before.
    let lastGain = 0;
    for (let deg = 1; deg <= 30; deg++) {
      const gain = bankedGrip(STOCK_CAR, degToRad(deg)) - bankedGrip(STOCK_CAR, degToRad(deg - 1));
      expect(gain).toBeGreaterThan(lastGain);
      lastGain = gain;
    }
    // Finite on any banking.
    expect(Number.isFinite(bankedGrip(STOCK_CAR, degToRad(80)))).toBe(true);
  });

  it("available grip: no banking help when not turning into the corner, less on grass", () => {
    const bank = degToRad(18);
    expect(availableGrip(STOCK_CAR, bank, 0, 0)).toBe(STOCK_CAR.lateralGrip);
    expect(availableGrip(STOCK_CAR, bank, 1, 0)).toBe(bankedGrip(STOCK_CAR, bank));
    expect(availableGrip(STOCK_CAR, 0, 1, 1)).toBeCloseTo(
      STOCK_CAR.lateralGrip * STOCK_CAR.offTrackGripFactor,
      12,
    );
  });

  it("full lock and full throttle at the turn-1 apex slides, but does not spin", () => {
    // Banked turn at 70 m/s: the front tyres give up first (understeer), the nose stays
    // close to the path. Spins need a lift, the brakes or a hit (handling S2–S6).
    let car = withSpeed(createCarState(oval, PROVING_OVAL_LAYOUT.turn1Apex), 70);
    for (let i = 0; i < 120; i++) {
      car = stepCar(car, { steer: -1, throttle: 1, brake: 0 }, STOCK_CAR, oval);
      expect(Math.abs(Math.atan2(car.lateralSpeed, car.speed))).toBeLessThan(degToRad(15));
    }
  });

  it("loses speed when asking for more turn than the grip allows (understeer)", () => {
    const moving = withSpeed(createCarState(oval, 100), 70);
    const coast = stepCar(moving, NEUTRAL_INPUT, STOCK_CAR, oval);
    const scrub = stepCar(moving, { ...NEUTRAL_INPUT, steer: 1 }, STOCK_CAR, oval);
    expect(scrub.speed).toBeLessThan(coast.speed);
  });
});

describe("stepCar – outer wall", () => {
  it("stops a car driving straight into the wall", () => {
    const start = createCarState(oval, 50);
    const headOn = withSpeed({ ...start, heading: -Math.PI / 2 }, 30);
    const states = run(headOn, NEUTRAL_INPUT, STEPS_PER_SECOND);
    const hit = states.find((s) => s.wallContact);
    expect(hit?.speed).toBeLessThan(1);
  });

  it("stops the car going through the wall and costs speed", () => {
    // On the front straight, heading 30 degrees towards the outside (south) at 40 m/s.
    const start = createCarState(oval, 50);
    const aimed = withSpeed({ ...start, heading: -degToRad(30) }, 40);
    const states = run(aimed, NEUTRAL_INPUT, 2 * STEPS_PER_SECOND);
    let touched = false;
    for (const s of states) {
      const p = projectToTrack(oval, s.x, s.y);
      expect(p.lateral).toBeLessThanOrEqual(oval.halfWidth - STOCK_CAR.halfWidth + 1e-9);
      touched ||= s.wallContact;
    }
    expect(touched).toBe(true);
    const firstHit = states.find((s) => s.wallContact);
    // More speed is lost than just the part pointing into the wall.
    expect(firstHit?.speed).toBeLessThan(40 * Math.cos(degToRad(30)));
    // After the hit the car slides along the wall, roughly parallel to it.
    expect(Math.abs(last(states).heading)).toBeLessThan(degToRad(5));
  });
});
