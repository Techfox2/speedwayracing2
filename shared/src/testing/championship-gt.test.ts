// CH2 for SRL GT (prompt 17): a whole GT championship season with the bench driver in the
// player's car (its own make): every round finishes with valid results, about 6–10 minutes
// long, the standings add up, every rival keeps one make all season and the makes' table
// adds up. One file per series so they run in parallel.
import { describe, expect, it } from "vitest";
import { GT_MAKE_IDS } from "../car/gt.js";
import { roundPoints } from "../championship/points.js";
import {
  CALENDARS,
  createSeason,
  makeStandings,
  seasonEntrants,
  seasonStandings,
} from "../championship/season.js";
import { raceSeason } from "./championship-bench.js";

describe("CH2: a whole SRL GT season", () => {
  it("races every round with mixed makes, and the drivers' and makes' standings add up", () => {
    const start = createSeason("gt", "medium", 2026, true, "ostvald");
    const runs = raceSeason(start);
    expect(runs).toHaveLength(CALENDARS.gt.rounds.length);
    const season = runs.at(-1)?.season ?? start;
    const entrants = seasonEntrants(season);
    const makeOf = new Map(entrants.map((e) => [e.id, e.make]));
    expect(makeOf.get("player")).toBe("ostvald");
    // Every make is on the grid, and each has exactly one works car.
    for (const make of GT_MAKE_IDS) {
      expect(entrants.filter((e) => e.make === make).length).toBeGreaterThanOrEqual(2);
      expect(entrants.filter((e) => e.make === make && e.works)).toHaveLength(1);
    }
    for (const run of runs) {
      const label = `round ${run.setup.round + 1} (${run.setup.config.trackId})`;
      expect(run.complete, label).toBe(true);
      expect(run.results, label).toHaveLength(12);
      // Each slot races its driver's make, the same every round.
      run.setup.grid.forEach((e, slot) => {
        expect(run.setup.config.makes?.[slot], label).toBe(makeOf.get(e.id));
      });
      const player = run.results.find((r) => r.carId === run.setup.config.playerGridSlot);
      expect(player?.finished, label).toBe(true);
      expect(run.results.filter((r) => r.finished).length, label).toBeGreaterThanOrEqual(11);
      // About 6–10 minutes on the road courses; the ovals are shorter, as the tyres last
      // (see `CALENDARS.gt`): at least 5.
      const minutes = (run.results[0]?.totalSeconds ?? 0) / 60;
      const road =
        run.setup.config.trackId === "fernhallow-park" ||
        run.setup.config.trackId === "port-vellamy";
      expect(minutes, label).toBeGreaterThan(road ? 6 : 5);
      expect(minutes, label).toBeLessThan(10);
    }
    const rows = seasonStandings(season);
    const totals = new Map<string, number>();
    for (const round of season.results) {
      for (const [id, p] of roundPoints(round, season.fastestLapRule)) {
        totals.set(id, (totals.get(id) ?? 0) + p);
      }
    }
    for (const r of rows) expect(r.points, r.entrant).toBe(totals.get(r.entrant) ?? 0);
    // The makes' table: each make's points are its drivers' points.
    const makes = makeStandings(season);
    expect(makes.map((m) => m.make).sort()).toEqual([...GT_MAKE_IDS].sort());
    for (const m of makes) {
      const sum = rows
        .filter((r) => makeOf.get(r.entrant) === m.make)
        .reduce((t, r) => t + r.points, 0);
      expect(m.points, m.make).toBe(sum);
    }
    expect(makes.reduce((t, m) => t + m.points, 0)).toBe(rows.reduce((t, r) => t + r.points, 0));
  }, 1_800_000);
});
