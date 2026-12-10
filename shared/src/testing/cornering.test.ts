// Cornering speed loss, targets C1–C5 (prompt 12, docs/game-design/cars.md): a tyre working
// sideways drags, so turning costs speed, more the harder the car turns. C1's keyboard tap
// through the real key ramp is also a client test (client/src/input/handling-tap.test.ts).
import { describe, expect, it } from "vitest";
import { OPEN_CAR } from "../car/open.js";
import { STOCK_CAR } from "../car/stock.js";
import { BRINECLIFF_SPEEDWAY } from "../track/brinecliff-speedway.js";
import { PROVING_OVAL, PROVING_OVAL_LAYOUT } from "../track/proving-oval.js";
import { buildTrack } from "../track/track.js";
import {
  C2_MAX_LOSS,
  C2_MIN_LOSS,
  type CornerLoss,
  cornerLoss,
  sawing,
  straightInputCost,
} from "./corner-bench.js";
import type { Lane } from "./driver.js";
import { LANES } from "./handling-bench.js";

const KMH = 3.6;
/** C1: a 0.15 s keyboard tap at top speed costs less than this, m/s (0.5 km/h). */
const C1_MAX_COST = 0.5 / KMH;
/** C2: the straight gives the speed back: the lap's highest speed is within 2% of top speed. */
const C2_RECOVERED = 0.98;
/** C3: sawing costs at least this much more than steering smoothly, share of top speed. */
const C3_MIN_EXTRA = 0.005;
/** C4: the inside lane loses at least this much more than the outside, share of top speed. */
const C4_MIN_EXTRA = 0.003;
/** C5: the open car loses at most this share of what the stock car loses. */
const C5_MAX_RATIO = 0.85;
/** H8 and T2's lap-time windows (s): a clean lap of the Proving Oval and of Brinecliff. */
const LAP_WINDOW = { "proving-oval": [22, 30], "brinecliff-speedway": [30, 36] } as const;

const TRACKS = [buildTrack(PROVING_OVAL), buildTrack(BRINECLIFF_SPEEDWAY)];
const loss = new Map<string, CornerLoss>();
function lossOf(trackIndex: number, lane: Lane, car = STOCK_CAR): CornerLoss {
  const key = `${trackIndex} ${lane} ${car.id}`;
  let r = loss.get(key);
  if (r === undefined) {
    r = cornerLoss(TRACKS[trackIndex] as (typeof TRACKS)[number], car, lane);
    loss.set(key, r);
  }
  return r;
}

describe("C1: straight-line corrections are cheap", () => {
  it("a 0.15 s tap (key ramp 4/s up, 7/s back) at top speed costs under 0.5 km/h", () => {
    const track = TRACKS[0] as (typeof TRACKS)[number];
    const tap = (t: number) => (t < 0.15 ? Math.min(1, 4 * t) : Math.max(0, 0.6 - 7 * (t - 0.15)));
    const cost = straightInputCost(track, STOCK_CAR, PROVING_OVAL_LAYOUT.backStraightStart, tap);
    expect(cost).toBeGreaterThanOrEqual(0);
    expect(cost).toBeLessThan(C1_MAX_COST);
  });
});

describe("C2: a turn costs speed, and the straight gives it back", () => {
  TRACKS.forEach((track, i) => {
    it.each(LANES)(`${track.def.name}, %s lane: 3–8% at the apex, lap time in range`, (lane) => {
      const r = lossOf(i, lane);
      expect(r.lossShare).toBeGreaterThanOrEqual(C2_MIN_LOSS);
      expect(r.lossShare).toBeLessThanOrEqual(C2_MAX_LOSS);
      expect(r.entrySpeed).toBeGreaterThan(STOCK_CAR.topSpeed * C2_RECOVERED);
      expect(r.wallSteps).toBe(0);
      const [lo, hi] = LAP_WINDOW[track.def.id as keyof typeof LAP_WINDOW];
      expect(r.lapTime).toBeGreaterThan(lo);
      expect(r.lapTime).toBeLessThan(hi);
    });
  });
});

describe("C3: smooth beats sawing", () => {
  TRACKS.forEach((track, i) => {
    it(`${track.def.name}, centre lane: sawing at the wheel loses clearly more`, () => {
      const saw = cornerLoss(track, STOCK_CAR, "centre", sawing(track));
      expect(saw.lossShare).toBeGreaterThan(lossOf(i, "centre").lossShare + C3_MIN_EXTRA);
    });
  });
});

describe("C4: tighter costs more", () => {
  TRACKS.forEach((track, i) => {
    it(`${track.def.name}: the inside lane loses more speed per turn than the outside`, () => {
      expect(lossOf(i, "inside").lossShare).toBeGreaterThan(
        lossOf(i, "outside").lossShare + C4_MIN_EXTRA,
      );
      expect(lossOf(i, "centre").lossShare).toBeGreaterThan(lossOf(i, "outside").lossShare);
    });
  });
});

describe("C5: the open-wheel car loses a smaller share", () => {
  TRACKS.forEach((track, i) => {
    it.each(LANES)(`${track.def.name}, %s lane`, (lane) => {
      const open = lossOf(i, lane, OPEN_CAR);
      expect(open.lossShare).toBeGreaterThan(0);
      expect(open.lossShare).toBeLessThan(lossOf(i, lane).lossShare * C5_MAX_RATIO);
      // Still faster in the turns (O1, O3).
      expect(open.apexSpeed).toBeGreaterThan(lossOf(i, lane).apexSpeed);
      expect(open.wallSteps).toBe(0);
    });
  });
});
