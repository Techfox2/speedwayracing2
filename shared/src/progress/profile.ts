/**
 * The local player profile (prompt 21 part A, docs/systems/accounts-and-saves.md): level, XP,
 * prestige, stats and the day's XP record. Pure data and rules; the client stores it as JSON
 * through the platform layer (local storage on the web, a file in the PC app). It carries a
 * version number, older saves are migrated step by step, and a damaged save falls back field
 * by field, so one bad value never costs the whole profile.
 *
 * When accounts exist (M4), the same JSON is what a guest uploads once; the server then
 * recomputes what it can from validated results and keeps the earned values itself.
 */
import type { SeriesId } from "../league.js";
import { floor, max, min } from "../math/index.js";
import {
  type ChallengeRace,
  type ChallengeState,
  challengesToday,
  EMPTY_CHALLENGES,
  parseChallenges,
  recordChallenges,
} from "./challenges.js";
import {
  DEFAULT_CARD,
  type GarageKey,
  isGarageKey,
  type Loadout,
  type PlayerCardChoice,
  resolveCard,
  resolveLoadout,
  type UnlockState,
} from "./cosmetics.js";
import {
  EMPTY_TIME_TRIAL_RECORDS,
  parseTimeTrialRecords,
  recordTimeTrialLap,
  type TimeTrialRecords,
} from "./personal-bests.js";
import { canPrestige, LEVEL_CURVE, levelInfo, type RaceXp, roundXp, type XpLine } from "./xp.js";

/**
 * The profile format written today. 1: prompt 21 part A (XP, stats). 2: part B adds the
 * garage (a loadout per series and SRL GT make) and the player card. 3: part C adds the daily
 * and weekly challenges. 4: part D adds the time trial's personal bests.
 */
export const PROFILE_VERSION = 4;
/** The storage key (neutral, never the game's name). */
export const PROFILE_KEY = "profile";
/** A second copy, read when the main one is damaged. */
export const PROFILE_BACKUP_KEY = "profile.backup";

export interface SeriesStats {
  readonly races: number;
  readonly wins: number;
  readonly podiums: number;
  readonly laps: number;
  /** Metres driven in races. */
  readonly distance: number;
  /** Seconds raced (from "go" to the flag). */
  readonly seconds: number;
}

export interface ProfileStats extends SeriesStats {
  readonly bySeries: Readonly<Record<SeriesId, SeriesStats>>;
}

/** The current local day's XP record (days are "YYYY-MM-DD" in the local calendar). */
export interface DailyRecord {
  /** The day `shortRaceXp` belongs to. */
  readonly day: string;
  /** XP earned that day from very short races (daily soft cap). */
  readonly shortRaceXp: number;
  /**
   * Days whose first-win bonus was given (the latest `DAYS_KEPT`), so a clock set back to a
   * day already rewarded never rewards it again.
   */
  readonly firstWinDays: readonly string[];
}

export interface Profile {
  readonly version: number;
  /** XP of the current run (since the last prestige); the level comes from it. */
  readonly xp: number;
  /** Prestige rank, 0..LEVEL_CURVE.maxPrestige. */
  readonly prestige: number;
  /** Every XP point ever earned (never goes down, survives prestige). */
  readonly lifetimeXp: number;
  readonly stats: ProfileStats;
  readonly daily: DailyRecord;
  /** What the player's car wears, per series and SRL GT make (missing: the default look). */
  readonly garage: Readonly<Partial<Record<GarageKey, Loadout>>>;
  /** Name, title and badge (prompt 21 part B). */
  readonly card: PlayerCardChoice;
  /** Today's and this week's challenges, and the ones already paid (part C). */
  readonly challenges: ChallengeState;
  /** Time-trial personal bests and the track-days whose best paid XP (part D). */
  readonly timeTrial: TimeTrialRecords;
}

/** Days remembered for the first-win and once-per-day rules. */
export const DAYS_KEPT = 31;

const SERIES_IDS: readonly SeriesId[] = ["stock", "open", "gt"];

export const EMPTY_SERIES_STATS: SeriesStats = {
  races: 0,
  wins: 0,
  podiums: 0,
  laps: 0,
  distance: 0,
  seconds: 0,
};

