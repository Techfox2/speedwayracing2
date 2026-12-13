/**
 * Copperbeck Ridge's own road-course targets (prompt 17 part D: R1–R3 and R6 of prompt 14,
 * docs/game-design/tracks.md "Copperbeck Ridge") for the classes that race there, SRL GT
 * and SRL Open. R4 is for street circuits (walls), so it does not apply. R5 (the AI targets)
 * is in ../testing/tracks-ai-gt-copperbeck.test.ts and tracks-ai-open-copperbeck.test.ts;
 * G1 and G2 in ../testing/gt-balance-copperbeck.test.ts.
 */
import { describe, expect, it } from "vitest";
import { GT_CAR, GT_MAKE_IDS, GT_MAKE_PARAMS } from "../car/gt.js";
import { OPEN_CAR } from "../car/open.js";
import { stepCar } from "../car/physics.js";
import { createCarState } from "../car/state.js";
import { STOCK_CAR } from "../car/stock.js";
import type { CarParams, CarState } from "../car/types.js";
import { hostsCarClass } from "../race/config.js";
import { NO_TRACK_LIMITS, updateTrackLimits } from "../race/track-limits.js";
import { driveLaps, racingLineSetup } from "../testing/driver.js";
import { cornerList, predictLap } from "../testing/track-check.js";
import { buildTrackSpec } from "./builder.js";
import { elevationAt, halfWidthAt, kerbAt, roadSurfaceAt } from "./road.js";
import { COPPERBECK_RIDGE_SPEC } from "./specs/copperbeck-ridge.js";
import { poseAt, projectToTrack } from "./track.js";

const TIMEOUT_MS = 300_000;
const KMH = 1 / 3.6;
const built = buildTrackSpec(COPPERBECK_RIDGE_SPEC);
const { track, layout } = built;
/** The two classes that race here. */
const CLASSES: readonly CarParams[] = [GT_CAR, OPEN_CAR];
const piece = (label: string) => {
  const p = layout.find((l) => l.piece.label === label);
  if (!p) throw new Error(label);
  return p;
};

describe("Copperbeck Ridge: the course", () => {
  it("is 3.5–5 km, closes, climbs 30 m and hosts SRL GT and SRL Open, not SRL Stock", () => {
    expect(track.length).toBeGreaterThan(3500);
    expect(track.length).toBeLessThan(5000);
    let lo = Number.POSITIVE_INFINITY;
    let hi = Number.NEGATIVE_INFINITY;
    for (let s = 0; s < track.length; s += 10) {
      const h = elevationAt(track, s);
      lo = Math.min(lo, h);
      hi = Math.max(hi, h);
    }
    expect(hi - lo).toBeCloseTo(30, 0);
    expect(hostsCarClass("copperbeck-ridge", "gt")).toBe(true);
    expect(hostsCarClass("copperbeck-ridge", "open")).toBe(true);
    expect(hostsCarClass("copperbeck-ridge", "stock")).toBe(false);
  });

  it("has its long straight first, with the pit lane beside it", () => {
    const straight = layout[0];
    expect(straight?.piece.kind).toBe("straight");
    expect((straight?.s1 ?? 0) - (straight?.s0 ?? 0)).toBeGreaterThan(600);
    for (const l of layout.slice(1)) {
      if (l.piece.kind === "straight") expect(l.s1 - l.s0).toBeLessThan(straight?.s1 ?? 0);
    }
    expect(track.def.pit).toBeDefined();
  });
});

describe("R1: braking matters on Copperbeck Ridge", () => {
  // The test driver's reference plan: the GT car at 94% of its grip braking at 90% (as the
  // stock car at Fernhallow Park); the open car at 85% and 70%, because its brakes outgrip
  // the plan's corner speeds (it spins at 90% on Fernhallow Park too; open question #68).
  // "Timid" is braking at a share that stops the car about as hard as the stock car's 30%
  // (the open car's brakes are much stronger).
  const plans = {
    gt: { use: 0.94, share: 0.9, timid: 0.3 },
    open: { use: 0.85, share: 0.7, timid: 0.2 },
  } as const;
  it.each(CLASSES.map((p) => [p.make ?? p.id, p] as const))(
    "%s: braking late runs off the track; braking early costs seconds a lap",
    (_, params) => {
      const plan = params.id === "open" ? plans.open : plans.gt;
      const lap = (share: number, lateBy = 0) =>
        driveLaps(
          track,
          params,
          racingLineSetup({ kind: "grip", use: plan.use, decel: params.braking * share, lateBy }),
          1,
        );
      const good = lap(plan.share);
      expect(good.lapTime).toBeDefined();
      expect(good.limitStepsPerLap).toBe(0);
      expect((lap(plan.timid).lapTime ?? 0) - (good.lapTime ?? 0)).toBeGreaterThan(3);
      const late = lap(plan.share, 10);
      const off = late.lapTime === undefined || late.limitStepsPerLap + late.wallStepsPerLap > 0;
      expect(off).toBe(true);
    },
    TIMEOUT_MS,
  );
});

