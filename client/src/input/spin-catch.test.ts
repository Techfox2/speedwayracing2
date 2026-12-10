// Handling targets S4 and S7 (docs/game-design/cars.md) through the real input paths:
// the keyboard ramp (`digitalToCarInput`) and the gamepad stick curve (`stickToSteer`).
// The raw-input versions of S2–S6 live in shared/src/testing/handling.test.ts.
import {
  buildTrack,
  type CarInput,
  type CarParams,
  type CarState,
  DUSTVALE_BOWL,
  FIXED_DT,
  hostsCarClass,
  OPEN_CAR,
  PROVING_OVAL,
  PROVING_OVAL_LAYOUT,
  STOCK_CAR,
  stepCar,
  TRACK_LIST,
  type Track,
} from "@game/shared";
import {
  counterSteer,
  type DriverSetup,
  driverInput,
  driveToMidTurn,
  isSpinning,
  laneSetup,
  runScenario,
  slidingCar,
  slipAngle,
} from "@game/shared/testing";
import { describe, expect, it } from "vitest";
import { stickToSteer } from "./gamepad.js";
import { digitalToCarInput } from "./steering.js";

const DEG = Math.PI / 180;
const proving = buildTrack(PROVING_OVAL);
const dustvale = buildTrack(DUSTVALE_BOWL);

/**
 * A keyboard player catching a slide: presses the key on the side the counter-steer is
 * wanted while the steering is short of it, lets go when it has gone past (the ramp takes
 * the steering back towards centre), never more than the keys allow.
 */
function keyboardCatcher(): (car: CarState) => CarInput {
  let steer = 0;
  return (car) => {
    const want = counterSteer(car);
    const right = want > steer + 0.05 && want > -0.05;
    const left = want < steer - 0.05 && want < 0.05;
    steer = digitalToCarInput(
      { left, right, throttle: false, brake: false },
      steer,
      FIXED_DT,
    ).steer;
    return { steer, throttle: 0, brake: 0 };
  };
}

/** Stick travel, full deflection per second: a thumb takes about 0.1 s across the range. */
const STICK_RATE = 10;

/**
 * A gamepad player catching a slide: moves the stick (at a thumb's speed) to where the
 * counter-steer is wanted, and the stick curve turns that into steering. The thumb aims
 * for the deflection the curve needs, as a practised player does.
 */
function gamepadCatcher(): (car: CarState) => CarInput {
  let axis = 0;
  return (car) => {
    const want = counterSteer(car);
    // Invert the response curve (exponent 1.5 after a 0.12 dead zone) to find the aim.
    const aim = want === 0 ? 0 : Math.sign(want) * (0.12 + 0.88 * Math.abs(want) ** (1 / 1.5));
    const step = STICK_RATE * FIXED_DT;
    axis = Math.abs(aim - axis) <= step ? aim : axis + Math.sign(aim - axis) * step;
    return { steer: stickToSteer(axis), throttle: 0, brake: 0 };
  };
}

/** Seconds until the slip first falls under 2° (Infinity if the car spins first). */
function secondsToCatch(track: Track, start: CarState, drive: (car: CarState) => CarInput): number {
  let car = start;
  for (let i = 0; i < 5 / FIXED_DT; i++) {
    car = stepCar(car, drive(car), STOCK_CAR, track);
    if (isSpinning(car)) return Number.POSITIVE_INFINITY;
    if (Math.abs(slipAngle(car)) < 2 * DEG) return (i + 1) * FIXED_DT;
  }
  return Number.POSITIVE_INFINITY;
}

describe("S4: below the point of no return, keyboard and gamepad both catch the slide", () => {
  const cases: { name: string; t: Track; s: number }[] = [
    { name: "Proving Oval", t: proving, s: PROVING_OVAL_LAYOUT.turn1Apex },
    { name: "Dustvale Bowl", t: dustvale, s: 220 },
  ];
  for (const { name, t, s } of cases) {
    for (const speed of [50, 70]) {
      it(`${name} at ${speed} m/s: a 20° slide is caught on both, a 35° one is not`, () => {
        for (const [device, make] of [
          ["keyboard", keyboardCatcher],
          ["gamepad", gamepadCatcher],
        ] as const) {
          // Caught: the slide is gone (under 2°) within 2 s, without a spin first. The
          // catcher follows no line, so afterwards it may run on into the wall.
          expect(
            secondsToCatch(t, slidingCar(t, s, -3, speed, 20 * DEG), make()),
            device,
          ).toBeLessThan(2);
          const lost = runScenario(t, slidingCar(t, s, -3, speed, 35 * DEG), make(), 5);
          expect(lost.spun, device).toBe(true);
        }
      });
    }
  }
});

/**
 * Keyboard-only driving of the test driver's line: the steering keys chase the steering
 * the driver wants through the real key ramp, and the throttle and brake keys are pulsed
 * (on/off, as a keyboard player feathers them) to match its pedals on average.
 */