export function newProfile(): Profile {
  return {
    version: PROFILE_VERSION,
    xp: 0,
    prestige: 0,
    lifetimeXp: 0,
    stats: {
      ...EMPTY_SERIES_STATS,
      bySeries: { stock: EMPTY_SERIES_STATS, open: EMPTY_SERIES_STATS, gt: EMPTY_SERIES_STATS },
    },
    daily: { day: "", shortRaceXp: 0, firstWinDays: [] },
    garage: {},
    card: DEFAULT_CARD,
    challenges: EMPTY_CHALLENGES,
    timeTrial: EMPTY_TIME_TRIAL_RECORDS,
  };
}

/** Where the profile stands for unlocks (the run's level and the prestige rank). */
export function unlockState(profile: Profile): UnlockState {
  return { level: levelInfo(profile.xp).level, prestige: profile.prestige };
}

/** The loadout of a garage slot, with anything locked or unknown back to the default. */
export function loadoutOf(profile: Profile, key: GarageKey): Loadout {
  return resolveLoadout(profile.garage[key], unlockState(profile));
}

/** Saves a garage slot's loadout (checked: only unlocked items stay). */
export function withLoadout(profile: Profile, key: GarageKey, loadout: Loadout): Profile {
  return {
    ...profile,
    garage: { ...profile.garage, [key]: resolveLoadout(loadout, unlockState(profile)) },
  };
}

/** Saves the player card (checked: a valid name, an unlocked title and badge). */
export function withCard(profile: Profile, card: Partial<PlayerCardChoice>): Profile {
  return { ...profile, card: resolveCard({ ...profile.card, ...card }, unlockState(profile)) };
}

/** A local calendar day as "YYYY-MM-DD" (the client passes its own clock's date). */
export function dayKey(year: number, month: number, date: number): string {
  const two = (n: number) => (n < 10 ? `0${n}` : String(n));
  return `${year}-${two(month)}-${two(date)}`;
}

