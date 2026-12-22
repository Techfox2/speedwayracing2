import { describe, expect, it } from "vitest";
import { type Box, nextInDirection } from "./nav.js";

const box = (left: number, top: number, width = 100, height = 40): Box => ({
  left,
  top,
  right: left + width,
  bottom: top + height,
});

describe("moving the focus (prompt 22)", () => {
  // A slanted column of three at the left, two small links bottom right.
  const page = [box(0, 0), box(10, 50), box(20, 100), box(400, 300, 80, 20), box(500, 300, 80, 20)];

  it("steps through a column and stops at its ends", () => {
    expect(nextInDirection(page, 0, "down")).toBe(1);
    expect(nextInDirection(page, 1, "down")).toBe(2);
    expect(nextInDirection(page, 1, "up")).toBe(0);
    expect(nextInDirection(page, 0, "up")).toBeUndefined();
    expect(nextInDirection(page, 0, "left")).toBeUndefined();
  });

  it("reaches controls in another corner, and comes back", () => {
    expect(nextInDirection(page, 2, "down")).toBe(3);
    expect(nextInDirection(page, 3, "right")).toBe(4);
    expect(nextInDirection(page, 4, "left")).toBe(3);
    expect(nextInDirection(page, 3, "up")).toBe(2);
  });

  it("prefers the control straight ahead to a nearer one off to the side", () => {
    const grid = [box(0, 0), box(110, 0), box(0, 90), box(110, 60)];
    expect(nextInDirection(grid, 0, "down")).toBe(2);
    expect(nextInDirection(grid, 0, "right")).toBe(1);
  });
});
