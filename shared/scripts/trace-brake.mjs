// Braking and low/mid-speed handling traces (prompt 16, part A). Prints, every 0.1 s:
// speed, deceleration, the front axle's share of the weight, front and rear slip, steering,
// yaw rate and the body slip, for each scenario below and both classes.
// Run from the repo root with `pnpm trace:brake` (builds @game/shared first). Optional
// argument: a scenario name to print only that one (straight, trail, midturn, slide, taps,
// throttle).
import {
  axleSlipAngles,
  buildTrack,
  createCarState,
  DUSTVALE_BOWL,
  FERNHALLOW_PARK,
  fullLockYawRate,
  OPEN_CAR,
  PROVING_OVAL,
  PROVING_OVAL_LAYOUT,
  projectToTrack,
  STOCK_CAR,
  stepCar,
} from "../dist/index.js";
import {
  driveToMidTurn,
  laneSetup,
  racingLineSetup,
  slidingCar,
  slipAngle,
} from "../dist/testing/index.js";

const DEG = 180 / Math.PI;
const only = process.argv[2];
const proving = buildTrack(PROVING_OVAL);
const dustvale = buildTrack(DUSTVALE_BOWL);
const fernhallow = buildTrack(FERNHALLOW_PARK);
const CARS = [STOCK_CAR, OPEN_CAR];

/** Front axle's share of the weight, as the physics works it out (if it reports one). */
function frontShare(params, prev, car) {
  if (car.frontLoad !== undefined) return car.frontLoad;
  const accel = (car.speed - prev.speed) * 60;
  return Math.min(0.8, Math.max(0.2, 1 - params.cgToFront - params.loadTransfer * accel));
}

function trace(title, params, track, start, control, seconds, every = 6) {
  let car = start;
  const rows = [];
  const heading0 = car.heading;
  let dist = 0;
  for (let i = 0; i < seconds * 60; i++) {
    const t = i / 60;
    const input = control(car, t);
    const prev = car;
    car = stepCar(car, input, params, track);
    dist += Math.hypot(car.vx, car.vy) / 60;
    if (i % every !== every - 1) continue;
    const slip = axleSlipAngles(car, params, input.steer);
    rows.push({
      t: ((i + 1) / 60).toFixed(2),
      "km/h": (Math.hypot(car.vx, car.vy) * 3.6).toFixed(1),
      "fwd m/s": car.speed.toFixed(2),
      "decel m/s²": ((Math.hypot(prev.vx, prev.vy) - Math.hypot(car.vx, car.vy)) * 60).toFixed(1),
      front: frontShare(params, prev, car).toFixed(2),
      "slipF°": (slip.front * DEG).toFixed(2),
      "slipR°": (slip.rear * DEG).toFixed(2),
      steer: input.steer.toFixed(2),
      brake: input.brake.toFixed(2),
      "yaw°/s": (car.yawRate * DEG).toFixed(1),
      "body°": (slipAngle(car) * DEG).toFixed(1),
      "turned°": (((car.heading - heading0 + 3 * Math.PI) % (2 * Math.PI)) - Math.PI) * DEG,
      m: dist.toFixed(1),
    });
    if (Math.hypot(car.vx, car.vy) < 0.05 && input.brake > 0 && t > 0.5) break;
  }
  for (const r of rows) r["turned°"] = r["turned°"].toFixed(1);
  console.log(`\n${title} (${params.id})`);
  console.table(rows);
  return car;
}

const want = (name) => only === undefined || only === name;