/** True for a well-formed day key. */
export function isDayKey(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

/** What today allows (first win, short-race room), from the profile's daily record. */
export function dailyState(profile: Profile, day: string) {
  return {
    firstWinAvailable: !profile.daily.firstWinDays.includes(day),
    shortRaceXp: profile.daily.day === day ? profile.daily.shortRaceXp : 0,
  };
}

/** A finished race, for the stats (whatever XP it gave). */
export interface RaceSummary {
  readonly series: SeriesId;
  readonly position: number;
  readonly finished: boolean;
  readonly lapsCompleted: number;
  readonly distance: number;
  readonly seconds: number;
}

function addRace(s: SeriesStats, race: RaceSummary): SeriesStats {
  const won = race.finished && race.position === 1;
  const podium = race.finished && race.position <= 3;
  return {
    races: s.races + 1,
    wins: s.wins + (won ? 1 : 0),
    podiums: s.podiums + (podium ? 1 : 0),
    laps: s.laps + race.lapsCompleted,
    distance: s.distance + race.distance,
    seconds: s.seconds + race.seconds,
  };
}

/** The level-up a change of XP made (levels from `from` to `to`, in the same run). */
export interface LevelChange {
  readonly from: number;
  readonly to: number;
  readonly xpBefore: number;
  readonly xpAfter: number;
}

/** Adds XP to the run (no level past the cap; XP past it is kept as overflow). */
export function addXp(profile: Profile, xp: number): { profile: Profile; change: LevelChange } {
  const gained = max(0, roundXp(xp));
  const xpAfter = profile.xp + gained;
  return {
    profile: { ...profile, xp: xpAfter, lifetimeXp: profile.lifetimeXp + gained },
    change: {
      from: levelInfo(profile.xp).level,
      to: levelInfo(xpAfter).level,
      xpBefore: profile.xp,
      xpAfter,
    },
  };
}

/**
 * Records a race: its stats, its XP (from `raceXp`) and the day's record. `day` is the local
 * day the race ended on.
 */
export function recordRace(
  profile: Profile,
  race: RaceSummary,
  award: RaceXp,
  day: string,
): { profile: Profile; change: LevelChange } {
  const today = dailyState(profile, day);
  const firstWinDays = award.firstWin
    ? [...profile.daily.firstWinDays.filter((d) => d !== day), day].slice(-DAYS_KEPT)
    : profile.daily.firstWinDays;
  const stats: ProfileStats = {
    ...addRace(profile.stats, race),
    bySeries: {
      ...profile.stats.bySeries,
      [race.series]: addRace(profile.stats.bySeries[race.series], race),
    },
  };
  const withRace: Profile = {
    ...profile,
    stats,
    daily: { day, shortRaceXp: today.shortRaceXp + award.shortRaceXp, firstWinDays },
  };
  return addXp(withRace, award.total);
}

/**
 * Prestige (leveling.md): at the cap, the run's XP goes back to 0 (level 1) and the prestige
 * rank goes up by one, up to `LEVEL_CURVE.maxPrestige`. Everything unlocked stays. Returns the
 * profile unchanged when the run cannot prestige.
 */
export function prestige(profile: Profile): Profile {
  if (!canPrestige(profile.xp, profile.prestige)) return profile;
  return { ...profile, xp: 0, prestige: profile.prestige + 1 };
}

/** Today's and this week's challenges for the profile (part C), brought to `day`. */
export function challengesOn(profile: Profile, day: string): ChallengeState {
  return challengesToday(profile.challenges, day);
}

/**
 * Counts a race (or a time-trial session) towards the challenges of `day` and pays each one
 * it completes (once ever: see `recordChallenges`). Returns the XP lines it paid.
 */
export function recordChallengeRace(
  profile: Profile,
  day: string,
  race: ChallengeRace,
): { profile: Profile; lines: readonly XpLine[]; change: LevelChange } {
  const recorded = recordChallenges(profile.challenges, day, race);
  const lines: XpLine[] = recorded.completed.map((c) => ({
    source: c.def.period === "daily" ? "dailyChallenge" : "weeklyChallenge",
    label: `Challenge · ${c.def.text}`,
    xp: c.xp,
  }));
  const xp = lines.reduce((sum, l) => sum + l.xp, 0);
  const added = addXp({ ...profile, challenges: recorded.state }, xp);
  return { profile: added.profile, lines, change: added.change };
}

/**
 * Records a time-trial lap (part D): a new personal best is kept, pays its XP once per track
 * per day, and counts towards the challenges. Returns the XP lines it paid (none for a lap
 * that is not a new best).
 */
export function recordTimeTrial(
  profile: Profile,
  day: string,
  lap: {
    readonly id: string;
    readonly trackId: string;
    readonly series: SeriesId;
    readonly road: boolean;
    readonly steps: number;
    readonly valid: boolean;
  },
): { profile: Profile; newBest: boolean; lines: readonly XpLine[]; change: LevelChange } {
  const recorded = recordTimeTrialLap(profile.timeTrial, lap.id, lap.trackId, lap, day);
  const level = levelInfo(profile.xp).level;
  const unchanged = { from: level, to: level, xpBefore: profile.xp, xpAfter: profile.xp };
  if (!recorded.newBest) return { profile, newBest: false, lines: [], change: unchanged };
  let next: Profile = { ...profile, timeTrial: recorded.records };
  const lines: XpLine[] = recorded.xp ? [recorded.xp] : [];
  const added = addXp(next, recorded.xp?.xp ?? 0);
  next = added.profile;
  const challenge = recordChallengeRace(next, day, {
    mode: "timeTrial",
    series: lap.series,
    road: lap.road,
    difficulty: "easy",
    finished: true,
    position: 1,
    cars: 1,
    clean: true,
    overtakes: 0,
    lapsLed: 0,
    fastestLap: false,
    twoTyreStops: 0,
    distance: 0,
    personalBests: 1,
  });
  lines.push(...challenge.lines);
  return {
    profile: challenge.profile,
    newBest: true,
    lines,
    change: { ...added.change, to: challenge.change.to, xpAfter: challenge.change.xpAfter },
  };
}

// --- Saving and loading ---------------------------------------------------------------

export function serializeProfile(profile: Profile): string {
  return JSON.stringify({ ...profile, version: PROFILE_VERSION });
}

type Json = Record<string, unknown>;

function isObject(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** A whole number ≥ 0 (finite), else the fallback. */
function count(value: unknown, fallback = 0, limit = Number.MAX_SAFE_INTEGER): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? min(floor(value), limit)
    : fallback;
}

/** A number ≥ 0 (finite), else the fallback. */
function amount(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : fallback;
}

function parseSeriesStats(value: unknown): SeriesStats {
  if (!isObject(value)) return EMPTY_SERIES_STATS;
  return {
    races: count(value.races),
    wins: count(value.wins),
    podiums: count(value.podiums),
    laps: count(value.laps),
    distance: amount(value.distance),
    seconds: amount(value.seconds),
  };
}

function parseStats(value: unknown): ProfileStats {
  const base = parseSeriesStats(value);
  const by = isObject(value) && isObject(value.bySeries) ? value.bySeries : {};
  const bySeries = Object.fromEntries(
    SERIES_IDS.map((id) => [id, parseSeriesStats(by[id])]),
  ) as Record<SeriesId, SeriesStats>;
  return { ...base, bySeries };
}

function parseDaily(value: unknown): DailyRecord {
  if (!isObject(value)) return newProfile().daily;
  const days = Array.isArray(value.firstWinDays) ? value.firstWinDays.filter(isDayKey) : [];
  return {
    day: isDayKey(value.day) ? value.day : "",
    shortRaceXp: count(value.shortRaceXp),
    firstWinDays: days.slice(-DAYS_KEPT),
  };
}

function parseGarage(value: unknown, state: UnlockState): Partial<Record<GarageKey, Loadout>> {
  if (!isObject(value)) return {};
  const out: Partial<Record<GarageKey, Loadout>> = {};
  for (const [key, loadout] of Object.entries(value)) {
    if (isGarageKey(key) && isObject(loadout)) out[key] = resolveLoadout(loadout, state);
  }
  return out;
}

/**
 * Migrations from each older version to the next, applied in order to the raw JSON; each
 * format adds its step here (and a test with a save of the older version).
 */
export const PROFILE_MIGRATIONS: Readonly<Record<number, (old: Json) => Json>> = {
  // 1 → 2 (prompt 21 part B): the garage and the player card, both at their defaults.
  1: (old) => ({ ...old, garage: {}, card: { ...DEFAULT_CARD } }),
  // 2 → 3 (prompt 21 part C): no challenges yet (today's are picked at the next start).
  2: (old) => ({ ...old, challenges: EMPTY_CHALLENGES }),
  // 3 → 4 (prompt 21 part D): no personal bests yet.
  3: (old) => ({ ...old, timeTrial: EMPTY_TIME_TRIAL_RECORDS }),
};

/** Brings raw JSON of any known version up to `PROFILE_VERSION`. */
export function migrateProfile(raw: Json): Json {
  let data = raw;
  let version = count(data.version, 1);
  while (version < PROFILE_VERSION) {
    const step = PROFILE_MIGRATIONS[version];
    if (step) data = step(data);
    version++;
    data = { ...data, version };
  }
  return { ...data, version };
}

/** How a load went: a fresh profile, a clean read, or a read that had to fall back. */
export type ProfileLoad = "new" | "ok" | "repaired" | "damaged";

/**
 * Reads a saved profile. Unknown or broken fields fall back to their defaults one by one
 * ("repaired"); text that is not a profile at all gives a new profile ("damaged"), and the
 * caller can then try its backup copy. A save from a newer version is read as far as this
 * version understands it.
 */
export function parseProfile(text: string | null): { profile: Profile; load: ProfileLoad } {
  if (text === null || text === "") return { profile: newProfile(), load: "new" };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { profile: newProfile(), load: "damaged" };
  }
  if (!isObject(raw)) return { profile: newProfile(), load: "damaged" };
  const data = migrateProfile(raw);
  const fresh = newProfile();
  const xp = count(data.xp, -1);
  const prestigeRank = count(data.prestige, -1, LEVEL_CURVE.maxPrestige);
  const lifetime = count(data.lifetimeXp, -1);
  const run = {
    xp: xp < 0 ? fresh.xp : xp,
    prestige: prestigeRank < 0 ? fresh.prestige : prestigeRank,
  };
  const state = { level: levelInfo(run.xp).level, prestige: run.prestige };
  const garage = parseGarage(data.garage, state);
  const card = resolveCard(isObject(data.card) ? data.card : undefined, state);
  const profile: Profile = {
    version: PROFILE_VERSION,
    ...run,
    lifetimeXp: max(max(0, lifetime), max(0, xp)),
    stats: parseStats(data.stats),
    daily: parseDaily(data.daily),
    garage,
    card,
    challenges: parseChallenges(data.challenges),
    timeTrial: parseTimeTrialRecords(data.timeTrial),
  };
  const clean =
    xp >= 0 &&
    prestigeRank >= 0 &&
    lifetime >= 0 &&
    isObject(data.stats) &&
    isObject(data.daily) &&
    JSON.stringify(parseStats(data.stats)) === JSON.stringify(data.stats) &&
    JSON.stringify(parseDaily(data.daily)) === JSON.stringify(data.daily) &&
    JSON.stringify(garage) === JSON.stringify(data.garage) &&
    JSON.stringify(card) === JSON.stringify(data.card) &&
    JSON.stringify(profile.challenges) === JSON.stringify(data.challenges) &&
    JSON.stringify(profile.timeTrial) === JSON.stringify(data.timeTrial);
  return { profile, load: clean ? "ok" : "repaired" };
}
