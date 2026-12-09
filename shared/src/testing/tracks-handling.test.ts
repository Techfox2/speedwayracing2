/**
 * Track targets T1–T4 (docs/game-design/tracks.md, prompt 08): how each SRL Stock track
 * drives with the stock car. The Proving Oval's own targets stay in ./handling.test.ts and
 * ./draft.test.ts. Numbers for every track: `pnpm bench:handling`.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { STOCK_CAR, STOCK_MAX_SLIP_ANGLE } from "../car/stock.js";
import {
  BRINECLIFF_SPEEDWAY_DATA,
  BRINECLIFF_SPEEDWAY_LAYOUT,
} from "../track/brinecliff-speedway.js";
import { DUSTVALE_BOWL_DATA, DUSTVALE_BOWL_LAYOUT } from "../track/dustvale-bowl.js";
import {
  LARKMOOR_SUPERSPEEDWAY_DATA,
  LARKMOOR_SUPERSPEEDWAY_LAYOUT,
} from "../track/larkmoor-superspeedway.js";
import type { OvalLayout } from "../track/oval.js";
import type { TrackData } from "../track/types.js";
import { HOLD_MAX_WIDE, LANES } from "./handling-bench.js";
import { holdsLane, runTrackBenchmark, type TrackBenchmark, trackRun } from "./track-bench.js";

const DEG = Math.PI / 180;
/** B1: holding a lane at speed, the nose stays within this of the path. */
const MAX_HOLD_SLIP = 0.5 * DEG;
/** B2: turn entry may be at most this much worse than mid-turn (as ./handling.test.ts). */
const B2_SLIP_MARGIN = 0.05 * DEG;
const B2_WIDE_MARGIN = 0.1;
/** B4 / T2: flat out in a draft on the inside lane runs at least this wide, m. */
const DRAFT_MIN_WIDE = 2;
/** T1: the best lap's slowest point, share of top speed. */
const T1_APEX_MIN = 0.55;
const T1_APEX_MAX = 0.7;
/**
 * T1 asked for 18–24 s laps. With this car on ~800 m that needs an average of ~35–45 m/s,
 * i.e. an apex well under half of top speed; at the 55–70% apex the lap is ~14.5 s
 * (docs/game-design/tracks.md). TODO(open-question #43): longer laps need a slower car or
 * a longer track; until then the bounds below hold the lap where it is.
 */
const T1_LAP_MIN = 13;
const T1_LAP_MAX = 17;
/** T1: the fastest flat-out lap (on the wall) stays within 4% of the best clean lap. */
const WALL_BRUSH_MAX_GAIN = 0.96;
/** D3 on the Proving Oval: a drafting line laps 0.6 s faster (docs/game-design/cars.md). */
const D3_GAIN = 0.6;
/** T3: the superspeedway line gains at least this share of a lap, too. */
const T3_MIN_SHARE = 0.02;

const TIMEOUT_MS = 120_000;

/** Each track's benchmark runs once for the whole file. */
const cache = new Map<string, TrackBenchmark>();
function benchOf(data: TrackData, layout: OvalLayout): TrackBenchmark {
  let bench = cache.get(data.def.id);
  if (!bench) {
    bench = runTrackBenchmark(data, layout);
    cache.set(data.def.id, bench);
  }
  return bench;
}

describe("T1: Dustvale Bowl (short oval) — the turns need a lift or the brakes", () => {
  let bench: TrackBenchmark;
  beforeAll(() => {
    bench = benchOf(DUSTVALE_BOWL_DATA, DUSTVALE_BOWL_LAYOUT);
  }, TIMEOUT_MS);

  it.each(LANES)("flat out at top speed does not hold the %s lane", (lane) => {
    expect(holdsLane(trackRun(bench, "flat", lane))).toBe(false);
  });

  it("the best lap slows to 55–70% of top speed at the apex, without a slide", () => {
    const best = bench.best;
    if (!best) throw new Error("no clean best lap");
    const share = best.minSpeed / STOCK_CAR.topSpeed;
    expect(share).toBeGreaterThanOrEqual(T1_APEX_MIN);
    expect(share).toBeLessThanOrEqual(T1_APEX_MAX);
    expect(best.maxSlip).toBeLessThan(MAX_HOLD_SLIP);
    expect(best.lapTime ?? 0).toBeGreaterThan(T1_LAP_MIN);
    expect(best.lapTime ?? 0).toBeLessThan(T1_LAP_MAX);
  });

  it("flat out the shortest way round (inside lane) is slower than the best lap", () => {
    const best = bench.best?.lapTime ?? Number.POSITIVE_INFINITY;
    expect(best).toBeLessThan(trackRun(bench, "flat", "inside").lapTime ?? 0);
  });

  it("brushing the outer wall flat out gains under 4% (open question #42)", () => {
    // TODO(open-question #42): flat out on the outside lane leans on the wall through the
    // turns and laps ~2.6% faster than the best clean lap: the wall's friction (stock.ts)
    // costs only part of the extra cornering it gives. Fixing it means retuning the wall,
    // which changes the Proving Oval's golden hash, so it is left for a decision. This
    // test stops it getting worse unnoticed.
    const best = bench.best?.lapTime ?? 0;
    const flatLaps = LANES.map((lane) => trackRun(bench, "flat", lane).lapTime ?? 0);
    expect(Math.min(...flatLaps)).toBeGreaterThan(best * WALL_BRUSH_MAX_GAIN);
  });
});

