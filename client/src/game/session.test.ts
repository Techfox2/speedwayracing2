import { buildTrack, PROVING_OVAL, STEPS_PER_SECOND } from "@game/shared";
import { describe, expect, it } from "vitest";
import { DrivingSession } from "./session.js";

describe("DrivingSession", () => {
  it("starts the lap timer when the car crosses the start line", () => {
    const session = new DrivingSession(buildTrack(PROVING_OVAL));
    expect(session.currentLapSeconds).toBeUndefined();
    let steps = 0;
    while (session.currentLapSeconds === undefined && steps < 20 * STEPS_PER_SECOND) {
      session.step({ steer: 0, throttle: 1, brake: 0 });
      steps++;
    }
    expect(session.currentLapSeconds).toBe(0);
    expect(session.lastLapSeconds).toBeUndefined();
    session.step({ steer: 0, throttle: 1, brake: 0 });
    expect(session.currentLapSeconds).toBeCloseTo(1 / STEPS_PER_SECOND);
  });

  it("keeps the previous state for interpolation", () => {
    const session = new DrivingSession(buildTrack(PROVING_OVAL));
    session.step({ steer: 0, throttle: 1, brake: 0 });
    const before = session.current;
    session.step({ steer: 0, throttle: 1, brake: 0 });
    expect(session.prev).toBe(before);
    expect(session.steps).toBe(2);
  });
});