for (const params of CARS) {
  const straightStart = proving.length - PROVING_OVAL_LAYOUT.turn1Start;
  if (want("straight")) {
    // Full brake on the front straight from top speed, no steering, until stopped.
    const start = { ...createCarState(proving, straightStart, 0), speed: params.topSpeed };
    const atSpeed = stepCar(start, { steer: 0, throttle: 1, brake: 0 }, params, proving);
    trace(
      "Straight-line full brake from top speed",
      params,
      proving,
      atSpeed,
      () => ({ steer: 0, throttle: 0, brake: 1 }),
      8,
    );
    const half = { ...createCarState(proving, straightStart, 0), speed: params.topSpeed * 0.5 };
    trace(
      "Straight-line full brake from half speed",
      params,
      proving,
      half,
      () => ({ steer: 0, throttle: 0, brake: 1 }),
      5,
    );
  }
  if (want("trail") && params.id === "stock") {
    // Dustvale turn 1 at the limit (S2/S3's start), then braking with the line's steering.
    const setup = laneSetup("inside", { kind: "grip", use: 0.98, decel: 8 }, dustvale);
    const { car, input } = driveToMidTurn(dustvale, setup, params);
    for (const [label, brake, steer] of [
      ["light trail brake 0.25, steering held", 0.25, input.steer],
      ["hard brake 1.0, steering held", 1, input.steer],
      ["hard brake 1.0, full lock", 1, 1 * Math.sign(input.steer || -1)],
    ]) {
      trace(
        `Dustvale mid turn 1, ${label}`,
        params,
        dustvale,
        car,
        () => ({ steer, throttle: 0, brake }),
        1.5,
        3,
      );
    }
  }
  if (want("midturn")) {
    // Fernhallow Park: the racing-line driver at 60% of its brakes to the first hairpin.
    const setup = racingLineSetup({ kind: "grip", use: 0.9, decel: params.braking * 0.6 });
    const { car, input } = driveToMidTurn(fernhallow, setup, params, 0.05);
    console.log(`\nFernhallow first turn at ${(car.speed * 3.6).toFixed(0)} km/h`);
    for (const brake of [0.3, 0.7]) {
      trace(
        `Fernhallow mid-turn, brake ${brake}`,
        params,
        fernhallow,
        car,
        () => ({ steer: input.steer, throttle: 0, brake }),
        1.2,
        3,
      );
    }
  }
  if (want("slide")) {
    // A 40° slide on Dustvale turn 1, then full brake with the steering straight (A1).
    const s = dustvale.length * 0.3;
    const sliding = slidingCar(dustvale, s, 0, 30, 40 / DEG);
    trace(
      "40° slide at 30 m/s, full brake",
      params,
      dustvale,
      sliding,
      () => ({ steer: 0, throttle: 0, brake: 1 }),
      4,
      6,
    );
    const spin = slidingCar(dustvale, s, 0, 25, 120 / DEG);
    trace(
      "120° spin at 25 m/s, full brake",
      params,
      dustvale,
      spin,
      () => ({ steer: 0, throttle: 0, brake: 1 }),
      4,
      6,
    );
  }
  if (want("taps")) {
    // A 0.1 s full-lock tap (keyboard snap) and a 0.3 stick input held 0.5 s, on a straight.
    for (const v of [10, 20, 30, 45, 60, 75]) {
      for (const [label, steer, hold] of [
        ["tap 0.1 s", 1, 0.1],
        ["stick 0.3 for 0.5 s", 0.3, 0.5],
      ]) {
        let car = { ...createCarState(proving, straightStart + 20, 0), speed: v };
        let peak = 0;
        let settle;
        const throttleFor = (c) => (c.speed < v ? 0.6 : 0.3);
        for (let i = 0; i < 180; i++) {
          const t = i / 60;
          const input = { steer: t < hold ? -steer : 0, throttle: throttleFor(car), brake: 0 };
          car = stepCar(car, input, params, proving);
          peak = Math.max(peak, Math.abs(car.yawRate));
          if (t >= hold && settle === undefined && Math.abs(car.yawRate) < 0.01) settle = t - hold;
        }
        const p = projectToTrack(proving, car.x, car.y);
        console.log(
          `${params.id} ${String(v).padStart(2)} m/s ${label.padEnd(20)} peak yaw ${(peak * DEG).toFixed(1).padStart(5)}°/s  full lock ${(fullLockYawRate(params, v) * DEG).toFixed(1).padStart(5)}°/s  settles ${settle === undefined ? "never" : `${settle.toFixed(2)} s`}  heading ${((car.heading - p.heading) * DEG).toFixed(1)}°  moved ${p.lateral.toFixed(2)} m after 3 s`,
        );
      }
    }
  }
  if (want("throttle") && params.id === "stock") {
    // Pulling away in a turn: 10 m/s on Dustvale turn 1 with half lock, throttle 0.3 and 1.
    for (const throttle of [0.3, 1]) {
      const s = dustvale.length * 0.3;
      const start = slidingCar(dustvale, s, 0, 10, 0);
      trace(
        `Dustvale turn 1 at 10 m/s, steer 0.6, throttle ${throttle}`,
        params,
        dustvale,
        start,
        () => ({ steer: -0.6, throttle, brake: 0 }),
        2,
        6,
      );
    }
  }
}
