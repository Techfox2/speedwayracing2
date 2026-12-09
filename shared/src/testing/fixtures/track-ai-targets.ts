/**
 * Track target T5 (docs/game-design/tracks.md, prompt 08): AI targets A1–A4 and A6
 * (docs/game-design/ai-opponents.md) on one SRL Stock track, at the track's middle lap
 * choice (about 3 minutes). Fewer seeds than the Proving Oval's own tests
 * (../ai-finish.test.ts, ../ai-targets.test.ts) to keep the suite quick; `pnpm bench:ai`
 * prints more seeds per track. Each track has its own test file (../tracks-ai-*.test.ts) so
 * they run in parallel.
 */
import { describe, expect, it } from "vitest";
import type { TrackData } from "../../track/types.js";
import {
  field,
  mixedField,
  type RaceStats,
  runRace,
  seeds,
  spinsPerCar,
  summarise,
} from "../ai-bench.js";

const SEEDS = seeds(4);
const TIMEOUT_MS = 300_000;
/**
 * A6 (prompt 09): spins per AI car per race, own or contact-caused. Medium should almost
 * never spin; Easy may now and then, mostly when a mistake leaves it in someone's way.
 */
const A6_MAX_SPINS = { medium: 0.05, easy: 0.25 } as const;

/** The middle of a track's three lap choices. */
const middleLaps = (data: TrackData): number => data.laps.choices[1] ?? data.laps.default;

export function describeTrackAiTargets(data: TrackData): void {
  describe(`T5 on ${data.def.name}`, () => {
    const trackId = data.def.id;
    const laps = middleLaps(data);
    const races: Record<string, RaceStats[]> = {};
    const aiOnly = (difficulty: "easy" | "medium") => {
      races[difficulty] ??= SEEDS.map((seed) =>
        runRace({ seed, laps, trackId, drivers: field(difficulty, 12) }),
      );
      return races[difficulty];
    };

    it(
      "A1: every car finishes with only valid laps (11 AI and the bench driver)",
      () => {
        for (const seed of SEEDS) {
          const difficulty = seed % 2 === 0 ? "medium" : "easy";
          const stats = runRace({ seed, laps, trackId, drivers: field(difficulty, 11, true) });
          expect(stats.results).toHaveLength(12);
          expect(stats.dnfs, `seed ${seed}`).toBe(0);
          expect(stats.invalidLaps, `seed ${seed}`).toBe(0);
          for (const r of stats.results) expect(r.finished).toBe(true);
        }
      },
      TIMEOUT_MS,
    );

    it(
      "A2: overtakes happen in every race",
      () => {
        for (const difficulty of ["easy", "medium"] as const) {
          const stats = aiOnly(difficulty);
          for (const s of stats) expect(s.overtakes, difficulty).toBeGreaterThanOrEqual(10);
          expect(summarise(difficulty, stats).overtakesPerRace).toBeGreaterThanOrEqual(20);
        }
      },
      TIMEOUT_MS,
    );

    it(
      "A3: contact is rare (under 0.1 contacts per car per lap)",
      () => {
        for (const difficulty of ["easy", "medium"] as const) {
          expect(summarise(difficulty, aiOnly(difficulty)).contactsPerCarLap).toBeLessThan(0.1);
        }
      },
      TIMEOUT_MS,
    );

    it(
      "A6: spins are rare (Medium at most 0.05 per car per race, Easy at most 0.25)",
      () => {
        expect(spinsPerCar(aiOnly("medium"), "medium")).toBeLessThanOrEqual(A6_MAX_SPINS.medium);
        expect(spinsPerCar(aiOnly("easy"), "easy")).toBeLessThanOrEqual(A6_MAX_SPINS.easy);
      },
      TIMEOUT_MS,
    );

    it(
      "A4: Medium beats Easy in mixed races, and a Medium car wins",
      () => {
        for (const seed of SEEDS) {
          const stats = runRace({ seed, laps, trackId, drivers: mixedField(12, seed) });
          const mean = (d: string) => {
            const rows = stats.results.filter((r) => stats.drivers[r.carId] === d);
            return rows.reduce((sum, r) => sum + r.position, 0) / rows.length;
          };
          expect(mean("medium"), `seed ${seed}`).toBeLessThan(mean("easy"));
          expect(stats.drivers[stats.results[0]?.carId ?? -1], `seed ${seed}`).toBe("medium");
        }
      },
      TIMEOUT_MS,
    );
  });
}
