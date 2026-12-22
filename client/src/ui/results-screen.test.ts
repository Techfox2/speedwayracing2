import { COSMETICS } from "@game/shared";
import { describe, expect, it } from "vitest";
import { shortRows } from "./championship-tables.js";
import { tilePage, tilesThatFit } from "./garage-screen.js";
import { resultStages, unlockedLook } from "./results-screen.js";

const award = (from: number, to: number) =>
  ({ change: { from, to } }) as unknown as NonNullable<Parameters<typeof resultStages>[0]["award"]>;
const round = {} as NonNullable<Parameters<typeof resultStages>[0]["round"]>;

describe("the results in stages (prompt 22)", () => {
  it("shows the place, the order, then the XP, and a level-up only when there is one", () => {
    expect(resultStages({ award: undefined })).toEqual(["place", "order"]);
    expect(resultStages({ award: award(3, 3) })).toEqual(["place", "order", "xp"]);
    expect(resultStages({ award: award(3, 4) })).toEqual(["place", "order", "xp", "level"]);
  });

  it("shows a championship round's points after the order", () => {
    expect(resultStages({ award: award(1, 1), round })).toEqual(["place", "order", "points", "xp"]);
  });

  it("puts what a level-up unlocked on the car, the first of each kind", () => {
    const of = (kind: string) => COSMETICS.filter((c) => c.kind === kind);
    const [paint, second] = of("paint");
    const [helmet] = of("helmet");
    const [title] = of("title");
    if (!paint || !second || !helmet || !title) throw new Error("the catalogue lacks an item");
    const look = unlockedLook([title, paint, second, helmet]);
    expect(look.wear).toEqual({ paint: paint.id, helmet: helmet.id });
    expect(look.shot).toBe("paint");
    expect(unlockedLook([title])).toEqual({ wear: {}, shot: "driver" });
  });
});

describe("the short standings", () => {
  it("lists the top three and the drivers around the player", () => {
    expect(shortRows(12, 6)).toEqual([0, 1, 2, 5, 6, 7]);
    expect(shortRows(12, 3)).toEqual([0, 1, 2, 3, 4]);
    expect(shortRows(12, 0)).toEqual([0, 1, 2]);
    expect(shortRows(12, 11)).toEqual([0, 1, 2, 10, 11]);
  });
});

describe("the garage's tiles", () => {
  it("fits as many as the row holds, by the widest where they are mixed", () => {
    expect(tilesThatFit([100, 100, 100], 320)).toBe(3);
    expect(tilesThatFit([100, 100, 100, 100], 320)).toBe(3);
    expect(tilesThatFit([170, 170, 100, 100], 540)).toBe(4);
    expect(tilesThatFit([170, 170, 100, 100], 500)).toBe(2);
    expect(tilesThatFit([170, 170], 90)).toBe(1);
  });

  it("shows one page of them, the one that holds the focus", () => {
    expect(tilePage(5, 7, 3)).toEqual({ from: 0, to: 5 });
    expect(tilePage(20, 7, 0)).toEqual({ from: 0, to: 7 });
    expect(tilePage(20, 7, 8)).toEqual({ from: 7, to: 14 });
    expect(tilePage(20, 7, 19)).toEqual({ from: 14, to: 20 });
  });
});
