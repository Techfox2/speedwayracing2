/**
 * The two road courses' own targets R1–R4 and R6 (prompt 14 part 4, docs/game-design/
 * tracks.md "Road courses"). R5 (the AI targets on both courses for each allowed class) is
 * in ../testing/tracks-ai-*fernhallow*.test.ts and ../testing/tracks-ai-open-port-vellamy.test.ts.
 */
import { describe, expect, it } from "vitest";
import { OPEN_CAR } from "../car/open.js";
import { stepCar } from "../car/physics.js";
import { createCarState } from "../car/state.js";
import { STOCK_CAR } from "../car/stock.js";
import type { CarParams, CarState } from "../car/types.js";
import { cos, sin } from "../math/index.js";
import { NO_TRACK_LIMITS, updateTrackLimits } from "../race/track-limits.js";
import { driveLaps, racingLineSetup } from "../testing/driver.js";
import { isSpinning, SPIN_ANGLE, slipAngle } from "../testing/spin-bench.js";
import { cornerList, predictLap } from "../testing/track-check.js";
import { buildTrackSpec } from "./builder.js";
import { halfWidthAt, kerbAt, roadSurfaceAt } from "./road.js";
import { FERNHALLOW_PARK_SPEC } from "./specs/fernhallow-park.js";
import { PORT_VELLAMY_SPEC } from "./specs/port-vellamy.js";
import { poseAt, projectToTrack } from "./track.js";
import type { Track } from "./types.js";

const TIMEOUT_MS = 300_000;
const KMH = 1 / 3.6;
const fernhallow = buildTrackSpec(FERNHALLOW_PARK_SPEC);
const portVellamy = buildTrackSpec(PORT_VELLAMY_SPEC);

/** Steps a car with fixed pedals and no steering; returns every state. */
function roll(
  track: Track,
  start: CarState,
  params: CarParams,
  steps: number,
  pedals = { throttle: 0, brake: 0 },
  steerAfterWall = 0,
): CarState[] {
  const states = [start];
  let car = start;
  let hit = false;
  for (let i = 0; i < steps; i++) {
    hit ||= car.wallContact;
    car = stepCar(car, { steer: hit ? steerAfterWall : 0, ...pedals }, params, track);
    states.push(car);
  }
  return states;
}

/** A car at distance s, `lateral` m right of the centre, at `kmh`, its nose `deg` to the right. */
function carAt(track: Track, s: number, lateral: number, kmh: number, deg = 0): CarState {
  const car = createCarState(track, s, lateral);
  return { ...car, speed: kmh * KMH, heading: car.heading - (deg * Math.PI) / 180 };
}

/** R1: how late the "late" driver brakes for every corner, m. */
const LATE_BRAKING_M = 10;

describe("R1: braking matters on the road course", () => {
  const { track } = fernhallow;

  it(
    "braking late runs off the track; braking early costs seconds a lap",
    () => {
      const lap = (share: number, lateBy = 0) =>
        driveLaps(
          track,
          STOCK_CAR,
          racingLineSetup({ kind: "grip", use: 0.94, decel: STOCK_CAR.braking * share, lateBy }),
          1,
        );
      const good = lap(0.9);
      const timid = lap(0.3);
      // Prompt 16: the plan's braking is capped by what the tyres take (`maxTurnDecel`, the
      // brakes now share the rear grip), so asking for 30% more than the brakes have no
      // longer brakes later. Braking 10 m late for every corner does.
      const late = lap(0.9, LATE_BRAKING_M);
      expect(good.lapTime).toBeDefined();
      expect(good.limitStepsPerLap).toBe(0);
      // Braking at 30% of what the car can: over 3 s slower.
      expect((timid.lapTime ?? 0) - (good.lapTime ?? 0)).toBeGreaterThan(3);
      // Braking 10 m late: off the track at the hairpin (beached in the gravel, or wide).
      const off = late.lapTime === undefined || late.limitStepsPerLap + late.wallStepsPerLap > 0;
      expect(off).toBe(true);
    },
    TIMEOUT_MS,
  );

  it("the open car's harder braking (O4) shows: it stops from 250 to 70 km/h in under 60% of the stock car's distance", () => {
    const distance = (params: CarParams) => {
      const states = roll(track, carAt(track, 50, 0, 250), params, 600, { throttle: 0, brake: 1 });
      const stop = states.find((c) => c.speed <= 70 * KMH) ?? states[states.length - 1];
      const start = states[0];
      if (!stop || !start) return Number.POSITIVE_INFINITY;
      return Math.hypot(stop.x - start.x, stop.y - start.y);
    };
    const stock = distance(STOCK_CAR);
    const open = distance(OPEN_CAR);
    expect(stock).toBeGreaterThan(50);
    expect(open / stock).toBeLessThan(0.6);
  });
});

