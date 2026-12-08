import { describe, expect, it } from "vitest";
import { formatLapTime, formatSpeed } from "./format.js";

describe("HUD formatting", () => {
  it("formats speed in km/h", () => {
    expect(formatSpeed(10)).toBe("36 km/h");
    expect(formatSpeed(-5)).toBe("18 km/h");
  });

  it("formats lap times as m:ss.mmm", () => {
    expect(formatLapTime(undefined)).toBe("–:––.–––");
    expect(formatLapTime(26.2167)).toBe("0:26.217");
    expect(formatLapTime(83.5)).toBe("1:23.500");
  });
});
