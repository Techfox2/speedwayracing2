/**
 * Championship seasons (prompt 16 part C, docs/game-design/game-modes.md "Championship"):
 * the calendars as data, the season's fixed AI field, the grid of each round and the saved
 * season. Pure: the client keeps the season in its storage through the platform layer and
 * races each round with `roundConfig`.
 *
 * Not now (prompt 16): no XP, levels, rewards, unlocks or ranked (they come later and stay
 * separate, docs/systems/progression.md), no qualifying (open question #26: the grid comes
 * from the standings, see `gridOrder`).
 */
import { deriveSeed } from "../ai/random.js";
import { AI_DIFFICULTIES, type AiDifficulty } from "../ai/skill.js";
import { SERIES, type SeriesId } from "../league.js";
import {
  DEFAULT_RACE_CONFIG,
  defaultLapCount,
  hostsCarClass,
  type RaceConfig,
  resolveRaceConfig,
  TRACK_DATA,
} from "../race/config.js";
import type { RaceResult } from "../race/race.js";
import { championshipStandings, type RoundEntry, type RoundResult } from "./points.js";

/** One round of a calendar: a track and a race length of about 6–10 minutes. */
export interface CalendarRound {
  readonly trackId: string;
  /**
   * Laps, picked for about 8 minutes of racing with the series' car (measured lap times:
   * docs/game-design/game-modes.md). Longer than any quick-race choice: a round is the
   * main event. TODO(open-question #6): final lengths come from playtests.
   */
  readonly laps: number;
}

export interface Calendar {
  readonly series: SeriesId;
  readonly rounds: readonly CalendarRound[];
}

/**
 * The calendars: SRL Stock on the four ovals and Fernhallow Park, SRL Open on Brinecliff,
 * Larkmoor, Fernhallow Park, Port Vellamy and the Proving Oval. Each round is about 6–10
 * minutes for the winner (open question #6) and short enough that one set of tyres lasts it
 * at Normal wear, so no round needs a pit stop (CH2: the bench driver never stops; the open
 * car at 8 laps of Fernhallow and 24 of the Proving Oval went past the tyre cliff).
 */
export const CALENDARS: Readonly<Record<SeriesId, Calendar>> = {
  stock: {
    series: "stock",
    rounds: [
      { trackId: "proving-oval", laps: 20 },
      { trackId: "dustvale-bowl", laps: 32 },
      { trackId: "brinecliff-speedway", laps: 15 },
      { trackId: "larkmoor-superspeedway", laps: 9 },
      { trackId: "fernhallow-park", laps: 7 },
    ],
  },
  open: {
    series: "open",
    rounds: [
      { trackId: "brinecliff-speedway", laps: 16 },
      { trackId: "larkmoor-superspeedway", laps: 10 },
      { trackId: "fernhallow-park", laps: 6 },
      { trackId: "port-vellamy", laps: 7 },
      { trackId: "proving-oval", laps: 18 },
    ],
  },
};

/** A driver in a championship: the player, or one of the season's AI drivers. */
export interface ChampionshipEntrant {
  /** "player", or "ai-1" ... "ai-11". */
  readonly id: string;
  /** Made-up name (never a real driver's). */
  readonly name: string;
  /** Car number (the player's is "00", `PLAYER_CAR_NUMBER`). */
  readonly number: string;
  /** Livery: index into the series' AI liveries (client/src/theme/tokens.ts); -1 = the player's. */
  readonly livery: number;
  /** The AI driver's pace seed (`RaceConfig.paceSeeds`); undefined for the player. */
  readonly paceSeed: number | undefined;
}

export const PLAYER_ENTRANT_ID = "player";
export const PLAYER_CAR_NUMBER = "00";

/**
 * The AI drivers of each series, in car-number order: made-up names (first name and family
 * name invented for the game; checked against well-known racing drivers' names), the car
 * number and the livery from the palette. The same drivers race every round of a season.
 */
