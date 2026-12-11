import { describe, expect, it } from "vitest";
import { formatLapTime, formatSpeed, trackLimitMessage } from "./format.js";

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

describe("track-limits banner", () => {
  it("counts warnings towards the penalty, and names the penalty on every third", () => {
    expect(trackLimitMessage(1, 3, 3)).toBe("⚠ TRACK LIMITS · WARNING 1/3");
    expect(trackLimitMessage(2, 3, 3)).toBe("⚠ TRACK LIMITS · WARNING 2/3");
    expect(trackLimitMessage(3, 3, 3)).toBe("⚠ TRACK LIMITS · +3 S PENALTY");
    expect(trackLimitMessage(4, 3, 3)).toBe("⚠ TRACK LIMITS · WARNING 1/3");
  });
});
