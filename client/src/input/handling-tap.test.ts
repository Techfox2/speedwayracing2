// Keyboard steering targets K1–K3 and C1 (docs/game-design/cars.md), prompt 13: snap
// steering. They live in the client because the key mapping lives here; the speed-sensitive
// full lock they rely on is the shared physics' `fullLockYawRate`. K4 (catching slides on
// the keys: S4, S7) is in ./spin-catch.test.ts.
import {
  BRINECLIFF_SPEEDWAY_LAYOUT,
  buildTrack,
  type CarParams,
  type CarState,
  createCarState,
  curvatureAt,
  DUSTVALE_BOWL_LAYOUT,
  FIXED_DT,
  fullLockYawRate,
  GT_MAKE_IDS,
  GT_MAKE_PARAMS,
  hostsCarClass,
  LARKMOOR_SUPERSPEEDWAY_LAYOUT,
  OPEN_CAR,
  PROVING_OVAL,
  PROVING_OVAL_LAYOUT,
  projectToTrack,
  STEPS_PER_SECOND,
  STOCK_CAR,
  stepCar,
  TRACK_LIST,
  type Track,
  type TrackData,
} from "@game/shared";
import {
  type DriverSetup,
  driverInput,
  isSpinning,
  type Lane,
  laneSetup,
  slipAngle,
} from "@game/shared/testing";
import { describe, expect, it } from "vitest";
import { createKeyboardInput } from "./keyboard.js";
import { keyboardOnly, pedalKeys, TAP_PERIOD_STEPS } from "./keyboard-test-driver.js";
import { type DigitalControls, digitalToCarInput, KEYBOARD_STEERING } from "./steering.js";

const DEG = Math.PI / 180;
/** S1: clean driving never slides wider than this (docs/game-design/cars.md). */
const S1_SLIP = 1.5 * DEG;
/** Every class, and every SRL GT make (prompt 17, G5). */
const CLASSES: readonly CarParams[] = [
  STOCK_CAR,
  OPEN_CAR,
  ...GT_MAKE_IDS.map((m) => GT_MAKE_PARAMS[m]),
];
/** A car's name in the test titles: its class, or its make for SRL GT. */
const label = (params: CarParams) => params.make ?? params.id;
/** The ovals SRL GT races on (prompt 17). */
const GT_OVALS: ReadonlySet<string> = new Set(["proving-oval", "brinecliff-speedway"]);
const LANES: readonly Lane[] = ["inside", "centre", "outside"];
const KEYS_OFF: DigitalControls = { left: false, right: false, throttle: true, brake: false };

/** Turn 1 of every track: where it starts, its constant-radius arc, where it ends (m). */
const TURN_1: Readonly<Record<string, { start: number; arc0: number; arc1: number; end: number }>> =
  {
    "proving-oval": {
      start: PROVING_OVAL_LAYOUT.turn1Start,
      arc0: PROVING_OVAL_LAYOUT.turn1ArcStart,
      arc1: PROVING_OVAL_LAYOUT.turn1ArcEnd,
      end: PROVING_OVAL_LAYOUT.backStraightStart,
    },
    ...Object.fromEntries(
      [
        ["dustvale-bowl", DUSTVALE_BOWL_LAYOUT],
        ["brinecliff-speedway", BRINECLIFF_SPEEDWAY_LAYOUT],
        ["larkmoor-superspeedway", LARKMOOR_SUPERSPEEDWAY_LAYOUT],
      ].map(([id, l]) => {
        const layout = l as typeof DUSTVALE_BOWL_LAYOUT;
        return [
          id,
          {
            start: layout.turn1Start,
            arc0: layout.turn1ArcStart,
            arc1: layout.turn1ArcEnd,
            end: layout.turn1End,
          },
        ];
      }),
    ),
  };

function turn1Of(track: Track) {
  const turn = TURN_1[track.def.id];
  if (turn === undefined) throw new Error(`No turn 1 for ${track.def.id}`);
  return turn;
}

/** A car at distance `s` and lateral offset `lateral`, pointing along the track at `speed`. */
function carAt(track: Track, s: number, lateral: number, speed: number): CarState {
  const c = createCarState(track, s, lateral);
  return { ...c, speed, vx: speed * Math.cos(c.heading), vy: speed * Math.sin(c.heading) };
}

const lateralOf = (track: Track, s: CarState) => projectToTrack(track, s.x, s.y).lateral;

/**
 * The K2 driver's line and pace: flat out wherever the banking holds it (every lane of the
 * big tracks, both classes), and on Dustvale Bowl, where full lock limits the speed, at 90%
 * of the speed at which full lock just holds the line (at 95%, S7's pace, full lock only just
 * holds it and a held key cannot tighten it).
 */
