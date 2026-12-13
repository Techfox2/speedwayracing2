import {
  CHAMPIONSHIP_DRIVERS,
  createRace,
  createSeason,
  PLAYER_CAR_NUMBER,
  recordRound,
  resolveRound,
  roundSetup,
  seasonKey,
  serializeSeason,
} from "@game/shared";
import { describe, expect, it } from "vitest";
import { carLabel, entrantNames, towerRows } from "../game/standings.js";
import { memoryStore } from "../platform/platform.js";
import { PLAYER_NUMBER } from "../theme/tokens.js";
import { loadSeason, saveSeason } from "./championship-screen.js";

describe("championship saves (prompt 16 part C)", () => {
  it("one season per series, kept through the platform's storage", () => {
    const store = memoryStore();
    const stock = createSeason("stock", "medium", 7);
    const open = createSeason("open", "easy", 9);
    saveSeason(store, stock);
    saveSeason(store, open);
    expect(loadSeason(store, "stock")).toEqual(stock);
    expect(loadSeason(store, "open")).toEqual(open);
    expect(store.get(seasonKey("stock"))).toBe(serializeSeason(stock));
  });

  it("a missing or broken save is no season, never an error", () => {
    const store = memoryStore();
    expect(loadSeason(store, "stock")).toBeUndefined();
    store.set(seasonKey("stock"), "{not json");
    expect(loadSeason(store, "stock")).toBeUndefined();
    store.set(seasonKey("stock"), serializeSeason(createSeason("open", "easy", 1)));
    expect(loadSeason(store, "stock")).toBeUndefined();
  });

  it("a store that forgets everything (no localStorage) still lets a season run", () => {
    const forgetful = { get: () => null, set: () => {} };
    saveSeason(forgetful, createSeason("stock", "easy", 3));
    expect(loadSeason(forgetful, "stock")).toBeUndefined();
  });

  it("a season saved after a round resumes at the next round", () => {
    const store = memoryStore();
    let season = createSeason("open", "medium", 11);
    const setup = roundSetup(season);
    const finishers = setup.grid.map((_, slot) => ({ slot, position: slot + 1, finished: true }));
    season = recordRound(season, setup, finishers);
    saveSeason(store, season);
    const resumed = loadSeason(store, "open");
    expect(resumed?.results.length).toBe(1);
    expect(resumed && roundSetup(resumed).round).toBe(1);
  });
});

describe("championship names in the race", () => {
  const season = createSeason("stock", "easy", 5);
  const setup = roundSetup(season);
  const names = entrantNames(setup.grid);
  const { track } = resolveRound(setup);
  const race = createRace(setup.config, track);

  it("the rivals race under their own numbers and names; the player is You", () => {
    const player = race.cars.find((c) => c.driver.kind === "human");
    const rival = race.cars.find((c) => c.driver.kind !== "human");
    expect(player && carLabel(player, names)).toBe("You");
    const entrant = rival ? setup.grid[rival.id] : undefined;
    expect(rival && carLabel(rival, names, true)).toBe(`#${entrant?.number} ${entrant?.name}`);
    const drivers = CHAMPIONSHIP_DRIVERS.stock.map((d) => d.name);
    expect(drivers).toContain(entrant?.name);
  });

  it("the timing tower shows the season's car numbers", () => {
    const tower = towerRows(race, track, PLAYER_NUMBER, names);
    const numbers = new Set([
      PLAYER_CAR_NUMBER,
      ...CHAMPIONSHIP_DRIVERS.stock.map((d) => d.number),
    ]);
    for (const n of tower.order) expect(numbers.has(n)).toBe(true);
  });
});
