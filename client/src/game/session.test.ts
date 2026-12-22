import {
  CHAMPIONSHIP_DRIVERS,
  COUNTDOWN_STEPS,
  DEFAULT_RACE_CONFIG,
  lapChoices,
  type RaceConfig,
  resolveRaceConfig,
  STEPS_PER_SECOND,
} from "@game/shared";
import { describe, expect, it } from "vitest";
import { RaceSession } from "./session.js";
import { carLabel, lapsText, quickRaceNames, towerRows } from "./standings.js";

const { track, params } = resolveRaceConfig(DEFAULT_RACE_CONFIG);
const THROTTLE = { steer: 0, throttle: 1, brake: 0 };
const EIGHT: RaceConfig = { ...DEFAULT_RACE_CONFIG, opponents: 7, laps: 3, seed: 11 };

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
    const beforeAll = session.cars;
    session.step(THROTTLE);
    expect(session.prev).toBe(before);
    expect(session.prevCars).toBe(beforeAll);
  });

  it("drives the player's car in its grid slot (the back by default) and shows P x / N", () => {
    const session = new RaceSession(EIGHT, track, params);
    expect(session.playerIndex).toBe(7);
    expect(session.player.driver.kind).toBe("human");
    expect(session.hud()).toMatchObject({ position: 8, cars: 8 });
    for (let i = 0; i < COUNTDOWN_STEPS + 2 * STEPS_PER_SECOND; i++) session.step(THROTTLE);
    expect(session.current.speed).toBeGreaterThan(10);
    expect(session.hud().position).toBeGreaterThanOrEqual(1);
  });

  it("lists standings in race order with gaps, the leader first", () => {
    const session = new RaceSession(EIGHT, track, params);
    for (let i = 0; i < COUNTDOWN_STEPS + 10 * STEPS_PER_SECOND; i++) session.step(THROTTLE);
    const rows = session.standings();
    expect(rows).toHaveLength(8);
    expect(rows.map((r) => r.position)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(rows[0]?.gap).toBe("");
    for (const r of rows.slice(1)) expect(r.gap).toMatch(/^\+\d+\.\d$/);
    expect(rows.filter((r) => r.isPlayer).map((r) => r.label)).toEqual(["You"]);
  });

  it("classifies every car when the race is over", () => {
    const session = new RaceSession({ ...EIGHT, laps: 3 }, track, params);
    // The player never moves: the AI finishes, the player ends as a DNF.
    while (session.race.phase !== "finished") session.step({ steer: 0, throttle: 0, brake: 0 });
    const rows = session.classification();
    expect(rows).toHaveLength(8);
    expect(rows[0]?.time).toMatch(/^\d:\d\d\.\d{3}$/);
    expect(rows[7]).toMatchObject({ isPlayer: true, time: "DNF" });
    expect(session.secondsSinceFinish).toBe(0);
    // A whole 3-lap race of 7 AI cars: ~3 s alone, more on a busy machine.
  }, 30_000);
});

describe("labels", () => {
  it("numbers AI cars by grid slot and calls the player You", () => {
    expect(carLabel({ id: 3, driver: { kind: "human" } })).toBe("You");
    expect(
      carLabel({
        id: 3,
        driver: { kind: "ai", difficulty: "easy", memory: {} as never },
      }),
    ).toBe("Car 4");
    expect(lapsText(1)).toBe("+1 lap");
    expect(lapsText(2)).toBe("+2 laps");
  });

  it("names a quick race's drivers after the series' championship ones (prompt 22)", () => {
    const names = quickRaceNames(EIGHT, 8, 7);
    expect(names).toHaveLength(8);
    expect(names[7]).toBeUndefined();
    expect(names[0]).toEqual({ number: "4", short: "Halloway", full: "Wren Halloway" });
    // SRL GT: every driver in their own make while the make has one left, and nobody twice.
    const makes = ["cft", "cft", "ilvane", "ostvald", "brennvik", "cft", "cft", "ilvane"];
    const gt = quickRaceNames({ ...EIGHT, carClass: "gt", makes }, 8, 7);
    const known = CHAMPIONSHIP_DRIVERS.gt;
    const makeOf = (i: number) => known.find((d) => d.name === gt[i]?.full)?.make;
    for (const i of [0, 1, 2, 3, 4, 5]) expect(makeOf(i)).toBe(makes[i]);
    expect(new Set(gt.slice(0, 7).map((n) => n?.full)).size).toBe(7);
  });

  it("feeds the timing tower the live running order, the player as 00", () => {
    const session = new RaceSession(EIGHT, track, params);
    const grid = towerRows(session.race, track, "00");
    expect(grid.heading).toBe("GRID");
    expect(grid.order).toHaveLength(8);
    expect(grid.order.filter((n) => n === "00")).toHaveLength(1);
    for (let i = 0; i < COUNTDOWN_STEPS + 10 * STEPS_PER_SECOND; i++) session.step(THROTTLE);
    const live = towerRows(session.race, track, "00");
    expect(live.heading).toBe("LAP 1/3");
    const order = session.standings().map((r) => (r.isPlayer ? "00" : r.label.replace("Car ", "")));
    expect(live.order).toEqual(order);
  });

  it("reports the pit lane to the HUD; R switches the service on an oval only (prompt 15)", () => {
    const oval = new RaceSession(DEFAULT_RACE_CONFIG, track, params);
    expect(oval.hud().pit).toMatchObject({
      available: true,
      phase: "out",
      rightAllowed: true,
      service: "four",
      stops: 0,
      boxHint: false,
    });
    oval.togglePitService();
    expect(oval.hud().pit.service).toBe("right");
    const roadConfig: RaceConfig = {
      ...DEFAULT_RACE_CONFIG,
      trackId: "fernhallow-park",
      laps: lapChoices("fernhallow-park", "stock")[0] ?? 1,
    };
    const road = resolveRaceConfig(roadConfig);
    const session = new RaceSession(roadConfig, road.track, road.params);
    session.togglePitService();
    expect(session.hud().pit).toMatchObject({ rightAllowed: false, service: "four" });
  });
});