function keyboardDriver(
  track: Track,
  setup: DriverSetup,
  params: CarParams = STOCK_CAR,
): (car: CarState) => CarInput {
  let steer = 0;
  let throttleDebt = 0;
  let brakeDebt = 0;
  return (car) => {
    const want = driverInput(car, track, setup, params);
    const right = want.steer > steer + 0.02 && want.steer > -0.02;
    const left = want.steer < steer - 0.02 && want.steer < 0.02;
    throttleDebt += want.throttle;
    brakeDebt += want.brake;
    const throttle = throttleDebt >= 0.5;
    const brake = brakeDebt >= 0.5;
    if (throttle) throttleDebt -= 1;
    if (brake) brakeDebt -= 1;
    const input = digitalToCarInput({ left, right, throttle, brake }, steer, FIXED_DT);
    steer = input.steer;
    return input;
  };
}

/** S7 lines: Dustvale's turns need a lift or the brakes (T1); the others are flat out. */
function s7Setup(track: Track): DriverSetup {
  return track.def.id === "dustvale-bowl"
    ? laneSetup("centre", { kind: "grip", use: 0.95, decel: 8 }, track)
    : laneSetup("centre", { kind: "flat" }, track);
}

/** Two laps through the key ramp; returns what happened. */
function keyboardLaps(track: Track, setup: DriverSetup, params: CarParams) {
  const drive = keyboardDriver(track, setup, params);
  const start = slidingCar(track, 0, setup.straightLateral, 30, 0);
  let car: CarState = { ...start, yawRate: 0 };
  let maxSlip = 0;
  let spun = false;
  let wall = false;
  let travelled = 0;
  const steps = Math.round((2 * track.length) / 40 / FIXED_DT) + 60 * 60;
  for (let i = 0; i < steps && travelled < 2 * track.length; i++) {
    car = stepCar(car, drive(car), params, track);
    travelled += Math.hypot(car.vx, car.vy) * FIXED_DT;
    if (i > 120) maxSlip = Math.max(maxSlip, Math.abs(slipAngle(car)));
    spun ||= isSpinning(car);
    wall ||= car.wallContact;
  }
  return { travelled, spun, wall, maxSlip };
}

describe("S7 (SRL Open, prompt 10): keyboard alone drives the open car cleanly", () => {
  const openTracks = TRACK_LIST.filter((t) => hostsCarClass(t.def.id, OPEN_CAR.id));
  it.each(openTracks.map((t) => [t.def.name, t.def] as const))(
    "%s: two clean flat-out laps through the key ramp, no spin, no wall",
    (_name, def) => {
      const track = buildTrack(def);
      // O3: the open car holds every lane flat out on its tracks.
      const setup = laneSetup("centre", { kind: "flat" }, track);
      const run = keyboardLaps(track, setup, OPEN_CAR);
      expect(run.travelled).toBeGreaterThanOrEqual(2 * track.length);
      expect(run.spun).toBe(false);
      expect(run.wall).toBe(false);
      expect(run.maxSlip).toBeLessThan(3 * DEG);
    },
    60_000,
  );
});

describe("S7: keyboard alone can drive cleanly", () => {
  it.each(TRACK_LIST.map((t) => [t.def.name, t.def] as const))(
    "%s: two clean laps through the key ramp, no spin, no wall",
    (_name, def) => {
      const track = buildTrack(def);
      const setup = s7Setup(track);
      const drive = keyboardDriver(track, setup);
      const start = slidingCar(track, 0, setup.straightLateral, 30, 0);
      let car: CarState = { ...start, yawRate: 0 };
      let maxSlip = 0;
      let spun = false;
      let wall = false;
      let travelled = 0;
      const steps = Math.round((2 * track.length) / 40 / FIXED_DT) + 60 * 60;
      for (let i = 0; i < steps && travelled < 2 * track.length; i++) {
        car = stepCar(car, drive(car), STOCK_CAR, track);
        travelled += Math.hypot(car.vx, car.vy) * FIXED_DT;
        if (i > 120) maxSlip = Math.max(maxSlip, Math.abs(slipAngle(car)));
        spun ||= isSpinning(car);
        wall ||= car.wallContact;
      }
      expect(travelled).toBeGreaterThanOrEqual(2 * track.length);
      expect(spun).toBe(false);
      expect(wall).toBe(false);
      expect(maxSlip).toBeLessThan(3 * DEG);
    },
    60_000,
  );

  it("catches the S2 lift-off slide on Dustvale Bowl with the keys", () => {
    const { car, input } = driveToMidTurn(
      dustvale,
      laneSetup("inside", { kind: "grip", use: 0.98, decel: 8 }, dustvale),
    );
    const keys = keyboardCatcher();
    const lift: CarInput = { steer: input.steer, throttle: 0, brake: 0 };
    const caught = runScenario(dustvale, car, (c, t) => (t < 0.25 ? lift : keys(c)), 5);
    expect(caught.spun).toBe(false);
    expect(caught.endSlip).toBeLessThan(2 * DEG);
  });
});