export const CHAMPIONSHIP_DRIVERS: Readonly<
  Record<SeriesId, readonly { readonly name: string; readonly number: string }[]>
> = {
  stock: [
    { name: "Wren Halloway", number: "4" },
    { name: "Odile Brackett", number: "7" },
    { name: "Tobin Marsh-Quayle", number: "11" },
    { name: "Juno Pettigrove", number: "14" },
    { name: "Casimir Dunlevy", number: "18" },
    { name: "Ines Varnholt", number: "21" },
    { name: "Rufus Kettleby", number: "27" },
    { name: "Marisol Ashcombe", number: "33" },
    { name: "Bram Oakenfeld", number: "42" },
    { name: "Tilda Fenmoor", number: "56" },
    { name: "Elio Brightwater", number: "71" },
  ],
  open: [
    { name: "Saskia Vell", number: "2" },
    { name: "Nico Trelawny", number: "5" },
    { name: "Avery Quillon", number: "8" },
    { name: "Ottilie Haskard", number: "12" },
    { name: "Darius Pennock", number: "16" },
    { name: "Freya Lindqvast", number: "19" },
    { name: "Hollis Grenfield", number: "23" },
    { name: "Mireille Castaigne", number: "31" },
    { name: "Ezra Holloweth", number: "38" },
    { name: "Petra Vasquell", number: "47" },
    { name: "Lucan Ashby-Rhee", number: "64" },
  ],
};

/** A season in progress (or finished): everything that is saved. */
export interface Season {
  /** Save format version. */
  readonly version: 1;
  readonly series: SeriesId;
  /** The AI drivers' difficulty, chosen when the season starts. */
  readonly difficulty: AiDifficulty;
  /** The season's seed: the AI drivers' paces and each round's race seed come from it. */
  readonly seed: number;
  /** The fastest-lap bonus rule (on by default). */
  readonly fastestLapRule: boolean;
  /** Results of the rounds raced so far, in calendar order. */
  readonly results: readonly RoundResult[];
}

export function createSeason(
  series: SeriesId,
  difficulty: AiDifficulty,
  seed: number,
  fastestLapRule = true,
): Season {
  return { version: 1, series, difficulty, seed: seed >>> 0, fastestLapRule, results: [] };
}

/** Offset of the AI drivers' pace seeds in the season seed's stream (apart from rounds). */
const PACE_SEED_OFFSET = 100;

/** The season's entrants in car-number order: the player first, then the AI drivers. */
export function seasonEntrants(season: Season): ChampionshipEntrant[] {
  const ai = CHAMPIONSHIP_DRIVERS[season.series].map(
    (d, i): ChampionshipEntrant => ({
      id: `ai-${i + 1}`,
      name: d.name,
      number: d.number,
      livery: i,
      paceSeed: deriveSeed(season.seed, PACE_SEED_OFFSET + i),
    }),
  );
  return [
    {
      id: PLAYER_ENTRANT_ID,
      name: "You",
      number: PLAYER_CAR_NUMBER,
      livery: -1,
      paceSeed: undefined,
    },
    ...ai,
  ];
}

export function calendarOf(season: Season): Calendar {
  return CALENDARS[season.series];
}

/** Index of the next round to race (= the calendar's length once the season is over). */
export function nextRound(season: Season): number {
  return season.results.length;
}

export function isSeasonOver(season: Season): boolean {
  return nextRound(season) >= calendarOf(season).rounds.length;
}

/** The standings after the rounds raced so far. */
export function seasonStandings(season: Season) {
  return championshipStandings(
    seasonEntrants(season).map((e) => e.id),
    season.results,
    season.fastestLapRule,
  );
}

/**
 * The grid of the next round (open question #26 for championships): entrant ids from pole
 * to the back. Round 1: the AI drivers in car-number order with the player at the back, as
 * in a quick race. After that: the current standings, leader on pole (straight, not
 * reversed: a reversed grid would reward a bad round with a better start, and the standings
 * should never do that).
 */
