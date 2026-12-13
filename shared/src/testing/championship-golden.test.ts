// CH4 (prompt 16 part C): a championship round is deterministic: the same season (seed and
// results so far) gives the same round result twice, and the round matches its golden hash.
import { describe, expect, it } from "vitest";
import { createSeason } from "../championship/season.js";
import { raceRound } from "./championship-bench.js";

/**
 * Hash of every car at the end of round 1 of an SRL Stock season (seed 16, Easy), the bench
 * driver in the player's car. Pins the calendar, the grid rule, the drivers' pace seeds and
 * the race. If it changes on purpose, copy the received hash here and say so in the commit
 * message.
 */
const GOLDEN_ROUND_HASH = "819c02b0";

describe("CH4: deterministic", () => {
  it("a round with the same season gives the same result twice, and matches its golden hash", () => {
    const season = createSeason("stock", "easy", 16);
    const a = raceRound(season);
    const b = raceRound(season);
    expect(b.results).toEqual(a.results);
    expect(b.season).toEqual(a.season);
    expect(b.hash).toBe(a.hash);
    expect(a.hash).toBe(GOLDEN_ROUND_HASH);
  }, 600_000);
});