function k2Setup(track: Track, lane: Lane): DriverSetup {
  return track.def.id === "dustvale-bowl"
    ? laneSetup(lane, { kind: "grip", use: 0.9, decel: 8 }, track)
    : laneSetup(lane, { kind: "flat" }, track);
}

/** One K2 run: two laps tapping on the keys; numbers from lap 2. */
interface TapRun {
  /** Furthest from the lane anywhere in a turn, m. */
  readonly worstInTurns: number;
  /** Furthest from the lane in turn 1 (spirals included), m. */
  readonly worstTurn1: number;
  /** Mean distance from the lane in turn 1, m. */
  readonly meanTurn1: number;
  readonly wallSteps: number;
  readonly spun: boolean;
  /** Largest slip angle after the first second, rad. */
  readonly maxSlip: number;
  /** Share of the turn steps with a steering key down. */
  readonly keyDown: number;
  /** Key presses per second in the turns. */
  readonly tapsPerSecond: number;
  /** Lowest speed in turn 1's arc, m/s, and full lock's turn rate there over the lane's need. */
  readonly arcSpeed: number;
  readonly fullLockRatio: number;
}

function tapLaps(data: TrackData, params: CarParams, lane: Lane): TapRun {
  const track = buildTrack(data.def);
  const setup = k2Setup(track, lane);
  const turn1 = turn1Of(track);
  let down = false;
  const drive = keyboardOnly(
    (car) => driverInput(car, track, setup, params),
    TAP_PERIOD_STEPS,
    (keys) => {
      down = keys.left || keys.right;
    },
  );
  let car: CarState = { ...carAt(track, 0, setup.straightLateral, 30), yawRate: 0 };
  let travelled = 0;
  let worstInTurns = 0;
  let worstTurn1 = 0;
  let sumTurn1 = 0;
  let stepsTurn1 = 0;
  let wallSteps = 0;
  let spun = false;
  let maxSlip = 0;
  let turnSteps = 0;
  let downSteps = 0;
  let presses = 0;
  let wasDown = false;
  let arcSpeed = Number.POSITIVE_INFINITY;
  const maxSteps = Math.round((2 * track.length) / 30 / FIXED_DT);
  for (let i = 0; i < maxSteps && travelled < 2 * track.length; i++) {
    car = stepCar(car, drive(car), params, track);
    travelled += Math.hypot(car.vx, car.vy) * FIXED_DT;
    if (car.wallContact) wallSteps++;
    spun ||= isSpinning(car);
    if (i >= STEPS_PER_SECOND) maxSlip = Math.max(maxSlip, Math.abs(slipAngle(car)));
    if (travelled < track.length) continue;
    const here = projectToTrack(track, car.x, car.y);
    if (curvatureAt(track, here.s) === 0) continue;
    const error = Math.abs(here.lateral - setup.turnLateral);
    worstInTurns = Math.max(worstInTurns, error);
    turnSteps++;
    if (down) downSteps++;
    if (down && !wasDown) presses++;
    wasDown = down;
    if (here.s >= turn1.start && here.s < turn1.end) {
      worstTurn1 = Math.max(worstTurn1, error);
      sumTurn1 += error;
      stepsTurn1++;
    }
    if (here.s >= turn1.arc0 && here.s < turn1.arc1) arcSpeed = Math.min(arcSpeed, car.speed);
  }
  const radius =
    1 / Math.abs(curvatureAt(track, (turn1.arc0 + turn1.arc1) / 2)) + setup.turnLateral;
  return {
    worstInTurns,
    worstTurn1,
    meanTurn1: sumTurn1 / Math.max(1, stepsTurn1),
    wallSteps,
    spun,
    maxSlip,
    keyDown: downSteps / Math.max(1, turnSteps),
    tapsPerSecond: presses / Math.max(1, turnSteps * FIXED_DT),
    arcSpeed,
    fullLockRatio:
      (KEYBOARD_STEERING.snapAngle * fullLockYawRate(params, arcSpeed)) / (arcSpeed / radius),
  };
}

/**
 * Every (oval, class, lane) the K2 driver runs, in menu order. Road courses (prompt 14) have
 * no lanes and need braking: their keyboard driving is left to a playtest (open question #52).
 */
const K2_CASES = CLASSES.flatMap((params) =>
  TRACK_LIST.filter(
    (data) =>
      !data.def.road &&
      (params.make ? GT_OVALS.has(data.def.id) : hostsCarClass(data.def.id, params.id)),
  ).flatMap((data) => LANES.map((lane) => ({ data, params, lane }))),
);