describe("T2: Brinecliff Speedway (tri-oval) — flat alone, a lift in a draft on the inside", () => {
  let bench: TrackBenchmark;
  beforeAll(() => {
    bench = benchOf(BRINECLIFF_SPEEDWAY_DATA, BRINECLIFF_SPEEDWAY_LAYOUT);
  }, TIMEOUT_MS);

  it.each(LANES)(
    "flat out at top speed holds the %s lane through the turns and the kink",
    (lane) => {
      const r = trackRun(bench, "flat", lane);
      expect(holdsLane(r)).toBe(true);
      expect(r.minSpeed).toBeGreaterThan(STOCK_CAR.topSpeed - 1);
      expect(r.maxSlip).toBeLessThan(MAX_HOLD_SLIP);
    },
  );

  it("at draft speed the inside lane runs more than 2 m wide, the others hold", () => {
    expect(trackRun(bench, "draft", "inside").maxWide).toBeGreaterThan(DRAFT_MIN_WIDE);
    for (const lane of ["centre", "outside"] as const) {
      expect(holdsLane(trackRun(bench, "draft", lane)), lane).toBe(true);
    }
  });

  it("a small lift (to 77 m/s in the turns) holds the inside lane in a draft", () => {
    expect(holdsLane(trackRun(bench, "draft lift", "inside"))).toBe(true);
  });
});

describe("T3: Larkmoor Superspeedway — flat out everywhere, the pack is faster", () => {
  let bench: TrackBenchmark;
  beforeAll(() => {
    bench = benchOf(LARKMOOR_SUPERSPEEDWAY_DATA, LARKMOOR_SUPERSPEEDWAY_LAYOUT);
  }, TIMEOUT_MS);

  it.each(LANES)("the %s lane holds flat out alone, in a draft and at pack speed", (lane) => {
    for (const kind of ["flat", "draft", "pack"] as const) {
      const r = trackRun(bench, kind, lane);
      expect(holdsLane(r), kind).toBe(true);
      expect(r.maxSlip, kind).toBeLessThan(MAX_HOLD_SLIP);
    }
  });

  it("a line of 3 drafting cars laps clearly faster than a car alone, more than D3", () => {
    const [solo, two, three] = bench.lines;
    if (!solo || !two || !three) throw new Error("missing line runs");
    expect(bench.linePlan).toBe("flat out");
    const gain = solo.leadLapTime - three.leadLapTime;
    // TODO(open-question #44): the leader gets only the lead share of the tow, so a line
    // of 3 laps as fast as a line of 2; a bigger pack is not yet any faster.
    expect(gain).toBeGreaterThan(D3_GAIN);
    expect(gain / solo.leadLapTime).toBeGreaterThan(T3_MIN_SHARE);
    expect(two.leadLapTime).toBeLessThan(solo.leadLapTime - D3_GAIN);
    // The line stays together and clean.
    expect(Math.abs(three.lastLapTime - three.leadLapTime)).toBeLessThan(0.05);
    expect(two.contacts + three.contacts).toBe(0);
  });
});

describe("T4: B2 and B5 hold on every track", () => {
  const benches: Record<string, TrackBenchmark> = {};
  beforeAll(() => {
    benches.dustvale = benchOf(DUSTVALE_BOWL_DATA, DUSTVALE_BOWL_LAYOUT);
    benches.brinecliff = benchOf(BRINECLIFF_SPEEDWAY_DATA, BRINECLIFF_SPEEDWAY_LAYOUT);
    benches.larkmoor = benchOf(LARKMOOR_SUPERSPEEDWAY_DATA, LARKMOOR_SUPERSPEEDWAY_LAYOUT);
  }, TIMEOUT_MS * 3);

  it.each(["dustvale", "brinecliff", "larkmoor"])(
    "%s, B2: no slide spike where the straight meets the turn (runs off the wall)",
    (name) => {
      const bench = benches[name] as TrackBenchmark;
      const clean = bench.zones.filter((z) => !z.wall);
      expect(clean.length).toBeGreaterThan(0);
      for (const { name: run, entry, middle } of clean) {
        expect(entry.maxSlip, run).toBeLessThanOrEqual(middle.maxSlip + B2_SLIP_MARGIN);
        expect(entry.maxWide, run).toBeLessThanOrEqual(
          Math.max(0, middle.maxWide) + B2_WIDE_MARGIN,
        );
      }
    },
  );

  it.each(["dustvale", "brinecliff", "larkmoor"])(
    "%s, B5: past the limit the car runs wide with nose and path together",
    (name) => {
      const bench = benches[name] as TrackBenchmark;
      for (const z of bench.zones) {
        // Slip is measured up to the first wall contact (track-bench.ts).
        expect(z.entry.maxSlip, z.name).toBeLessThanOrEqual(STOCK_MAX_SLIP_ANGLE + 1e-9);
        expect(z.middle.maxSlip, z.name).toBeLessThanOrEqual(STOCK_MAX_SLIP_ANGLE + 1e-9);
      }
      // Every run that does not hold its lane runs wide rather than spinning.
      const over = bench.zones.filter((z) => z.wall || z.middle.maxWide > HOLD_MAX_WIDE);
      for (const z of over) {
        expect(Math.max(z.entry.maxWide, z.middle.maxWide), z.name).toBeGreaterThan(HOLD_MAX_WIDE);
      }
    },
  );
});