describe("R2: slow, medium and fast corners", () => {
  // Bands by the stock car's predicted speed, the yardstick of every road course (prompt
  // 14), though SRL Stock does not race here.
  const corners = cornerList(built, [STOCK_CAR, GT_CAR, OPEN_CAR]);
  const kmh = (c: (typeof corners)[number], id: string) => (c.speeds[id] ?? 0) / KMH;
  const band = (c: (typeof corners)[number]) => {
    const v = kmh(c, STOCK_CAR.id);
    return v < 120 ? "slow" : v < 200 ? "medium" : "fast";
  };

  it("has at least two of each", () => {
    for (const b of ["slow", "medium", "fast"]) {
      expect(corners.filter((c) => band(c) === b).length, b).toBeGreaterThanOrEqual(2);
    }
  });

  it("the slow technical section is the quarry: the hairpin is the slowest corner", () => {
    const slowest = corners.reduce((a, c) => (kmh(c, "gt") < kmh(a, "gt") ? c : a));
    expect(slowest.label).toBe("Quarry Hairpin");
    expect(kmh(slowest, "gt")).toBeLessThan(100);
  });

  it("the downforce cars' advantage is largest in the fast corners", () => {
    for (const id of ["gt", "open"]) {
      const gain = (b: string) => {
        const list = corners.filter((c) => band(c) === b && Number.isFinite(kmh(c, id)));
        return list.reduce((sum, c) => sum + kmh(c, id) / kmh(c, "stock"), 0) / list.length;
      };
      expect(gain("fast"), id).toBeGreaterThan(gain("medium"));
      expect(gain("medium"), id).toBeGreaterThan(gain("slow"));
    }
  });
});

describe("R3: kerbs, track limits and run-off", () => {
  it(
    "kerbs are slightly faster than no kerbs (both classes)",
    () => {
      const noKerbs = buildTrackSpec({
        ...COPPERBECK_RIDGE_SPEC,
        id: "copperbeck-ridge-no-kerbs",
        pieces: (COPPERBECK_RIDGE_SPEC.pieces ?? []).map((p) => ({
          ...p,
          kerbs: "none" as const,
        })),
      }).track;
      for (const params of CLASSES) {
        const withKerbs = predictLap(track, params).lapTime ?? Number.POSITIVE_INFINITY;
        const without = predictLap(noKerbs, params).lapTime ?? 0;
        const gain = (without - withKerbs) / without;
        expect(gain, params.id).toBeGreaterThan(0.002);
        // Restated for this course: under 3.5% (Fernhallow Park: 3%). The road is 13 m wide
        // with 15 kerbed turns, so the kerbs widen it a good deal: the GT car gains 3.0%, the
        // open car 2.2%; the kerb width makes no difference to it.
        expect(gain, params.id).toBeLessThan(0.035);
      }
    },
    TIMEOUT_MS,
  );

  it("cutting the inside of Millrace gives a warning", () => {
    const turn = piece("Millrace");
    const a = poseAt(track, turn.s0 + 5);
    const b = poseAt(track, turn.s1 - 5);
    let state = NO_TRACK_LIMITS;
    let prev = projectToTrack(track, a.x, a.y);
    const steps = 120;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const next = projectToTrack(track, a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
      state = updateTrackLimits(state, track, prev, next, GT_CAR.halfWidth, i);
      prev = next;
    }
    expect(state.warnings).toBe(1);
  });

  it("gravel at the hairpin slows a car clearly more than the grass beside the straight", () => {
    // Quarry Hairpin turns left: its gravel trap is on the right (outside).
    const hairpin = piece("Quarry Hairpin");
    const s = (hairpin.s0 + hairpin.s1) / 2;
    const gravelAt = { s, lateral: halfWidthAt(track, s) + kerbAt(track, s, "right") + 8 };
    const grassAt = {
      s: 300,
      lateral: -(halfWidthAt(track, 300) + kerbAt(track, 300, "left") + 4),
    };
    expect(roadSurfaceAt(track, gravelAt.s, gravelAt.lateral)).toBe("gravel");
    expect(roadSurfaceAt(track, grassAt.s, grassAt.lateral)).toBe("grass");
    const loss = (p: { s: number; lateral: number }) => {
      let car: CarState = { ...createCarState(track, p.s, p.lateral), speed: 100 * KMH };
      for (let i = 0; i < 30; i++) {
        car = stepCar(car, { steer: 0, throttle: 0, brake: 0 }, GT_CAR, track);
      }
      return 100 - car.speed / KMH;
    };
    expect(loss(gravelAt)).toBeGreaterThan(1.5 * loss(grassAt));
  });
});

describe("R6: the classes in order on Copperbeck Ridge", () => {
  it(
    "the open car is fastest, every GT make next, the stock car far behind",
    () => {
      const open = predictLap(track, OPEN_CAR).lapTime ?? Number.POSITIVE_INFINITY;
      const stock = predictLap(track, STOCK_CAR).lapTime ?? 0;
      for (const m of GT_MAKE_IDS) {
        const gt = predictLap(track, GT_MAKE_PARAMS[m]).lapTime ?? 0;
        expect(gt, m).toBeGreaterThan(open);
        expect(gt, m).toBeLessThan(stock);
      }
      expect((stock - open) / stock).toBeGreaterThan(0.06);
    },
    TIMEOUT_MS,
  );
});