describe("R2: slow, medium and fast corners", () => {
  const corners = cornerList(fernhallow, [STOCK_CAR, OPEN_CAR]);
  const kmh = (c: (typeof corners)[number], id: string) => (c.speeds[id] ?? 0) / KMH;
  const band = (c: (typeof corners)[number]) => {
    const v = kmh(c, "stock");
    return v < 120 ? "slow" : v < 200 ? "medium" : "fast";
  };

  it("has at least two of each, by the stock car's predicted speed", () => {
    for (const b of ["slow", "medium", "fast"]) {
      expect(corners.filter((c) => band(c) === b).length, b).toBeGreaterThanOrEqual(2);
    }
  });

  it("the open car's advantage is largest in the fast corners", () => {
    const gain = (b: string) => {
      const list = corners.filter((c) => band(c) === b);
      return list.reduce((sum, c) => sum + kmh(c, "open") / kmh(c, "stock"), 0) / list.length;
    };
    expect(gain("fast")).toBeGreaterThan(gain("medium"));
    expect(gain("medium")).toBeGreaterThan(gain("slow"));
    expect(gain("fast")).toBeGreaterThan(1.12);
  });
});

describe("R3: kerbs, track limits and run-off", () => {
  const { track } = fernhallow;

  it(
    "kerbs are slightly faster than no kerbs (both classes)",
    () => {
      const noKerbs = buildTrackSpec({
        ...FERNHALLOW_PARK_SPEC,
        id: "fernhallow-park-no-kerbs",
        pieces: (FERNHALLOW_PARK_SPEC.pieces ?? []).map((p) => ({ ...p, kerbs: "none" as const })),
      }).track;
      for (const params of [STOCK_CAR, OPEN_CAR]) {
        const withKerbs = predictLap(track, params).lapTime ?? Number.POSITIVE_INFINITY;
        const without = predictLap(noKerbs, params).lapTime ?? 0;
        const gain = (without - withKerbs) / without;
        expect(gain, params.id).toBeGreaterThan(0.002);
        expect(gain, params.id).toBeLessThan(0.03);
      }
    },
    TIMEOUT_MS,
  );

  it("cutting a corner beyond the kerbs gives a warning", () => {
    // A straight line across the inside of Turn 9 (a 90° right-hander, 2614–2725 m).
    const a = poseAt(track, 2620);
    const b = poseAt(track, 2720);
    let state = NO_TRACK_LIMITS;
    let prev = projectToTrack(track, a.x, a.y);
    const steps = 120;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const next = projectToTrack(track, a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
      state = updateTrackLimits(state, track, prev, next, STOCK_CAR.halfWidth, i);
      prev = next;
    }
    expect(state.warnings).toBe(1);
  });

  it("gravel slows a car clearly more than grass", () => {
    // The hairpin's gravel trap (outside, left; the hairpin is 705–776 m) and the grass
    // beside the pit straight.
    const gravelAt = {
      s: 740,
      lateral: -(halfWidthAt(track, 740) + kerbAt(track, 740, "left") + 8),
    };
    const grassAt = { s: 300, lateral: halfWidthAt(track, 300) + kerbAt(track, 300, "right") + 4 };
    expect(roadSurfaceAt(track, gravelAt.s, gravelAt.lateral)).toBe("gravel");
    expect(roadSurfaceAt(track, grassAt.s, grassAt.lateral)).toBe("grass");
    const loss = (p: { s: number; lateral: number }) => {
      const states = roll(track, carAt(track, p.s, p.lateral, 100), STOCK_CAR, 30);
      return 100 - (states[states.length - 1]?.speed ?? 0) / KMH;
    };
    expect(loss(gravelAt)).toBeGreaterThan(1.5 * loss(grassAt));
  });
});

