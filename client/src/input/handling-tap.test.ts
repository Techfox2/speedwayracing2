// Keyboard steering targets K1–K4 (docs/game-design/cars.md). They live in the client
// because the keyboard ramp lives here; the speed-sensitive full lock they rely on is the
// shared physics' `fullLockYawRate`.
import {
  buildTrack,
  type CarInput,
  type CarState,
  createCarState,
  curvatureAt,
  FIXED_DT,
  fullLockYawRate,
  PROVING_OVAL,
  PROVING_OVAL_LAYOUT,
  poseAt,
  projectToTrack,
  STEPS_PER_SECOND,
  STOCK_CAR,
  stepCar,
} from "@game/shared";
import { describe, expect, it } from "vitest";
import { type DigitalControls, digitalToCarInput } from "./steering.js";

const track = buildTrack(PROVING_OVAL);
/** Turn 1 of the proving oval: where its spiral entry starts, and its constant-radius part. */
const TURN_1_START = PROVING_OVAL_LAYOUT.turn1Start;
const TURN_1_ARC_START = PROVING_OVAL_LAYOUT.turn1ArcStart;
const TURN_1_ARC_END = PROVING_OVAL_LAYOUT.turn1ArcEnd;
const TURN_RADIUS = PROVING_OVAL_LAYOUT.turnRadius;
/** Throttle in the turns: since prompt 06 the banking holds top speed flat out (B1). */
const TURN_THROTTLE = 1;
const KEYS_OFF: DigitalControls = { left: false, right: false, throttle: true, brake: false };
const AIM_DISTANCE = 25;

/** A car at distance `s` and lateral offset `lateral`, pointing along the track at `speed`. */
function carAt(s: number, lateral: number, speed: number): CarState {
  const c = createCarState(track, s, lateral);
  return { ...c, speed, vx: speed * Math.cos(c.heading), vy: speed * Math.sin(c.heading) };
}

/** Keyboard driving: holds `keys(step, state)` each step and steps the physics. */
function drive(
  start: CarState,
  steps: number,
  keys: (step: number, state: CarState) => DigitalControls,
  throttle = 1,
  each?: (state: CarState, input: CarInput, step: number) => void,
): CarState {
  let state = start;
  let steer = 0;
  for (let i = 0; i < steps; i++) {
    const input = { ...digitalToCarInput(keys(i, state), steer, FIXED_DT), throttle };
    steer = input.steer;
    state = stepCar(state, input, STOCK_CAR, track);
    each?.(state, input, i);
  }
  return state;
}

const lateralOf = (s: CarState) => projectToTrack(track, s.x, s.y).lateral;