describe("K1: snap steering is instant", () => {
  function key(type: "keydown" | "keyup", code: string): Event {
    const event = new Event(type, { cancelable: true });
    Object.assign(event, { code, repeat: false });
    return event;
  }

  it("through the real keyboard: the step after a press steers the snap angle, the step after a release is straight", () => {
    const target = new EventTarget();
    const keyboard = createKeyboardInput(target);
    const sample = () => keyboard.sample(FIXED_DT, { speed: STOCK_CAR.topSpeed }).steer;
    expect(sample()).toBe(0);
    target.dispatchEvent(key("keydown", "ArrowLeft"));
    expect(sample()).toBe(-KEYBOARD_STEERING.snapAngle);
    // Holding longer never steers more.
    for (let i = 0; i < STEPS_PER_SECOND; i++) expect(sample()).toBe(-KEYBOARD_STEERING.snapAngle);
    target.dispatchEvent(key("keyup", "ArrowLeft"));
    expect(sample()).toBe(0);
    // The other key straight away: straight to the other side, no ramp through the middle.
    target.dispatchEvent(key("keydown", "ArrowLeft"));
    expect(sample()).toBe(-KEYBOARD_STEERING.snapAngle);
    target.dispatchEvent(key("keyup", "ArrowLeft"));
    target.dispatchEvent(key("keydown", "KeyD"));
    expect(sample()).toBe(KEYBOARD_STEERING.snapAngle);
    // Both held: straight.
    target.dispatchEvent(key("keydown", "KeyA"));
    expect(sample()).toBe(0);
    keyboard.dispose();
  });

  it.each([20, 45, 75])(
    "at %i m/s the car starts turning in the step of the press and stops within 0.25 s of the release",
    (speed) => {
      const track = buildTrack(PROVING_OVAL);
      const start = carAt(track, track.length - 150, 0, speed);
      const first = stepCar(
        start,
        digitalToCarInput({ ...KEYS_OFF, left: true }),
        STOCK_CAR,
        track,
      );
      expect(first.yawRate).toBeGreaterThan(start.yawRate);
      const hold = Math.round(0.3 * STEPS_PER_SECOND);
      let car = first;
      for (let i = 1; i < hold; i++) {
        car = stepCar(car, digitalToCarInput({ ...KEYS_OFF, left: true }), STOCK_CAR, track);
      }
      expect(car.yawRate).toBeGreaterThan(0.1);
      for (let i = 0; i < Math.round(0.25 * STEPS_PER_SECOND); i++) {
        car = stepCar(car, digitalToCarInput(KEYS_OFF), STOCK_CAR, track);
      }
      // The tyres take the yaw away once the wheels are straight (prompt 09).
      expect(Math.abs(car.yawRate)).toBeLessThan(0.01);
    },
  );
});

describe("K2: tapping holds the line, holding the key tightens it", () => {
  const runs = new Map<string, TapRun>();
  const runOf = (data: TrackData, params: CarParams, lane: Lane): TapRun => {
    const id = `${data.def.id}/${label(params)}/${lane}`;
    let run = runs.get(id);
    if (run === undefined) {
      run = tapLaps(data, params, lane);
      runs.set(id, run);
    }
    return run;
  };

  it.each(K2_CASES.map((c) => [c.data.def.name, label(c.params), c.lane, c] as const))(
    "%s, %s car, %s lane: tapping at a steady 0.2 s rhythm holds the lane through every turn",
    (_track, _class, _lane, { data, params, lane }) => {
      const run = runOf(data, params, lane);
      expect(run.wallSteps).toBe(0);
      expect(run.spun).toBe(false);
      expect(run.maxSlip).toBeLessThan(S1_SLIP);
      // Measured 0.46–1.18 m; the old ramp's tap driver was allowed 2 m.
      expect(run.worstInTurns).toBeLessThan(1.5);
      // Tapping, not holding: the key is up part of every turn.
      expect(run.keyDown).toBeLessThan(0.9);
      // A held key turns the car a little more than the line needs (see the next test).
      expect(run.fullLockRatio).toBeGreaterThan(1.05);
    },
    60_000,
  );

  it.each(K2_CASES.map((c) => [c.data.def.name, label(c.params), c.lane, c] as const))(
    "%s, %s car, %s lane: holding the key tightens the line, never wide, no slide",
    (_track, _class, _lane, { data, params, lane }) => {
      // Tap into turn 1 on lap 2 until 20% into its arc, then hold the key.
      const track = buildTrack(data.def);
      const setup = k2Setup(track, lane);
      const turn1 = turn1Of(track);
      const drive = keyboardOnly((car) => driverInput(car, track, setup, params));
      let car: CarState = { ...carAt(track, 0, setup.straightLateral, 30), yawRate: 0 };
      let travelled = 0;
      const holdAt = turn1.arc0 + 0.2 * (turn1.arc1 - turn1.arc0);
      for (let i = 0; i < 300 * STEPS_PER_SECOND; i++) {
        car = stepCar(car, drive(car), params, track);
        travelled += Math.hypot(car.vx, car.vy) * FIXED_DT;
        const s = projectToTrack(track, car.x, car.y).s;
        if (travelled > track.length && s > holdAt && s < turn1.arc1) break;
      }
      const atHold = lateralOf(track, car);
      // On Dustvale full lock has less in hand (1.17× the line's need at the K2 pace,
      // against 1.2–2.5× elsewhere), so the held key tightens more slowly there.
      const tighten = track.def.id === "dustvale-bowl" ? 0.5 : 1;
      const pedals = pedalKeys();
      let inside = Number.POSITIVE_INFINITY;
      let widest = Number.NEGATIVE_INFINITY;
      let maxSlip = 0;
      let wall = false;
      for (let i = 0; i < STEPS_PER_SECOND; i++) {
        const want = driverInput(car, track, setup, params);
        car = stepCar(
          car,
          digitalToCarInput({ left: true, right: false, ...pedals(want, car.brake) }),
          params,
          track,
        );
        const lateral = lateralOf(track, car);
        widest = Math.max(widest, lateral);
        maxSlip = Math.max(maxSlip, Math.abs(slipAngle(car)));
        wall ||= car.wallContact;
        if (lateral < atHold - tighten) {
          inside = (i + 1) * FIXED_DT;
          break;
        }
      }
      expect(wall).toBe(false);
      // 1 m inside the lane within a second of holding the key (0.5 m on Dustvale); measured
      // 0.23–0.32 s on Larkmoor, 0.45–0.65 s on the Proving Oval, 0.6–0.9 s on Brinecliff and
      // 0.55–0.95 s on Dustvale, at most 0.22 m wide first (Dustvale's centre lane).
      expect(inside).toBeLessThanOrEqual(1);
      expect(widest).toBeLessThan(atHold + 0.3);
      expect(maxSlip).toBeLessThan(S1_SLIP);
    },
    60_000,
  );
});

