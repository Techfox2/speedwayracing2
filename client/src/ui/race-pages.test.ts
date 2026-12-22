import { GT_BALANCE, GT_MAKE_IDS } from "@game/shared";
import { describe, expect, it } from "vitest";
import { defaultChoices } from "./race-choices.js";
import { MAKE_STATS, raceSummary, statShare } from "./race-pages.js";

describe("the car page's bars (prompt 22)", () => {
  it.each(MAKE_STATS.map((s) => [s.label, s] as const))("%s ranks the makes as raced", (_l, s) => {
    const byNumber = [...GT_MAKE_IDS].sort((a, b) => s.of(GT_BALANCE[a]) - s.of(GT_BALANCE[b]));
    const shares = byNumber.map((id) => statShare(s.of, id));
    expect(shares).toEqual([...shares].sort((a, b) => a - b));
    expect(Math.min(...shares)).toBeGreaterThan(0.2);
    expect(Math.max(...shares)).toBe(1);
  });
});

describe("a race in one line (prompt 22)", () => {
  const stock = defaultChoices("high");

  it("names the series, the track and the distance", () => {
    expect(raceSummary({ ...stock, laps: 3 })).toBe("SRL Stock · Proving Oval · 3\u00a0laps");
    expect(raceSummary({ ...stock, laps: 1 })).toContain("1\u00a0lap");
  });

  it("names the make in SRL GT only", () => {
    expect(raceSummary({ ...stock, make: "ilvane" })).not.toContain("Ilvane");
    expect(raceSummary({ ...stock, series: "gt", make: "ilvane" })).toContain("Ilvane");
  });
});