export function gridOrder(season: Season): string[] {
  if (season.results.length === 0) {
    const ids = seasonEntrants(season).map((e) => e.id);
    return [...ids.filter((id) => id !== PLAYER_ENTRANT_ID), PLAYER_ENTRANT_ID];
  }
  return seasonStandings(season).map((r) => r.entrant);
}

/** The next round's race, with its grid: the config and, per grid slot, the entrant. */
export interface RoundSetup {
  readonly round: number;
  readonly config: RaceConfig;
  /** Entrant of each grid slot (slot 0 = pole). */
  readonly grid: readonly ChampionshipEntrant[];
}

/** The race of round `round` (default: the next one). */
export function roundSetup(season: Season, round = nextRound(season)): RoundSetup {
  const calendar = calendarOf(season);
  const r = calendar.rounds[round];
  if (!r) throw new Error(`No round ${round + 1} in the ${SERIES[season.series].short} calendar`);
  const entrants = new Map(seasonEntrants(season).map((e) => [e.id, e]));
  const order = round === nextRound(season) ? gridOrder(season) : gridOrderAfter(season, round);
  const grid = order.map((id) => entrants.get(id) as ChampionshipEntrant);
  const playerSlot = grid.findIndex((e) => e.id === PLAYER_ENTRANT_ID);
  const config: RaceConfig = {
    ...DEFAULT_RACE_CONFIG,
    trackId: r.trackId,
    carClass: season.series,
    laps: r.laps,
    opponents: grid.length - 1,
    aiDifficulty: season.difficulty,
    seed: deriveSeed(season.seed, round),
    playerGridSlot: playerSlot,
    tyreWear: DEFAULT_RACE_CONFIG.tyreWear,
    paceSeeds: grid.map((e) => e.paceSeed),
  };
  return { round, config, grid };
}

/**
 * The track and car of a round. Its length is the calendar's, not one of the quick-race
 * choices, so the config is checked with the track's own default length.
 */
export function resolveRound(setup: RoundSetup) {
  const { config } = setup;
  return resolveRaceConfig({
    ...config,
    laps: defaultLapCount(config.trackId, config.carClass),
  });
}

/** A race's results by grid slot, for `recordRound`. */
export function slotResults(results: readonly RaceResult[]): SlotResult[] {
  return results.map((r) => {
    const best = r.bestLapIndex;
    const bestLapAt =
      best === undefined ? undefined : r.laps.slice(0, best).reduce((t, l) => t + l.seconds, 0);
    return {
      slot: r.carId,
      position: r.position,
      finished: r.finished,
      ...(r.bestLapSeconds !== undefined ? { bestLap: r.bestLapSeconds } : {}),
      ...(bestLapAt !== undefined ? { bestLapAt } : {}),
    };
  });
}

/** The grid round `round` had (from the results before it). */
function gridOrderAfter(season: Season, round: number): string[] {
  return gridOrder({ ...season, results: season.results.slice(0, round) });
}

/** One car's finish in a round, by grid slot (from the race's results). */
export interface SlotResult {
  readonly slot: number;
  readonly position: number;
  readonly finished: boolean;
  readonly bestLap?: number;
  readonly bestLapAt?: number;
}

/** The season with round `setup.round`'s results added (from the race, by grid slot). */
export function recordRound(
  season: Season,
  setup: RoundSetup,
  results: readonly SlotResult[],
): Season {
  if (setup.round !== nextRound(season)) {
    throw new Error(`Round ${setup.round + 1} is not the next round (${nextRound(season) + 1})`);
  }
  const entries: RoundEntry[] = results.map((r) => {
    const entrant = setup.grid[r.slot];
    if (!entrant) throw new Error(`No entrant in grid slot ${r.slot}`);
    return {
      entrant: entrant.id,
      position: r.position,
      finished: r.finished,
      ...(r.bestLap !== undefined ? { bestLap: r.bestLap } : {}),
      ...(r.bestLapAt !== undefined ? { bestLapAt: r.bestLapAt } : {}),
    };
  });
  const trackId = calendarOf(season).rounds[setup.round]?.trackId ?? setup.config.trackId;
  return { ...season, results: [...season.results, { round: setup.round, trackId, entries }] };
}

