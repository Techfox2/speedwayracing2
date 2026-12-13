// Handling targets S4 and S7 (docs/game-design/cars.md) through the real input paths:
// the keyboard's snap steering (`digitalToCarInput`, tapped by ./keyboard-test-driver.ts;
// K4 since prompt 13) and the gamepad stick curve (`stickToSteer`).
// The raw-input versions of S2–S6 live in shared/src/testing/handling.test.ts.
import {
  BRINECLIFF_SPEEDWAY,
  BRINECLIFF_SPEEDWAY_LAYOUT,
  buildTrack,
  type CarInput,
  type CarParams,
  type CarState,
  DUSTVALE_BOWL,
  FIXED_DT,
  GT_MAKE_IDS,
  GT_MAKE_PARAMS,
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
  racingLineSetup,
  runScenario,
  slidingCar,
  slipAngle,
} from "@game/shared/testing";
import { describe, expect, it } from "vitest";
import { stickToSteer } from "./gamepad.js";
import { CATCH_TAP_PERIOD_STEPS, keyboardOnly, rhythmTapper } from "./keyboard-test-driver.js";
import { digitalToCarInput } from "./steering.js";

const DEG = Math.PI / 180;
const proving = buildTrack(PROVING_OVAL);
const dustvale = buildTrack(DUSTVALE_BOWL);

/**
 * A keyboard player catching a slide with snap steering: counter-steer taps at a quick
 * steady rhythm (one every 0.1 s), each held for the share of the tap the counter-steer asks
 * for, off the throttle.
 */
function keyboardCatcher(): (car: CarState) => CarInput {
  const tap = rhythmTapper(CATCH_TAP_PERIOD_STEPS);
  return (car) => digitalToCarInput({ ...tap(counterSteer(car)), throttle: false, brake: false });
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
function secondsToCatch(
  track: Track,
  start: CarState,
  drive: (car: CarState) => CarInput,
  params: CarParams = STOCK_CAR,
): number {
  let car = start;
  for (let i = 0; i < 5 / FIXED_DT; i++) {
    car = stepCar(car, drive(car), params, track);
    if (isSpinning(car)) return Number.POSITIVE_INFINITY;
    if (Math.abs(slipAngle(car)) < 2 * DEG) return (i + 1) * FIXED_DT;
  }
  return Number.POSITIVE_INFINITY;
}

describe("S4: below the point of no return, keyboard and gamepad both catch the slide", () => {
  const brinecliff = buildTrack(BRINECLIFF_SPEEDWAY);
  const cases: { name: string; t: Track; s: number; params: CarParams }[] = [
    { name: "Proving Oval", t: proving, s: PROVING_OVAL_LAYOUT.turn1Apex, params: STOCK_CAR },
    { name: "Dustvale Bowl", t: dustvale, s: 220, params: STOCK_CAR },
    { name: "Proving Oval", t: proving, s: PROVING_OVAL_LAYOUT.turn1Apex, params: OPEN_CAR },
    {
      name: "Brinecliff",
      t: brinecliff,
      s: BRINECLIFF_SPEEDWAY_LAYOUT.turn1Apex,
      params: OPEN_CAR,
    },
    // Every SRL GT make on the two GT ovals (prompt 17, G5).
    ...GT_MAKE_IDS.flatMap((m) => [
      {
        name: "Proving Oval",
        t: proving,
        s: PROVING_OVAL_LAYOUT.turn1Apex,
        params: GT_MAKE_PARAMS[m],
      },
      {
        name: "Brinecliff",
        t: brinecliff,
        s: BRINECLIFF_SPEEDWAY_LAYOUT.turn1Apex,
        params: GT_MAKE_PARAMS[m],
      },
    ]),
  ];
  for (const { name, t, s, params } of cases) {
    for (const speed of [50, 70]) {
      it(`${name}, ${params.make ?? params.id} car at ${speed} m/s: counter-steer taps catch a 25° slide, the stick a 20° one; 35° spins on both`, () => {
        // K4 (prompt 13): snap steering catches slides up to about 25° on the keys (28–32°
        // measured, the same as raw input). Caught: the slide is gone (under 2°) within 2 s,
        // without a spin first. The catcher follows no line, so afterwards it may run on
        // into the wall.
        for (const [device, make, angle] of [
          ["keyboard", keyboardCatcher, 25],
          ["gamepad", gamepadCatcher, 20],
        ] as const) {
          expect(
            secondsToCatch(t, slidingCar(t, s, -3, speed, angle * DEG), make(), params),
            device,
          ).toBeLessThan(2);
          const lost = runScenario(t, slidingCar(t, s, -3, speed, 35 * DEG), make(), 5, params);
          expect(lost.spun, device).toBe(true);
        }
      });
    }
  }
});

/**
 * Keyboard-only driving of the test driver's line: the steering keys tap at the K2 rhythm
 * (0.2 s) towards the steering the driver wants, through the real snap steering, and the
 * throttle and brake keys are pulsed (on/off, as a keyboard player feathers them) to match
 * its pedals on average.
 */
function keyboardDriver(
  track: Track,
  setup: DriverSetup,
  params: CarParams = STOCK_CAR,
): (car: CarState) => CarInput {
  return keyboardOnly((car) => driverInput(car, track, setup, params));
}

/**
 * S7 lines: Dustvale's turns need a lift or the brakes (T1); the other ovals are flat out. A
 * road course (prompt 14) is driven on its racing line, braking at 60% of the car's brakes.
 */
function s7Setup(track: Track, params: CarParams = STOCK_CAR): DriverSetup {
  if (track.def.road) {
    return racingLineSetup({ kind: "grip", use: 0.9, decel: params.braking * 0.6 });
  }
  return track.def.id === "dustvale-bowl"
    ? laneSetup("centre", { kind: "grip", use: 0.95, decel: 8 }, track)
    : laneSetup("centre", { kind: "flat" }, track);
}

/** Two laps on the keys; returns what happened. */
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
    "%s: two clean flat-out laps on the keys, no spin, no wall",
    (_name, def) => {
      const track = buildTrack(def);
      // O3: the open car holds every lane flat out on its ovals.
      const setup = def.road
        ? s7Setup(track, OPEN_CAR)
        : laneSetup("centre", { kind: "flat" }, track);
      const run = keyboardLaps(track, setup, OPEN_CAR);
      expect(run.travelled).toBeGreaterThanOrEqual(2 * track.length);
      expect(run.spun).toBe(false);
      expect(run.wall).toBe(false);
      // The 3° bound is the ovals'; a road course's hairpins on the keys reach 6–16° without
      // a spin (prompt 14): how that feels is left to a playtest.
      if (!def.road) expect(run.maxSlip).toBeLessThan(3 * DEG);
    },
    60_000,
  );
});

