import {
  CHAMPIONSHIP_DRIVERS,
  createRace,
  createSeason,
  GT_MAKE_IDS,
  PLAYER_CAR_NUMBER,
  recordRound,
  resolveRound,
  roundSetup,
  seasonKey,
  serializeSeason,
} from "@game/shared";
import { describe, expect, it } from "vitest";
import { carLabel, classification, entrantNames, standings, towerRows } from "../game/standings.js";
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

  it("an SRL GT season keeps the player's make through a save (prompt 17)", () => {
    const store = memoryStore();
    const gt = createSeason("gt", "easy", 13, true, "ilvane");
    saveSeason(store, gt);
    expect(loadSeason(store, "gt")?.playerMake).toBe("ilvane");
  });

  it("the timing tower shows the season's car numbers", () => {
    const tower = towerRows(race, track, PLAYER_NUMBER, names);
    const numbers = new Set([
      PLAYER_CAR_NUMBER,
      ...CHAMPIONSHIP_DRIVERS.stock.map((d) => d.number),
    ]);
    for (const n of tower.order) expect(numbers.has(n)).toBe(true);
    // Single-make series: no make marks.
    expect(tower.makes).toBeUndefined();
  });
});

describe("SRL GT makes beside each driver (prompt 17)", () => {
  const season = createSeason("gt", "medium", 21, true, "brennvik");
  const setup = roundSetup(season);
  const names = entrantNames(setup.grid);
  const { track } = resolveRound(setup);
  const race = createRace(setup.config, track);

  it("standings, results and the timing tower carry every car's make", () => {
    const rows = standings(race, track, names);
    for (const r of rows) {
      expect(r.make).toBe(setup.grid[r.carId]?.make);
      expect(GT_MAKE_IDS).toContain(r.make);
    }
    const player = rows.find((r) => r.isPlayer);
    expect(player?.make).toBe("brennvik");
    const results = classification(race, track, (s) => String(s), names);
    for (const r of results) expect(r.make).toBe(setup.grid[r.carId]?.make);
    const tower = towerRows(race, track, PLAYER_NUMBER, names);
    expect(tower.makes).toEqual(rows.map((r) => r.make));
  });

  it("each rival keeps one make all season", () => {
    let s = season;
    const makes = new Map<string, string | undefined>();
    for (let round = 0; round < 3; round++) {
      const next = roundSetup(s);
      for (const e of next.grid) {
        if (e.id === "player") continue;
        if (makes.has(e.id)) expect(e.make).toBe(makes.get(e.id));
        makes.set(e.id, e.make);
      }
      const finishers = next.grid.map((_, slot) => ({ slot, position: slot + 1, finished: true }));
      s = recordRound(s, next, finishers);
    }
    expect(new Set(makes.values()).size).toBe(4);
  });
});