/** Storage key of a series' saved season. Neutral on purpose: never the game's working title. */
export function seasonKey(series: SeriesId): string {
  return `championship.${series}.v1`;
}

/** The saved form of a season. */
export function serializeSeason(season: Season): string {
  return JSON.stringify(season);
}

/**
 * Reads a saved season; undefined if missing, unreadable or not a valid season of `series`
 * (a broken save starts nothing rather than a wrong season).
 */
export function parseSeason(text: string | null, series: SeriesId): Season | undefined {
  if (text === null) return undefined;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (typeof raw !== "object" || raw === null) return undefined;
  const r = raw as Record<string, unknown>;
  if (r.version !== 1 || r.series !== series) return undefined;
  if (!AI_DIFFICULTIES.includes(r.difficulty as AiDifficulty)) return undefined;
  if (typeof r.seed !== "number" || !Number.isInteger(r.seed) || r.seed < 0) return undefined;
  if (typeof r.fastestLapRule !== "boolean" || !Array.isArray(r.results)) return undefined;
  const season = createSeason(series, r.difficulty as AiDifficulty, r.seed, r.fastestLapRule);
  const rounds = calendarOf(season).rounds;
  const ids = new Set(seasonEntrants(season).map((e) => e.id));
  const results: RoundResult[] = [];
  for (const [i, value] of r.results.entries()) {
    const round = parseRound(value, i, rounds[i]?.trackId, ids);
    if (!round) return undefined;
    results.push(round);
  }
  if (results.length > rounds.length) return undefined;
  return { ...season, results };
}

function parseRound(
  value: unknown,
  index: number,
  trackId: string | undefined,
  ids: ReadonlySet<string>,
): RoundResult | undefined {
  if (typeof value !== "object" || value === null || trackId === undefined) return undefined;
  const v = value as Record<string, unknown>;
  if (v.round !== index || v.trackId !== trackId || !Array.isArray(v.entries)) return undefined;
  const entries: RoundEntry[] = [];
  const seen = new Set<string>();
  for (const e of v.entries) {
    if (typeof e !== "object" || e === null) return undefined;
    const x = e as Record<string, unknown>;
    if (typeof x.entrant !== "string" || !ids.has(x.entrant) || seen.has(x.entrant)) {
      return undefined;
    }
    if (typeof x.position !== "number" || typeof x.finished !== "boolean") return undefined;
    if (x.bestLap !== undefined && typeof x.bestLap !== "number") return undefined;
    if (x.bestLapAt !== undefined && typeof x.bestLapAt !== "number") return undefined;
    seen.add(x.entrant);
    entries.push({
      entrant: x.entrant,
      position: x.position,
      finished: x.finished,
      ...(typeof x.bestLap === "number" ? { bestLap: x.bestLap } : {}),
      ...(typeof x.bestLapAt === "number" ? { bestLapAt: x.bestLapAt } : {}),
    });
  }
  return { round: index, trackId, entries };
}

/** True if every calendar round is on a track that hosts the series (a data check). */
export function calendarProblems(calendar: Calendar): string[] {
  return calendar.rounds.flatMap((r, i) =>
    TRACK_DATA[r.trackId] === undefined
      ? [`round ${i + 1}: unknown track ${r.trackId}`]
      : hostsCarClass(r.trackId, calendar.series)
        ? []
        : [`round ${i + 1}: ${r.trackId} does not host ${calendar.series}`],
  );
}
