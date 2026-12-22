import { describe, expect, it } from "vitest";
import type { StandingRow } from "../game/standings.js";
import { MOMENT_SECONDS, type MomentFrame, PLACE_HOLD_SECONDS, RaceMoments } from "./moments.js";
import { GAP_REFRESH_SECONDS, SteadyGaps } from "./steady-gaps.js";

const FRAME: MomentFrame = {
  raceSeconds: 30,
  position: 8,
  cars: 12,
  lap: 1,
  laps: 5,
  lastLap: undefined,
  lastLapValid: true,
  holdsFastestLap: false,
  finished: false,
  behind: "Kettleby",
};
const DT = 0.1;

/** Runs `seconds` with this frame; returns the callout at the end. */
function run(m: RaceMoments, seconds: number, change: Partial<MomentFrame> = {}) {
  for (let t = 0; t < seconds; t += DT) m.update({ ...FRAME, ...change }, DT);
  return m.current;
}

function settled(): RaceMoments {
  const m = new RaceMoments();
  run(m, PLACE_HOLD_SECONDS + 1);
  return m;
}

describe("race moments (prompt 22)", () => {
  it("calls out a gained place once it is held, with the driver just passed", () => {
    const m = settled();
    expect(m.current).toBeUndefined();
    expect(run(m, PLACE_HOLD_SECONDS / 2, { position: 7 })).toBeUndefined();
    expect(run(m, PLACE_HOLD_SECONDS, { position: 7 })).toEqual({
      kind: "place",
      title: "Up to 7th",
      text: "Past Kettleby",
    });
    expect(run(m, MOMENT_SECONDS + 0.2, { position: 7 })).toBeUndefined();
  });

  it("stays quiet while two cars swap places side by side, and when a place is lost", () => {
    const m = settled();
    for (let i = 0; i < 40; i++) m.update({ ...FRAME, position: i % 2 ? 7 : 8 }, DT);
    expect(m.current).toBeUndefined();
    expect(run(m, PLACE_HOLD_SECONDS + 1, { position: 9 })).toBeUndefined();
  });

  it("counts several places at once, and none off the grid", () => {
    const m = settled();
    expect(run(m, PLACE_HOLD_SECONDS + 0.5, { position: 5 })?.text).toBe("3 places gained");
    const start = new RaceMoments();
    run(start, 1.5, { raceSeconds: 1 });
    expect(run(start, 1.5, { raceSeconds: 2, position: 5 })).toBeUndefined();
  });

  it("announces the last lap, then the fastest lap; the player can skip each", () => {
    const m = settled();
    const last = { lap: 5, lastLap: 23.717, holdsFastestLap: true };
    expect(run(m, DT, last)?.kind).toBe("last-lap");
    m.skip();
    expect(m.current).toEqual({ kind: "fastest", title: "Fastest lap", text: "0:23.717" });
    m.skip();
    expect(m.current).toBeUndefined();
  });

  it("does not celebrate lap 1 or a lap that didn't count as the fastest", () => {
    const m = settled();
    expect(run(m, DT, { lap: 2, lastLap: 28, holdsFastestLap: true })).toBeUndefined();
    const invalid = { lap: 3, lastLap: 23, holdsFastestLap: true, lastLapValid: false };
    expect(run(m, DT, invalid)).toBeUndefined();
  });

  it("the finish pushes everything aside and stays until the results", () => {
    const m = settled();
    run(m, DT, { lap: 5 });
    expect(run(m, 10, { lap: 5, finished: true, position: 3 })).toEqual({
      kind: "finish",
      title: "Finish",
      text: "3rd of 12",
    });
    m.skip();
    expect(m.current?.kind).toBe("finish");
    m.reset();
    expect(m.current).toBeUndefined();
  });
});

describe("gaps that hold still (prompt 22)", () => {
  const rows = (gap: string, ids = [1, 2]): StandingRow[] =>
    ids.map((carId, i) => ({
      position: i + 1,
      carId,
      label: `#${carId}`,
      isPlayer: false,
      gap: i === 0 ? "" : gap,
    }));

  it("change once a second, and at once with a new order or a new race", () => {
    const steady = new SteadyGaps();
    const gap = (live: StandingRow[], now: number) => steady.rows(live, now)[1]?.gap;
    expect(gap(rows("+0.4"), 10)).toBe("+0.4");
    expect(gap(rows("+0.5"), 10.1)).toBe("+0.4");
    expect(gap(rows("+0.3"), 10 + GAP_REFRESH_SECONDS)).toBe("+0.3");
    expect(gap(rows("+0.1", [2, 1]), 11.05)).toBe("+0.1");
    expect(gap(rows("+0.2", [2, 1]), 0)).toBe("+0.2");
  });
});
