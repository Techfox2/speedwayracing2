/**
 * AI target A1 (docs/game-design/ai-opponents.md): in a 10-lap race with 11 AI cars and the
 * player (the prompt-02 bench driver at the back), every car finishes with only valid laps.
 * 20 seeds, alternating Easy and Medium. Numbers: `pnpm bench:ai`.
 */
import { describe, expect, it } from "vitest";
import { field, runRace, seeds } from "./ai-bench.js";

const SEEDS = seeds(20);
const RACE_TIMEOUT_MS = 120_000;

describe("A1: every car finishes a 10-lap, 12-car race with only valid laps", () => {
  for (const seed of SEEDS) {
    const difficulty = seed % 2 === 0 ? "medium" : "easy";
    it(
      `seed ${seed} (${difficulty})`,
      () => {
        const stats = runRace({ seed, laps: 10, drivers: field(difficulty, 11, true) });
        expect(stats.results).toHaveLength(12);
        expect(stats.dnfs).toBe(0);
        expect(stats.invalidLaps).toBe(0);
        for (const r of stats.results) {
          expect(r.finished).toBe(true);
          expect(r.laps.every((lap) => lap.valid)).toBe(true);
        }
      },
      RACE_TIMEOUT_MS,
    );
  }
});
