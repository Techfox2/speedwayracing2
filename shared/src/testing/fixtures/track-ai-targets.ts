/**
 * Track target T5 (docs/game-design/tracks.md, prompt 08): AI targets A1–A4 and A6
 * (docs/game-design/ai-opponents.md) on one SRL Stock track, at the track's middle lap
 * choice (about 3 minutes). Fewer seeds than the Proving Oval's own tests
 * (../ai-finish.test.ts, ../ai-targets.test.ts) to keep the suite quick; `pnpm bench:ai`
 * prints more seeds per track. Each track has its own test file (../tracks-ai-*.test.ts) so
 * they run in parallel.
 */
import { describe, expect, it } from "vitest";
import { lapsFor } from "../../race/config.js";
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
/**
 * A2's fewest overtakes in any one race. SRL Open asked for 5 in prompt 10 (its weaker draft
 * made short races processional); since prompt 12's bolder passing it has at least 15 in
 * every bench race (18 on Brinecliff and Larkmoor), so both series ask for 10 again (open
 * question #48 answered). The average stays at 20.
 */
const A2_MIN_PER_RACE: Readonly<Record<string, number>> = { stock: 10, open: 10, gt: 10 };
/**
 * A2 on road courses (prompt 16, open question #55): road racing has fewer passes than an
 * oval, and lap 1's shuffle says little about racing, so a road course asks for passes after
 * lap 1 (between two cars that have both completed a lap), on average per 3-lap race: 4 for
 * SRL Stock, 3 for SRL Open (its cars brake later, leaving less to gain in a braking zone).
 * About one pass a lap for a 12-car field: a faster car stuck behind a slower one gets by
 * within a lap or two.
 */
export const A2_ROAD_LATE_PER_RACE: Readonly<Record<string, number>> = {
  stock: 4,
  open: 3,
  // SRL GT (prompt 17): as SRL Open (strong brakes, short braking zones).
  gt: 3,
};

/** The middle of a track's three lap choices for a car class. */
const middleLaps = (data: TrackData, carClass: string): number => {
  const laps = lapsFor(data, carClass);
  if (laps === undefined) throw new Error(`no ${carClass} races on ${data.def.id}`);
  return laps.choices[1] ?? laps.default;
};

/** A target that does not hold yet on a track, with the open question that tracks it. */
export type PendingTargets = Partial<Record<"A1" | "A2" | "A3" | "A4" | "A6", string>>;

/**
 * `carClass` "open" runs the same targets for SRL Open races (prompt 10, target O8).
 * `pending` lists targets that do not hold yet on this track (prompt 14's road courses, R5):
 * each is reported as a to-do naming its open question instead of being run.
 */
export function describeTrackAiTargets(
  data: TrackData,
  carClass = "stock",
  pending: PendingTargets = {},
): void {
  // SRL GT (prompt 17): the same targets with a field spread across the four makes.
  const label =
    carClass === "stock" ? "T5" : carClass === "gt" ? "GT AI (mixed makes)" : `O8 (${carClass})`;
  describe(`${label} on ${data.def.name}`, () => {
    const trackId = data.def.id;
    const laps = middleLaps(data, carClass);
    const races: Record<string, RaceStats[]> = {};
    // A target's test, or for a pending one a to-do naming its reason (not run).
    const target =
      (id: keyof PendingTargets) => (name: string, fn: () => void, timeout: number) => {
        const reason = pending[id];
        if (reason === undefined) it(name, fn, timeout);
        else it.todo(`${name} (${reason})`);
      };
    const aiOnly = (difficulty: "easy" | "medium") => {
      races[difficulty] ??= SEEDS.map((seed) =>
        runRace({ seed, laps, trackId, carClass, drivers: field(difficulty, 12) }),
      );
      return races[difficulty];
    };

    target("A1")(
      "A1: every car finishes with only valid laps (11 AI and the bench driver)",
      () => {
        for (const seed of SEEDS) {
          const difficulty = seed % 2 === 0 ? "medium" : "easy";
          const stats = runRace({
            seed,
            laps,
            trackId,
            carClass,
            drivers: field(difficulty, 11, true),
          });
          expect(stats.results).toHaveLength(12);
          expect(stats.dnfs, `seed ${seed}`).toBe(0);
          expect(stats.invalidLaps, `seed ${seed}`).toBe(0);
          for (const r of stats.results) expect(r.finished).toBe(true);
        }
      },
      TIMEOUT_MS,
    );

    if (data.def.road) {
      target("A2")(
        `A2 (road course): at least ${A2_ROAD_LATE_PER_RACE[carClass] ?? 3} passes after lap 1 per race on average`,
        () => {
          for (const difficulty of ["easy", "medium"] as const) {
            const late = summarise(difficulty, aiOnly(difficulty)).lateOvertakesPerRace;
            expect(late, difficulty).toBeGreaterThanOrEqual(A2_ROAD_LATE_PER_RACE[carClass] ?? 3);
          }
        },
        TIMEOUT_MS,
      );
    } else
      target("A2")(
        "A2: overtakes happen in every race",
        () => {
          const fewest = A2_MIN_PER_RACE[carClass] ?? 10;
          for (const difficulty of ["easy", "medium"] as const) {
            const stats = aiOnly(difficulty);
            for (const s of stats) expect(s.overtakes, difficulty).toBeGreaterThanOrEqual(fewest);
            expect(summarise(difficulty, stats).overtakesPerRace).toBeGreaterThanOrEqual(20);
          }
        },
        TIMEOUT_MS,
      );

    target("A3")(
      "A3: contact is rare (under 0.1 contacts per car per lap)",
      () => {
        for (const difficulty of ["easy", "medium"] as const) {
          expect(summarise(difficulty, aiOnly(difficulty)).contactsPerCarLap).toBeLessThan(0.1);
        }
      },
      TIMEOUT_MS,
    );

    target("A6")(
      "A6: spins are rare (Medium at most 0.05 per car per race, Easy at most 0.25)",
      () => {
        expect(spinsPerCar(aiOnly("medium"), "medium")).toBeLessThanOrEqual(A6_MAX_SPINS.medium);
        expect(spinsPerCar(aiOnly("easy"), "easy")).toBeLessThanOrEqual(A6_MAX_SPINS.easy);
      },
      TIMEOUT_MS,
    );

    target("A4")(
      "A4: Medium beats Easy in mixed races, and a Medium car wins",
      () => {
        for (const seed of SEEDS) {
          const stats = runRace({ seed, laps, trackId, carClass, drivers: mixedField(12, seed) });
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
