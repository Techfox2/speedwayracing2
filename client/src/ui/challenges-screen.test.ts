import { challengesToday, EMPTY_CHALLENGES, recordChallenges } from "@game/shared";
import { describe, expect, it } from "vitest";
import { challengesDone, progressText } from "./challenges-screen.js";

describe("the challenges panel (prompt 21 part C)", () => {
  it("shows progress with its unit, and Done once complete", () => {
    expect(progressText({ id: "d-distance-20", progress: 12.34, done: false })).toBe(
      "12.3 / 20 km",
    );
    expect(progressText({ id: "w-finish-10", progress: 4, done: false })).toBe("4 / 10");
    expect(progressText({ id: "d-lead-lap", progress: 1, done: true })).toBe("Done");
    expect(progressText({ id: "no-such-challenge", progress: 1, done: false })).toBe("");
  });

  it("counts the challenges done for the start screen's button", () => {
    const day = "2026-12-17";
    const today = challengesToday(EMPTY_CHALLENGES, day);
    expect(challengesDone(today)).toBe(0);
    const after = recordChallenges(today, day, {
      mode: "quick",
      series: "stock",
      road: false,
      difficulty: "easy",
      finished: true,
      position: 1,
      cars: 6,
      clean: true,
      overtakes: 5,
      lapsLed: 3,
      fastestLap: true,
      twoTyreStops: 0,
      distance: 20_000,
      personalBests: 0,
    }).state;
    // 2026-12-17: a two-tyre stop, Lead a lap, Finish a race in SRL Stock (two of them done).
    expect(challengesDone(after)).toBe(2);
  });
});