/** Angle from the car's nose to a point on lane `lane` 25 m ahead, rad (positive = left). */
function aimError(s: CarState, lane: number): number {
  const here = projectToTrack(track, s.x, s.y);
  const ahead = poseAt(track, here.s + AIM_DISTANCE);
  const tx = ahead.x + Math.sin(ahead.heading) * lane;
  const ty = ahead.y - Math.cos(ahead.heading) * lane;
  const a = Math.atan2(ty - s.y, tx - s.x) - s.heading;
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/**
 * Simple keyboard driver for the turns: holds left while the point on `lane` 25 m ahead is
 * further left than the curve alone puts it (aiming along the lane), lets go otherwise.
 * It never presses right.
 */
const tapDriver = (lane: number) => (_step: number, s: CarState) => {
  const here = projectToTrack(track, s.x, s.y);
  const chord = (curvatureAt(track, here.s + AIM_DISTANCE / 2) * AIM_DISTANCE) / 2;
  return { ...KEYS_OFF, left: aimError(s, lane) > chord };
};

/**
 * Lanes of the proving oval with a keyboard driver's speed arriving at the turn: top speed,
 * because the banking holds every lane flat out (B1).
 */
const LANES = [
  [-6, 75],
  [0, 75],
  [6, 75],
] as const;

describe("K1: steering responds quickly at any speed", () => {
  it.each([20, 40, 60, 70, 75])(
    "at %i m/s, holding the key reaches the racing line's turn rate within 0.25 s",
    (speed) => {
      const needed = speed / TURN_RADIUS; // centre lane of the proving oval's turns
      let reachedAt = Number.POSITIVE_INFINITY;
      drive(
        carAt(TURN_1_ARC_START + 40, 0, speed),
        STEPS_PER_SECOND / 2,
        () => ({ ...KEYS_OFF, left: true }),
        TURN_THROTTLE,
        (s, _input, i) => {
          if (Math.abs(s.yawRate) >= needed) reachedAt = Math.min(reachedAt, (i + 1) * FIXED_DT);
        },
      );
      expect(reachedAt).toBeLessThanOrEqual(0.25);
    },
  );
});

describe("K2: holding the key follows the corner", () => {
  it("full lock asks for 1.1–1.4× the racing line's turn rate at racing speed", () => {
    // Racing speed in the turns: top speed on every lane (B1). Until prompt 06 the turns
    // were taken at 67–72 m/s and the lower bound was 1.2; the steering itself is unchanged,
    // the faster turns ask for more of it (1.15× on the inside lane at 75 m/s).
    for (const [lane, speed] of LANES) {
      const ratio = fullLockYawRate(STOCK_CAR, speed) / (speed / (TURN_RADIUS + lane));
      expect(ratio, `lane ${lane} at ${speed} m/s`).toBeGreaterThanOrEqual(1.1);
      expect(ratio, `lane ${lane} at ${speed} m/s`).toBeLessThanOrEqual(1.4);
    }
  });

  it("light taps hold a lane through the turn: no sawing, never the other key", () => {
    for (const [lane, speed] of LANES) {
      let keyDown = 0;
      let worst = 0;
      let rightPressed = false;
      let steps = 0;
      const keys = tapDriver(lane);
      drive(
        carAt(TURN_1_START - 60, lane, speed),
        8 * STEPS_PER_SECOND,
        (i, s) => {
          const k = keys(i, s);
          const here = projectToTrack(track, s.x, s.y);
          if (here.s > TURN_1_ARC_START && here.s < TURN_1_ARC_END - 30) {
            steps++;
            if (k.left) keyDown++;
            if (k.right) rightPressed = true;
            worst = Math.max(worst, Math.abs(here.lateral - lane));
          }
          return k;
        },
        TURN_THROTTLE,
      );
      expect(steps, `lane ${lane}: drove through the turn`).toBeGreaterThan(200);
      expect(rightPressed, `lane ${lane}`).toBe(false);
      // 2 m since prompt 09 (was 1.5 m): the car's yaw rate now builds up and dies down
      // with the tyres instead of following the steering at once, so this on/off tap
      // driver swings a little further about the lane.
      expect(worst, `lane ${lane}: within 2 m of the lane`).toBeLessThan(2);
      // The key is down most of the time: the car follows the corner on a held key with
      // short lifts of the key, not by alternating left and right.
      expect(keyDown / steps, `lane ${lane}: key mostly held`).toBeGreaterThan(0.6);
    }
  });

  it("holding full lock tightens towards the inside: never wide, never a spin", () => {
    for (const [lane, speed] of LANES) {
      // Settle on the lane with the tap driver, then hold full lock for one second.
      const settle = 3 * STEPS_PER_SECOND;
      const keys = tapDriver(lane);
      let atHold = 0;
      let minLateral = Number.POSITIVE_INFINITY;
      let maxLateral = Number.NEGATIVE_INFINITY;
      let maxSlip = 0;
      let wall = false;
      drive(
        carAt(TURN_1_START - 60, lane, speed),
        settle + STEPS_PER_SECOND,
        (i, s) => (i < settle ? keys(i, s) : { ...KEYS_OFF, left: true }),
        TURN_THROTTLE,
        (s, _input, i) => {
          const lateral = lateralOf(s);
          if (i === settle - 1) atHold = lateral;
          if (i < settle) return;
          minLateral = Math.min(minLateral, lateral);
          maxLateral = Math.max(maxLateral, lateral);
          maxSlip = Math.max(maxSlip, Math.abs(Math.atan2(s.lateralSpeed, s.speed)));
          wall ||= s.wallContact;
        },
      );
      expect(wall, `lane ${lane}`).toBe(false);
      expect(maxLateral, `lane ${lane}: never runs wide`).toBeLessThan(atHold + 0.2);
      // Tighter than the lane, but a gradual drift (about 1.3× the needed turn rate).
      expect(minLateral, `lane ${lane}: tightens`).toBeLessThan(atHold - 1);
      expect(minLateral, `lane ${lane}: gently`).toBeGreaterThan(atHold - 8);
      // No spin: the front tyres give up first (understeer); measured ~0.5°.
      expect(maxSlip, `lane ${lane}: no spin`).toBeLessThan((5 * Math.PI) / 180);
    }
  });
});

describe("K3: a short tap at top speed is a lane change, not a swerve", () => {
  /** Front straight, 150 m before the line, centre of the track, at top speed. */
  const start = () => carAt(track.length - 150, 0, STOCK_CAR.topSpeed);

  it("a 0.15 s tap moves the car 1–2 m sideways (0.5 s after the key goes up)", () => {
    const tap = Math.round(0.15 * STEPS_PER_SECOND);
    const end = drive(start(), tap + STEPS_PER_SECOND / 2, (i) => ({
      ...KEYS_OFF,
      right: i < tap,
    }));
    const shift = lateralOf(end);
    expect(shift).toBeGreaterThanOrEqual(1);
    expect(shift).toBeLessThanOrEqual(2);
  });

  it("a 0.5 s hold from the middle moves it one lane (3–5 m), off the wall, by the time the steering is centred", () => {
    // The car keeps its new heading after the key goes up (nothing straightens it), so it
    // drifts on until the driver counter-steers. At top speed a full 0.5 s hold builds
    // more sideways speed than the grip can take away in the 4–5 m left to the wall: see
    // open question #34 and docs/game-design/cars.md.
    const hold = STEPS_PER_SECOND / 2;
    let shiftAtCentre: number | undefined;
    let wall = false;
    drive(
      start(),
      STEPS_PER_SECOND,
      (i) => ({ ...KEYS_OFF, right: i < hold }),
      1,
      (s, input, i) => {
        if (shiftAtCentre !== undefined) return;
        wall ||= s.wallContact;
        if (i >= hold && input.steer === 0) shiftAtCentre = lateralOf(s);
      },
    );
    expect(wall).toBe(false);
    expect(shiftAtCentre).toBeGreaterThanOrEqual(3);
    expect(shiftAtCentre).toBeLessThanOrEqual(5);
  });
});

describe("K4: releasing the key centres the steering quickly", () => {
  it("returns from full lock to centre within 0.2 s", () => {
    let steer = 1;
    let steps = 0;
    while (steer !== 0 && steps < STEPS_PER_SECOND) {
      steer = digitalToCarInput(KEYS_OFF, steer, FIXED_DT).steer;
      steps++;
    }
    expect(steps * FIXED_DT).toBeLessThanOrEqual(0.2);
  });

  it("the car stops turning once the steering is centred", () => {
    // Restated in prompt 09: the yaw rate is the car's own now and the tyres take it away,
    // so it falls to (almost) nothing within 0.2 s instead of being exactly 0.
    const hold = Math.round(0.4 * STEPS_PER_SECOND);
    let yaw = 1;
    let held = 0;
    drive(
      carAt(TURN_1_ARC_START + 40, 0, 66),
      hold + Math.round(0.2 * STEPS_PER_SECOND),
      (i) => ({ ...KEYS_OFF, left: i < hold }),
      TURN_THROTTLE,
      (s, _input, i) => {
        if (i === hold - 1) held = s.yawRate;
        yaw = s.yawRate;
      },
    );
    expect(Math.abs(held)).toBeGreaterThan(0.3);
    expect(Math.abs(yaw)).toBeLessThan(0.01);
  });
});

describe("C1: a keyboard correction on the straight costs almost no speed (prompt 12)", () => {
  it("a 0.15 s tap through the real key ramp at top speed costs under 0.5 km/h", () => {
    // Cornering drag (docs/game-design/cars.md, C1–C5) charges for sideways work; a short
    // correction barely loads the tyres, so it must stay nearly free. Measured 1 s after
    // the tap against the same second with no keys, on the front straight.
    const start = () => carAt(track.length - 150, 0, STOCK_CAR.topSpeed);
    const steps = Math.round(1.15 * STEPS_PER_SECOND);
    const tap = Math.round(0.15 * STEPS_PER_SECOND);
    const tapped = drive(start(), steps, (i) => ({ ...KEYS_OFF, right: i < tap }));
    const untouched = drive(start(), steps, () => KEYS_OFF);
    const costKmh = (untouched.speed - tapped.speed) * 3.6;
    expect(costKmh).toBeGreaterThanOrEqual(0);
    expect(costKmh).toBeLessThan(0.5);
  });
});