describe("R4: street-circuit walls", () => {
  const { track } = portVellamy;

  it("a wall hit costs far more than running over a kerb", () => {
    // Over the same second: along the outside kerb of Turn 3 (a right-hander, kerbs 906–954 m)
    // against a 10° hit on the boulevard's wall, both at 100 km/h, coasting.
    const kerbRun = driveOn(
      track,
      900,
      -(halfWidthAt(track, 930) + 0.5 * kerbAt(track, 930, "left")),
    );
    const lineRun = driveOn(track, 900, 0);
    const kerbLoss = lineRun - kerbRun;
    const wall = roll(track, carAt(track, 1500, 0, 100, 10), STOCK_CAR, 150);
    const hit = wall.findIndex((c) => c.wallContact);
    expect(hit).toBeGreaterThan(0);
    const after = wall[hit + 60];
    const before = wall[hit];
    const wallLoss = ((before?.speed ?? 0) - (after?.speed ?? 0)) / KMH;
    expect(kerbLoss).toBeLessThan(5);
    expect(wallLoss).toBeGreaterThan(30);
    expect(wallLoss).toBeGreaterThan(5 * Math.max(kerbLoss, 1));
  });

  it("a hard hit can spin the car: a glancing hit at 250 km/h with opposite lock", () => {
    // Port Vellamy is an open-wheel course (series "open"), so only the open car is tested.
    // Nose 10° into the right-hand wall, then full left lock (steer −1) after the hit.
    const states = roll(track, carAt(track, 1300, 0, 250, 10), OPEN_CAR, 300, undefined, -1);
    const maxSlip = Math.max(...states.map((c) => Math.abs(slipAngle(c))));
    expect(maxSlip).toBeGreaterThan(SPIN_ANGLE);
    expect(states.some(isSpinning)).toBe(true);
  });
});

/**
 * Speed (km/h) after a stock car coasts one second from `s` at 100 km/h, holding `lateral`
 * (the test driver's steering, no pedals).
 */
function driveOn(track: Track, s: number, lateral: number): number {
  let car = carAt(track, s, lateral, 100);
  for (let i = 0; i < 60; i++) {
    const p = projectToTrack(track, car.x, car.y);
    const ahead = poseAt(track, p.s + 12);
    const tx = ahead.x + sin(ahead.heading) * lateral;
    const ty = ahead.y - cos(ahead.heading) * lateral;
    let error = Math.atan2(ty - car.y, tx - car.x) - car.heading;
    error = Math.atan2(Math.sin(error), Math.cos(error));
    car = stepCar(
      car,
      { steer: Math.max(-1, Math.min(1, -5 * error)), throttle: 0, brake: 0 },
      STOCK_CAR,
      track,
    );
  }
  return car.speed / KMH;
}

describe("R6: the open car is clearly faster on the road course", () => {
  it(
    "by at least 6% a lap (bench laps: about 10%)",
    () => {
      const stock = predictLap(fernhallow.track, STOCK_CAR).lapTime ?? 0;
      const open = predictLap(fernhallow.track, OPEN_CAR).lapTime ?? Number.POSITIVE_INFINITY;
      expect((stock - open) / stock).toBeGreaterThan(0.06);
    },
    TIMEOUT_MS,
  );
});
