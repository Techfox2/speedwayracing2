import {
  COUNTDOWN_STEPS,
  DEFAULT_RACE_CONFIG,
  resolveRaceConfig,
  STEPS_PER_SECOND,
} from "@game/shared";
import { describe, expect, it } from "vitest";
import { RaceSession } from "./session.js";

const { track, params } = resolveRaceConfig(DEFAULT_RACE_CONFIG);
const THROTTLE = { steer: 0, throttle: 1, brake: 0 };

describe("RaceSession", () => {
  it("shows the countdown, then lap 1 of N with a running lap clock", () => {
    const session = new RaceSession({ ...DEFAULT_RACE_CONFIG, laps: 5 }, track, params);
    expect(session.hud()).toMatchObject({ countdown: 3, lap: 1, laps: 5, currentLap: 0 });
    for (let i = 0; i < COUNTDOWN_STEPS + STEPS_PER_SECOND; i++) session.step(THROTTLE);
    const hud = session.hud();
    expect(hud.countdown).toBe(0);
    expect(hud.currentLap).toBeCloseTo(1);
    expect(hud.lastLap).toBeUndefined();
    expect(hud.wrongWay).toBe(false);
    expect(session.secondsSinceFinish).toBeUndefined();
  });

  it("keeps the previous state for interpolation", () => {
    const session = new RaceSession(DEFAULT_RACE_CONFIG, track, params);
    session.step(THROTTLE);
    const before = session.current;
    session.step(THROTTLE);
    expect(session.prev).toBe(before);
  });
});
