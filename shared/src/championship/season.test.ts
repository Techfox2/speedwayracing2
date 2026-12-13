// Championship seasons (prompt 16 part C): calendars, the field, the grid rule and CH3 (save
// and resume). CH2 and CH4 race whole rounds: ../testing/championship-*.test.ts.
import { describe, expect, it } from "vitest";
import { CAR_CLASSES, lapChoices } from "../race/config.js";
import type { RoundResult } from "./points.js";
import {
  CALENDARS,
  CHAMPIONSHIP_DRIVERS,
  calendarProblems,
  createSeason,
  gridOrder,
  isSeasonOver,
  nextRound,
  PLAYER_ENTRANT_ID,
  parseSeason,
  recordRound,
  resolveRound,
  roundSetup,
  type Season,
  seasonEntrants,
  seasonKey,
  seasonStandings,
  serializeSeason,
} from "./season.js";

/** A made-up finishing order for a round: the grid reversed (the back of the grid wins). */
function fakeRound(season: Season): Season {
  const setup = roundSetup(season);
  const n = setup.grid.length;
  return recordRound(
    season,
    setup,
    setup.grid.map((_, slot) => ({
      slot,
      position: n - slot,
      finished: slot !== 3, // grid slot 3 retires
      bestLap: 30 + slot / 10,
    })),
  );
}

describe("calendars (prompt 16)", () => {
  it("SRL Stock races the four ovals and Fernhallow Park; SRL Open its five tracks", () => {
    expect(CALENDARS.stock.rounds.map((r) => r.trackId)).toEqual([
      "proving-oval",
      "dustvale-bowl",
      "brinecliff-speedway",
      "larkmoor-superspeedway",
      "fernhallow-park",
    ]);
    expect(CALENDARS.open.rounds.map((r) => r.trackId)).toEqual([
      "brinecliff-speedway",
      "larkmoor-superspeedway",
      "fernhallow-park",
      "port-vellamy",
      "proving-oval",
    ]);
    for (const c of Object.values(CALENDARS)) expect(calendarProblems(c)).toEqual([]);
  });

  it("makes every round longer than the track's longest quick race (about 8 minutes)", () => {
    for (const c of Object.values(CALENDARS)) {
      for (const r of c.rounds) {
        const longest = Math.max(...lapChoices(r.trackId, c.series));
        expect(r.laps, r.trackId).toBeGreaterThan(longest);
        expect(r.laps, r.trackId).toBeLessThan(longest * 2.1);
      }
    }
  });
});

describe("the season's field", () => {
  it("has the player and eleven named AI drivers with their own numbers and liveries", () => {
    for (const series of ["stock", "open"] as const) {
      const entrants = seasonEntrants(createSeason(series, "easy", 7));
      expect(entrants).toHaveLength(12);
      expect(entrants[0]?.id).toBe(PLAYER_ENTRANT_ID);
      expect(new Set(entrants.map((e) => e.number)).size).toBe(12);
      expect(new Set(entrants.map((e) => e.name)).size).toBe(12);
      expect(new Set(entrants.slice(1).map((e) => e.livery))).toEqual(
        new Set(Array.from({ length: 11 }, (_, i) => i)),
      );
      expect(new Set(entrants.slice(1).map((e) => e.paceSeed)).size).toBe(11);
    }
  });

  it("uses different names in the two series", () => {
    const stock = new Set(CHAMPIONSHIP_DRIVERS.stock.map((d) => d.name));
    for (const d of CHAMPIONSHIP_DRIVERS.open) expect(stock.has(d.name)).toBe(false);
  });

  it("keeps each AI driver's pace seed from round to round, wherever it starts", () => {
    let season = createSeason("stock", "medium", 99);
    const seedOf = (s: Season, id: string) => {
      const setup = roundSetup(s);
      const slot = setup.grid.findIndex((e) => e.id === id);
      return setup.config.paceSeeds?.[slot];
    };
    const first = seedOf(season, "ai-5");
    season = fakeRound(season);
    expect(seedOf(season, "ai-5")).toBe(first);
    expect(seedOf(season, PLAYER_ENTRANT_ID)).toBeUndefined();
  });
});

