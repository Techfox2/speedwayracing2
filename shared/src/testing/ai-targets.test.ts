/**
 * AI targets A2–A6 (docs/game-design/ai-opponents.md), each over a handful of seeds.
 * Numbers for more seeds: `pnpm bench:ai`.
 */
import { describe, expect, it } from "vitest";
import {
  field,
  mixedField,
  positionOf,
  type RaceStats,
  runRace,
  seeds,
  spinsPerCar,
  summarise,
} from "./ai-bench.js";

const SEEDS = seeds(6);
const LAPS = 10;
const TIMEOUT_MS = 300_000;
/**
 * A6 (prompt 09): spins per AI car per race, own or contact-caused. Medium should almost
 * never spin; Easy may now and then, mostly when a mistake leaves it in someone's way.
 */
const A6_MAX_SPINS = { medium: 0.05, easy: 0.25 } as const;

/** AI-only races, 12 cars. */
const aiOnly = (difficulty: "easy" | "medium"): RaceStats[] =>
  SEEDS.map((seed) => runRace({ seed, laps: LAPS, drivers: field(difficulty, 12) }));

describe("AI races", () => {
  const races: Record<string, RaceStats[]> = {};
  const get = (difficulty: "easy" | "medium") => {
    races[difficulty] ??= aiOnly(difficulty);
    return races[difficulty];
  };

  it(
    "A2: overtakes happen in every race",
    () => {
      for (const difficulty of ["easy", "medium"] as const) {
        const stats = get(difficulty);
        for (const s of stats) expect(s.overtakes).toBeGreaterThanOrEqual(10);
        expect(summarise(difficulty, stats).overtakesPerRace).toBeGreaterThanOrEqual(20);
      }
    },
    TIMEOUT_MS,
  );

  it(
    "A3: contact is rare (under 0.1 contacts per car per lap)",
    () => {
      for (const difficulty of ["easy", "medium"] as const) {
        expect(summarise(difficulty, get(difficulty)).contactsPerCarLap).toBeLessThan(0.1);
      }
    },
    TIMEOUT_MS,
  );

  it(
    "A6: spins are rare (Medium at most 0.05 per car per race, Easy at most 0.25)",
    () => {
      expect(spinsPerCar(get("medium"), "medium")).toBeLessThanOrEqual(A6_MAX_SPINS.medium);
      expect(spinsPerCar(get("easy"), "easy")).toBeLessThanOrEqual(A6_MAX_SPINS.easy);
    },
    TIMEOUT_MS,
  );

  it(
    "A4: Medium beats Easy in mixed races",
    () => {
      for (const seed of SEEDS) {
        const stats = runRace({ seed, laps: LAPS, drivers: mixedField(12, seed) });
        const mean = (d: string) => {
          const rows = stats.results.filter((r) => stats.drivers[r.carId] === d);
          return rows.reduce((sum, r) => sum + r.position, 0) / rows.length;
        };
        expect(mean("medium")).toBeLessThan(mean("easy"));
        // The winner is a Medium car.
        expect(stats.drivers[stats.results[0]?.carId ?? -1]).toBe("medium");
      }
    },
    TIMEOUT_MS,
  );

  it(
    "A5: the prompt-02 bench driver from the back wins most races against Easy",
    () => {
      const positions = SEEDS.map((seed) =>
        positionOf(runRace({ seed, laps: LAPS, drivers: field("easy", 11, true) }), "human"),
      );
      expect(positions.filter((p) => p === 1).length).toBeGreaterThan(SEEDS.length / 2);
    },
    TIMEOUT_MS,
  );

  it(
    "A5: ... and finishes mid-pack against Medium",
    () => {
      const positions = SEEDS.map((seed) =>
        positionOf(runRace({ seed, laps: LAPS, drivers: field("medium", 11, true) }), "human"),
      ).sort((a, b) => a - b);
      const median = ((positions[2] ?? 0) + (positions[3] ?? 0)) / 2;
      expect(median).toBeGreaterThanOrEqual(4);
      expect(median).toBeLessThanOrEqual(9);
      // Not a walkover: it does not win most of them.
      expect(positions.filter((p) => p === 1).length).toBeLessThanOrEqual(1);
    },
    TIMEOUT_MS,
  );
});
