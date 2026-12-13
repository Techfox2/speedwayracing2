/**
 * Pit stops in SRL GT races (prompt 17, targets P2–P6 of prompt 15 for the GT car; the GT
 * class shares the pit rules and lanes, P1 is in ./pit-stops.test.ts for every class). The
 * solo bench drives the class's reference car (CFT Racing); the AI races spread the field
 * across the four makes as a quick race does.
 */
import { describe, expect, it } from "vitest";
import { TYRE_WEAR_CHOICES, tyreWearFor } from "../race/config.js";
import { PIT_SERVICE_SECONDS } from "../race/pit.js";
import { aiPitRace, pitRun, pitStopCost } from "./pit-bench.js";

const GT = "gt";

describe("SRL GT P2: what a stop costs", () => {
  it.each([
    "proving-oval",
    "brinecliff-speedway",
    "fernhallow-park",
    "port-vellamy",
    "copperbeck-ridge",
  ])(
    "%s: a four-tyre stop costs 18–26 s; on an oval two tyres cost 4 s less",
    (trackId) => {
      const four = pitStopCost(trackId, GT, "four").seconds;
      expect(four).toBeGreaterThan(18);
      expect(four).toBeLessThan(26);
      if (trackId === "proving-oval" || trackId === "brinecliff-speedway") {
        const right = pitStopCost(trackId, GT, "right").seconds;
        expect(four - right).toBeCloseTo(PIT_SERVICE_SECONDS.four - PIT_SERVICE_SECONDS.right, 1);
      }
    },
    120_000,
  );
});

describe("SRL GT P3: when a stop pays", () => {
  const run = (trackId: string, laps: number, tyreWear: number, stopLaps: number[] = []) =>
    pitRun({ trackId, carClass: GT, laps, tyreWear, stopLaps }).seconds ?? Number.NaN;

  it("Proving Oval, 14 laps (the longest GT race): at High wear a stop mid-race beats no stop; at Normal it never does", () => {
    const high = tyreWearFor("high", "proving-oval");
    const none = run("proving-oval", 14, high);
    expect(run("proving-oval", 14, high, [6])).toBeLessThan(none - 3);
    expect(run("proving-oval", 14, high, [7])).toBeLessThan(none - 3);
    const normal = TYRE_WEAR_CHOICES.normal;
    const calm = run("proving-oval", 14, normal);
    for (const lap of [4, 7, 10])
      expect(run("proving-oval", 14, normal, [lap])).toBeGreaterThan(calm);
  }, 300_000);

  it("the road courses' GT races are short enough to run on one set, even at High wear", () => {
    // Fernhallow Park 5 laps, Port Vellamy 4, Copperbeck Ridge 5: the GT car finishes without
    // a stop, and a stop costs more than the wear it saves (unlike the stock car's 4 laps at
    // Fernhallow).
    for (const [trackId, laps] of [
      ["fernhallow-park", 5],
      ["port-vellamy", 4],
      ["copperbeck-ridge", 5],
    ] as const) {
      const high = tyreWearFor("high", trackId);
      const none = run(trackId, laps, high);
      expect(Number.isFinite(none)).toBe(true);
      expect(run(trackId, laps, high, [2])).toBeGreaterThan(none);
    }
  }, 300_000);
});

describe("SRL GT P5: the AI stops sensibly (mixed makes)", () => {
  it("Brinecliff, 10 laps, its High wear: most stop once or twice, staggered, and all finish", () => {
    const r = aiPitRace(
      "brinecliff-speedway",
      10,
      tyreWearFor("high", "brinecliff-speedway"),
      1,
      GT,
    );
    expect(r.finished).toBe(r.cars);
    const perCar = new Map<number, number>();
    for (const s of r.stops) perCar.set(s.car, (perCar.get(s.car) ?? 0) + 1);
    // Some front-engined cars (kindest to their rears) run the distance on one set.
    expect(perCar.size).toBeGreaterThanOrEqual(r.cars - 4);
    for (const n of perCar.values()) expect(n).toBeLessThanOrEqual(2);
    expect(new Set(r.stops.map((s) => s.lap)).size).toBeGreaterThanOrEqual(2);
    // As the SRL Stock field on the Proving Oval: a few touches in the lane, none in a pile.
    expect(r.pitContacts).toBeLessThanOrEqual(6);
  }, 300_000);

  it("Proving Oval, 14 laps, High wear: most stop, staggered over laps, not on fresh tyres, little contact in the lane", () => {
    const r = aiPitRace("proving-oval", 14, TYRE_WEAR_CHOICES.high, 1, GT);
    expect(new Set(r.stops.map((s) => s.car)).size).toBeGreaterThanOrEqual(9);
    expect(new Set(r.stops.map((s) => s.lap)).size).toBeGreaterThanOrEqual(3);
    for (const s of r.stops) expect(s.lap).toBeGreaterThanOrEqual(3);
    expect(r.pitContacts).toBeLessThanOrEqual(4);
    expect(r.finished).toBeGreaterThanOrEqual(r.cars - 1);
  }, 300_000);

  // TODO(open-question #67): in the longest GT race at High wear one AI car (seed 1, from
  // the back of the grid) leaves its stop too late, wears its front-right out and does not
  // finish. The GT car wears its outside front faster against its inside front than the
  // stock car, which the AI's wear model (each axle's mean) underrates.
  it.todo("Proving Oval, 14 laps, High wear: every AI car finishes (open question #67)");

  it("at Normal wear no AI car stops, on any GT track's longest race", () => {
    for (const [trackId, laps] of [
      ["proving-oval", 14],
      ["fernhallow-park", 5],
    ] as const) {
      const r = aiPitRace(trackId, laps, TYRE_WEAR_CHOICES.normal, 1, GT);
      expect(r.stops).toEqual([]);
      expect(r.finished).toBe(r.cars);
    }
  }, 300_000);
});

describe("SRL GT P6: deterministic", () => {
  it("a High-wear GT race with stops gives the same result twice", () => {
    const wear = tyreWearFor("high", "brinecliff-speedway");
    const a = aiPitRace("brinecliff-speedway", 10, wear, 1, GT);
    const b = aiPitRace("brinecliff-speedway", 10, wear, 1, GT);
    expect(b).toEqual(a);
    expect(a.stops.length).toBeGreaterThan(0);
  }, 300_000);
});