describe("S7: keyboard alone can drive cleanly", () => {
  const stockTracks = TRACK_LIST.filter((t) => hostsCarClass(t.def.id, STOCK_CAR.id));
  it.each(stockTracks.map((t) => [t.def.name, t.def] as const))(
    "%s: two clean laps on the keys, no spin, no wall",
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
      if (!def.road) expect(maxSlip).toBeLessThan(3 * DEG);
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

/** The tracks SRL GT races on (prompt 17). */
const GT_TRACKS = [
  "proving-oval",
  "brinecliff-speedway",
  "fernhallow-park",
  "port-vellamy",
  "copperbeck-ridge",
];

describe("S7 and K4 (SRL GT, prompt 17, G5): keyboard alone drives every make cleanly", () => {
  const gtTracks = TRACK_LIST.filter((t) => GT_TRACKS.includes(t.def.id));
  for (const make of GT_MAKE_IDS) {
    const params = GT_MAKE_PARAMS[make];
    it.each(gtTracks.map((t) => [t.def.name, t.def] as const))(
      `%s, ${make}: two clean laps on the keys, no spin, no wall`,
      (_name, def) => {
        const track = buildTrack(def);
        // The GT cars hold every lane of their ovals flat out (S1).
        const setup = def.road
          ? s7Setup(track, params)
          : laneSetup("centre", { kind: "flat" }, track);
        const run = keyboardLaps(track, setup, params);
        expect(run.travelled).toBeGreaterThanOrEqual(2 * track.length);
        expect(run.spun).toBe(false);
        expect(run.wall).toBe(false);
        if (!def.road) expect(run.maxSlip).toBeLessThan(3 * DEG);
      },
      60_000,
    );
    it(`${make}: catches the S2 lift-off slide on Dustvale Bowl with the keys`, () => {
      const { car, input } = driveToMidTurn(
        dustvale,
        laneSetup("inside", { kind: "grip", use: 0.98, decel: 8 }, dustvale),
        params,
      );
      const keys = keyboardCatcher();
      const lift: CarInput = { steer: input.steer, throttle: 0, brake: 0 };
      const caught = runScenario(dustvale, car, (c, t) => (t < 0.25 ? lift : keys(c)), 5, params);
      expect(caught.spun).toBe(false);
      expect(caught.endSlip).toBeLessThan(2 * DEG);
    });
  }
});
