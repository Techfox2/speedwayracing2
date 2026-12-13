// CH2 (prompt 16 part C): a whole stock championship season with the bench driver in the
// player's car: every round finishes with valid results, about 6–10 minutes long, and the
// standings add up. One file per series so they run in parallel.
import { describe, expect, it } from "vitest";
import { POINTS_BY_POSITION, roundPoints } from "../championship/points.js";
import { createSeason, seasonStandings } from "../championship/season.js";
import { raceSeason } from "./championship-bench.js";

describe("CH2: a whole stock season", () => {
  it("races every round to the flag with valid results, and the standings add up", () => {
    const start = createSeason("stock", "medium", 2026);
    const runs = raceSeason(start);
    expect(runs).toHaveLength(5);
    const season = runs.at(-1)?.season ?? start;
    for (const run of runs) {
      const label = `round ${run.setup.round + 1} (${run.setup.config.trackId})`;
      expect(run.complete, label).toBe(true);
      expect(run.results, label).toHaveLength(12);
      expect(
        run.results.map((r) => r.position).sort((a, b) => a - b),
        label,
      ).toEqual(Array.from({ length: 12 }, (_, i) => i + 1));
      // The player (the bench driver) finishes every round.
      const player = run.results.find((r) => r.carId === run.setup.config.playerGridSlot);
      expect(player?.finished, label).toBe(true);
      expect(run.results.filter((r) => r.finished).length, label).toBeGreaterThanOrEqual(11);
      // About 6–10 minutes of racing (the winner's time).
      const minutes = (run.results[0]?.totalSeconds ?? 0) / 60;
      expect(minutes, label).toBeGreaterThan(6);
      expect(minutes, label).toBeLessThan(10);
    }
    // The standings add up: every entrant's total is the sum of its round points, and the
    // whole table is the sum of all points given out.
    const rows = seasonStandings(season);
    expect(rows).toHaveLength(12);
    const totals = new Map<string, number>();
    for (const round of season.results) {
      for (const [id, p] of roundPoints(round, season.fastestLapRule)) {
        totals.set(id, (totals.get(id) ?? 0) + p);
      }
    }
    for (const r of rows) expect(r.points, r.entrant).toBe(totals.get(r.entrant) ?? 0);
    const given = rows.reduce((t, r) => t + r.points, 0);
    const max = 5 * (POINTS_BY_POSITION.reduce((a, b) => a + b, 0) + 2);
    expect(given).toBeGreaterThan(0);
    expect(given).toBeLessThanOrEqual(max);
    for (let i = 1; i < rows.length; i++) {
      expect(rows[i - 1]?.points ?? 0).toBeGreaterThanOrEqual(rows[i]?.points ?? 0);
    }
  }, 1_800_000);
});