describe("K3: a short tap at top speed is a small correction, not a swerve", () => {
  it.each(CLASSES.map((p) => [label(p), p] as const))(
    "%s car: a 0.1 s tap moves the car 0.5–1.5 m sideways by the time it stops turning",
    (_id, params) => {
      // Front straight of the proving oval, 150 m before the line, centre, top speed.
      const track = buildTrack(PROVING_OVAL);
      let car = carAt(track, track.length - 150, 0, params.topSpeed);
      const tap = Math.round(0.1 * STEPS_PER_SECOND);
      let shift: number | undefined;
      let maxSlip = 0;
      let wall = false;
      for (let i = 0; i < tap + STEPS_PER_SECOND / 2; i++) {
        car = stepCar(car, digitalToCarInput({ ...KEYS_OFF, right: i < tap }), params, track);
        maxSlip = Math.max(maxSlip, Math.abs(slipAngle(car)));
        wall ||= car.wallContact;
        if (shift === undefined && i >= tap && Math.abs(car.yawRate) < 0.01) {
          shift = lateralOf(track, car);
        }
      }
      // Measured 0.77 m (stock) and 0.86 m (open), 0.15–0.2 s after the key goes up. The car
      // then runs on along its new heading (3.4° stock, 3.6° open: 2.2 and 2.9 m from the
      // middle 0.5 s after the key went up) until the player taps back: nothing straightens
      // it (open question #34).
      expect(shift).toBeGreaterThanOrEqual(0.5);
      expect(shift).toBeLessThanOrEqual(1.5);
      expect(wall).toBe(false);
      expect(maxSlip).toBeLessThan(S1_SLIP);
    },
  );
});

describe("C1: a keyboard correction on the straight costs almost no speed (prompt 12)", () => {
  it.each(CLASSES.map((p) => [label(p), p] as const))(
    "%s car: a 0.1 s snap tap at top speed costs under 0.75 km/h",
    (_id, params) => {
      // Cornering drag (docs/game-design/cars.md, C1–C5) charges for sideways work. A snap
      // tap at top speed works the front tyres at their peak for the whole tap (the old
      // 0.15 s ramp tap reached 0.6 of lock), so it costs more than the old tap's 0.15 km/h:
      // measured 0.59 (stock) and 0.47 km/h (open), 1 s after the tap against no keys.
      const track = buildTrack(PROVING_OVAL);
      const tap = Math.round(0.1 * STEPS_PER_SECOND);
      const run = (tapped: boolean) => {
        let car = carAt(track, track.length - 150, 0, params.topSpeed);
        for (let i = 0; i < tap + STEPS_PER_SECOND; i++) {
          const keys = { ...KEYS_OFF, right: tapped && i < tap };
          car = stepCar(car, digitalToCarInput(keys), params, track);
        }
        return car;
      };
      const costKmh = (run(false).speed - run(true).speed) * 3.6;
      expect(costKmh).toBeGreaterThanOrEqual(0);
      expect(costKmh).toBeLessThan(0.75);
    },
  );
});