describe("the grid (open question #26 for championships)", () => {
  it("round 1: the AI drivers in car-number order, the player at the back", () => {
    const season = createSeason("stock", "easy", 1);
    const order = gridOrder(season);
    expect(order.at(-1)).toBe(PLAYER_ENTRANT_ID);
    expect(order.slice(0, 11)).toEqual(Array.from({ length: 11 }, (_, i) => `ai-${i + 1}`));
    const setup = roundSetup(season);
    expect(setup.config.playerGridSlot).toBe(11);
    expect(setup.config.opponents).toBe(11);
  });

  it("later rounds: the standings, leader on pole", () => {
    const season = fakeRound(createSeason("open", "easy", 3));
    expect(gridOrder(season)).toEqual(seasonStandings(season).map((r) => r.entrant));
    // The round-1 winner started last (the player): now on pole.
    expect(gridOrder(season)[0]).toBe(PLAYER_ENTRANT_ID);
  });

  it("each round's race: the calendar's track and laps, its own seed, the season's difficulty", () => {
    const season = createSeason("stock", "medium", 5);
    const a = roundSetup(season, 0);
    const b = roundSetup(fakeRound(season), 1);
    expect(a.config).toMatchObject({
      trackId: "proving-oval",
      laps: 20,
      carClass: "stock",
      aiDifficulty: "medium",
    });
    expect(b.config).toMatchObject({ trackId: "dustvale-bowl", laps: 32 });
    expect(a.config.seed).not.toBe(b.config.seed);
    expect(resolveRound(a).params).toBe(CAR_CLASSES.stock);
    expect(resolveRound(a).track.def.id).toBe("proving-oval");
  });
});

describe("CH3: save and resume", () => {
  it("a season stopped after any round resumes with the same standings, round and drivers", () => {
    for (const series of ["stock", "open"] as const) {
      let season = createSeason(series, "easy", 12345);
      for (let r = 0; r < CALENDARS[series].rounds.length; r++) {
        const saved = serializeSeason(season);
        const resumed = parseSeason(saved, series);
        expect(resumed).toEqual(season);
        if (!resumed) throw new Error("not resumed");
        expect(nextRound(resumed)).toBe(r);
        expect(seasonStandings(resumed)).toEqual(seasonStandings(season));
        expect(seasonEntrants(resumed)).toEqual(seasonEntrants(season));
        expect(roundSetup(resumed)).toEqual(roundSetup(season));
        season = fakeRound(resumed);
      }
      expect(isSeasonOver(season)).toBe(true);
      expect(parseSeason(serializeSeason(season), series)).toEqual(season);
      expect(() => roundSetup(season)).toThrow();
    }
  });

  it("keeps one season per series, under a neutral key", () => {
    expect(seasonKey("stock")).not.toBe(seasonKey("open"));
    expect(seasonKey("stock")).toMatch(/^championship\./);
    const stock = serializeSeason(createSeason("stock", "easy", 1));
    expect(parseSeason(stock, "open")).toBeUndefined();
  });

  it("rejects a broken save rather than resuming a wrong season", () => {
    const good = fakeRound(createSeason("stock", "easy", 1));
    const raw = JSON.parse(serializeSeason(good)) as { results: RoundResult[] } & Record<
      string,
      unknown
    >;
    const broken = (patch: Record<string, unknown>) =>
      parseSeason(JSON.stringify({ ...raw, ...patch }), "stock");
    expect(parseSeason(null, "stock")).toBeUndefined();
    expect(parseSeason("{not json", "stock")).toBeUndefined();
    expect(broken({ version: 2 })).toBeUndefined();
    expect(broken({ difficulty: "pro" })).toBeUndefined();
    expect(broken({ seed: -1 })).toBeUndefined();
    const first = raw.results[0] as RoundResult;
    expect(broken({ results: [{ ...first, trackId: "port-vellamy" }] })).toBeUndefined();
    expect(
      broken({ results: [{ ...first, entries: [...first.entries, first.entries[0]] }] }),
    ).toBeUndefined();
    expect(
      broken({
        results: [{ ...first, entries: [{ entrant: "nobody", position: 1, finished: true }] }],
      }),
    ).toBeUndefined();
  });

  it("records a round only once, in calendar order", () => {
    const season = createSeason("stock", "easy", 1);
    const setup = roundSetup(season);
    const after = fakeRound(season);
    expect(() => recordRound(after, setup, [])).toThrow();
  });
});
