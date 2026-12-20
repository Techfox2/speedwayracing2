/**
 * Daily and weekly challenges (prompt 21 part C, docs/systems/leveling.md "Challenges"):
 * three a day and three a week, chosen from a pool by the date alone (the local calendar
 * day, and the Monday that starts the week), so every player gets the same ones and a server
 * can pick them the same way later. Progress counts from what each race did; a challenge pays
 * its XP once (`awarded` keeps the paid ones), so a system clock set back to a day already
 * rewarded never pays again. Every challenge can be done with what is in the game against
 * Easy AI. Pure rules: the client passes the day and the race's facts.
 */

import { nextRandom } from "../ai/random.js";
import type { AiDifficulty } from "../ai/skill.js";
import type { SeriesId } from "../league.js";
import { floor, imul, max, min } from "../math/index.js";
import type { RaceSummary } from "./profile.js";
import { type RaceXpInput, XP_RULES } from "./xp.js";

export type ChallengePeriod = "daily" | "weekly";

/** What a race (or a time-trial session) did, for the challenges. */
export interface ChallengeRace {
  readonly mode: "quick" | "championship" | "timeTrial";
  readonly series: SeriesId;
  /** A road course (else an oval). */
  readonly road: boolean;
  readonly difficulty: AiDifficulty;
  readonly finished: boolean;
  readonly position: number;
  /** Cars in the race (1 in a time trial). */
  readonly cars: number;
  /** No contact with a car and no track-limit warning. */
  readonly clean: boolean;
  readonly overtakes: number;
  readonly lapsLed: number;
  /** The player set the race's fastest lap. */
  readonly fastestLap: boolean;
  /** Pit stops for right-side (two-tyre) service. */
  readonly twoTyreStops: number;
  /** Metres driven. */
  readonly distance: number;
  /** New time-trial personal bests set (part D). */
  readonly personalBests: number;
}

/** A race's challenge facts, from its XP input and stats summary (`playerRace`). */
export function challengeRace(
  input: RaceXpInput,
  summary: RaceSummary,
  facts: {
    readonly mode: ChallengeRace["mode"];
    readonly road: boolean;
    readonly twoTyreStops: number;
    readonly personalBests?: number;
  },
): ChallengeRace {
  return {
    mode: facts.mode,
    series: summary.series,
    road: facts.road,
    difficulty: input.difficulty,
    finished: input.finished,
    position: input.position,
    cars: input.cars,
    clean: input.contacts === 0 && input.trackLimitWarnings === 0,
    overtakes: input.overtakes,
    lapsLed: input.lapsLed,
    fastestLap: input.fastestLap,
    twoTyreStops: facts.twoTyreStops,
    distance: summary.distance,
    personalBests: facts.personalBests ?? 0,
  };
}

export interface ChallengeDef {
  readonly id: string;
  readonly period: ChallengePeriod;
  /** What to do, as shown on the Challenges panel. */
  readonly text: string;
  /** Progress needed. */
  readonly target: number;
  /** Shown after the numbers ("12 / 20 km"); none for counts. */
  readonly unit?: string;
  /** How much a race adds. */
  readonly amount: (race: ChallengeRace) => number;
}

/** A race against other cars (not a time trial) that the player finished. */
function raced(r: ChallengeRace): boolean {
  return r.mode !== "timeTrial" && r.finished && r.cars > 1;
}

/** Distance in tenths of a kilometre, as kilometres (12.3). */
function km(r: ChallengeRace): number {
  return r.mode === "timeTrial" ? 0 : floor(r.distance / 100) / 10;
}

const one = (ok: boolean) => (ok ? 1 : 0);

function def(
  period: ChallengePeriod,
  id: string,
  text: string,
  target: number,
  amount: (race: ChallengeRace) => number,
  unit?: string,
): ChallengeDef {
  return unit === undefined
    ? { id, period, text, target, amount }
    : { id, period, text, target, amount, unit };
}

/** The pool (ids are stable: saves keep them). */
export const CHALLENGES: readonly ChallengeDef[] = [
  // Daily.
  def("daily", "d-finish-3", "Finish 3 races", 3, (r) => one(raced(r))),
  def("daily", "d-road-top5", "Finish in the top 5 on a road course", 1, (r) =>
    one(raced(r) && r.road && r.position <= 5 && r.cars > 5),
  ),
  def("daily", "d-oval-podium", "Finish on the podium on an oval", 1, (r) =>
    one(raced(r) && !r.road && r.position <= 3 && r.cars > 3),
  ),
  def("daily", "d-overtakes-5", "Make 5 overtakes in one race", 1, (r) =>
    one(r.mode !== "timeTrial" && r.overtakes >= 5),
  ),
  def("daily", "d-clean", "Finish a clean race: no contact, no track-limit warning", 1, (r) =>
    one(raced(r) && r.clean),
  ),
  def("daily", "d-two-tyre", "Make a two-tyre pit stop on an oval", 1, (r) =>
    one(r.twoTyreStops > 0),
  ),
  def("daily", "d-lead-lap", "Lead a lap", 1, (r) => one(r.mode !== "timeTrial" && r.lapsLed > 0)),
  def("daily", "d-fastest-lap", "Set the fastest lap of a race", 1, (r) =>
    one(raced(r) && r.fastestLap),
  ),
  def("daily", "d-stock", "Finish a race in SRL Stock", 1, (r) =>
    one(raced(r) && r.series === "stock"),
  ),
  def("daily", "d-open", "Finish a race in SRL Open", 1, (r) =>
    one(raced(r) && r.series === "open"),
  ),
  def("daily", "d-gt", "Finish a race in SRL GT", 1, (r) => one(raced(r) && r.series === "gt")),
  def("daily", "d-champ", "Finish a championship round", 1, (r) =>
    one(raced(r) && r.mode === "championship"),
  ),
  def("daily", "d-distance-20", "Drive 20 km in races", 20, km, "km"),
  def("daily", "d-tt-pb", "Set a time-trial personal best", 1, (r) => one(r.personalBests > 0)),
  // Weekly.
  def("weekly", "w-finish-10", "Finish 10 races", 10, (r) => one(raced(r))),
  def("weekly", "w-distance-150", "Drive 150 km in races", 150, km, "km"),
  def("weekly", "w-overtakes-30", "Make 30 overtakes", 30, (r) =>
    r.mode === "timeTrial" ? 0 : r.overtakes,
  ),
  def("weekly", "w-wins-3", "Win 3 races", 3, (r) => one(raced(r) && r.position === 1)),
  def("weekly", "w-champ-win", "Win a championship round", 1, (r) =>
    one(raced(r) && r.mode === "championship" && r.position === 1),
  ),
  def("weekly", "w-laps-led-20", "Lead 20 laps", 20, (r) =>
    r.mode === "timeTrial" ? 0 : r.lapsLed,
  ),
  def("weekly", "w-clean-5", "Finish 5 clean races", 5, (r) => one(raced(r) && r.clean)),
  def("weekly", "w-road-5", "Finish 5 races on road courses", 5, (r) => one(raced(r) && r.road)),
  def("weekly", "w-podiums-5", "Finish on the podium 5 times", 5, (r) =>
    one(raced(r) && r.position <= 3 && r.cars > 3),
  ),
  def("weekly", "w-tt-pbs-3", "Set 3 time-trial personal bests", 3, (r) => r.personalBests),
];

/** Challenges of each period at a time. */
export const CHALLENGES_PER_PERIOD = 3;

/** XP for completing a challenge (leveling.md). */
export function challengeXp(period: ChallengePeriod): number {
  return period === "daily" ? XP_RULES.dailyChallenge : XP_RULES.weeklyChallenge;
}

// --- Dates (pure integer arithmetic, no Date: the same on every machine) ----------------

/** Days since 1970-01-01 of a civil date (proleptic Gregorian). */
export function dayNumber(year: number, month: number, day: number): number {
  const y = month <= 2 ? year - 1 : year;
  const era = floor(y / 400);
  const yoe = y - era * 400;
  const mp = (month + 9) % 12;
  const doy = floor((153 * mp + 2) / 5) + day - 1;
  const doe = yoe * 365 + floor(yoe / 4) - floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

/** The civil date of a day number (inverse of `dayNumber`). */
export function civilDate(days: number): { year: number; month: number; day: number } {
  const z = days + 719468;
  const era = floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = floor((doe - floor(doe / 1460) + floor(doe / 36524) - floor(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + floor(yoe / 4) - floor(yoe / 100));
  const mp = floor((5 * doy + 2) / 153);
  const day = doy - floor((153 * mp + 2) / 5) + 1;
  const month = mp < 10 ? mp + 3 : mp - 9;
  return { year: yoe + era * 400 + (month <= 2 ? 1 : 0), month, day };
}

function two(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

function keyOf(days: number): string {
  const { year, month, day } = civilDate(days);
  return `${year}-${two(month)}-${two(day)}`;
}

/** The day number of a "YYYY-MM-DD" key (undefined if it is not one). */
export function parseDayKey(key: string): number | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!m) return undefined;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return undefined;
  const n = dayNumber(year, month, day);
  // Reject dates that do not exist (31 February).
  return keyOf(n) === key ? n : undefined;
}

/** The week a day belongs to, as the key of its Monday (weeks start on Monday). */
export function weekKey(day: string): string {
  const n = parseDayKey(day);
  if (n === undefined) return "";
  // 1970-01-01 was a Thursday: (n + 3) mod 7 is 0 on Mondays.
  const weekday = (((n + 3) % 7) + 7) % 7;
  return keyOf(n - weekday);
}

// --- Choosing --------------------------------------------------------------------------

/** A 32-bit hash of a string (FNV-1a). */
function hashString(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * The challenges of a period: three from its pool, picked by a generator seeded with the
 * period key ("daily:2026-12-19", "weekly:2026-12-14"), in pool order.
 */
export function challengesFor(period: ChallengePeriod, key: string): readonly ChallengeDef[] {
  const pool = CHALLENGES.filter((c) => c.period === period);
  let state = hashString(`${period}:${key}`);
  const picked = new Set<number>();
  while (picked.size < min(CHALLENGES_PER_PERIOD, pool.length)) {
    const r = nextRandom(state);
    state = r.state;
    picked.add(floor(r.value * pool.length));
  }
  return pool.filter((_, i) => picked.has(i));
}

// --- Progress --------------------------------------------------------------------------

export interface ChallengeProgress {
  readonly id: string;
  readonly progress: number;
  readonly done: boolean;
}

export interface ChallengeState {
  /** The day the daily progress belongs to. */
  readonly day: string;
  readonly daily: readonly ChallengeProgress[];
  /** The Monday the weekly progress belongs to. */
  readonly week: string;
  readonly weekly: readonly ChallengeProgress[];
  /** Challenges already paid, as "daily:2026-12-19:d-lead-lap" (the latest `AWARDS_KEPT`). */
  readonly awarded: readonly string[];
}

/** Paid challenges remembered: well over a month of dailies and ten weeks of weeklies. */
export const AWARDS_KEPT = 150;

export const EMPTY_CHALLENGES: ChallengeState = {
  day: "",
  daily: [],
  week: "",
  weekly: [],
  awarded: [],
};

function awardKey(period: ChallengePeriod, key: string, id: string): string {
  return `${period}:${key}:${id}`;
}

function fresh(
  period: ChallengePeriod,
  key: string,
  awarded: readonly string[],
): ChallengeProgress[] {
  return challengesFor(period, key).map((c) => {
    const done = awarded.includes(awardKey(period, key, c.id));
    return { id: c.id, progress: done ? c.target : 0, done };
  });
}

/**
 * The state for `today`: a new day starts new dailies, a new week new weeklies (a day or
 * week already paid shows its challenges done, even after the clock was set back).
 */
export function challengesToday(state: ChallengeState, today: string): ChallengeState {
  const week = weekKey(today);
  const sameDay = state.day === today && state.daily.length > 0;
  const sameWeek = state.week === week && state.weekly.length > 0;
  if (sameDay && sameWeek) return state;
  return {
    ...state,
    day: today,
    daily: sameDay ? state.daily : fresh("daily", today, state.awarded),
    week,
    weekly: sameWeek ? state.weekly : fresh("weekly", week, state.awarded),
  };
}

/** A challenge completed by a race, and its XP. */
export interface CompletedChallenge {
  readonly def: ChallengeDef;
  readonly xp: number;
}

/**
 * Counts a race towards today's challenges. Returns the new state and the challenges it
 * completed (each paid once: a challenge already in `awarded` never pays again).
 */
export function recordChallenges(
  state: ChallengeState,
  today: string,
  race: ChallengeRace,
): { state: ChallengeState; completed: readonly CompletedChallenge[] } {
  const current = challengesToday(state, today);
  const completed: CompletedChallenge[] = [];
  let awarded = current.awarded;
  const update = (period: ChallengePeriod, key: string, list: readonly ChallengeProgress[]) =>
    list.map((p) => {
      const c = CHALLENGES.find((d) => d.id === p.id);
      if (!c || p.done) return p;
      const progress = min(c.target, p.progress + c.amount(race));
      if (progress < c.target) return { ...p, progress };
      const k = awardKey(period, key, c.id);
      if (!awarded.includes(k)) {
        awarded = [...awarded, k].slice(-AWARDS_KEPT);
        completed.push({ def: c, xp: challengeXp(period) });
      }
      return { ...p, progress, done: true };
    });
  const daily = update("daily", current.day, current.daily);
  const weekly = update("weekly", current.week, current.weekly);
  return { state: { ...current, daily, weekly, awarded }, completed };
}

/** The pool entry of a progress line (undefined for an id the pool no longer has). */
export function challengeDef(id: string): ChallengeDef | undefined {
  return CHALLENGES.find((c) => c.id === id);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseProgress(value: unknown, period: ChallengePeriod): ChallengeProgress[] {
  if (!Array.isArray(value)) return [];
  const out: ChallengeProgress[] = [];
  for (const item of value) {
    if (!isRecord(item) || typeof item.id !== "string") continue;
    const c = challengeDef(item.id);
    if (c === undefined || c.period !== period) continue;
    const raw =
      typeof item.progress === "number" && Number.isFinite(item.progress) ? item.progress : 0;
    const progress = min(c.target, max(0, raw));
    out.push({ id: c.id, progress, done: item.done === true });
  }
  return out.slice(0, CHALLENGES_PER_PERIOD);
}

/** Reads saved challenge progress (the profile's `challenges`), repairing what is broken. */
export function parseChallenges(value: unknown): ChallengeState {
  if (!isRecord(value)) return EMPTY_CHALLENGES;
  const day =
    typeof value.day === "string" && parseDayKey(value.day) !== undefined ? value.day : "";
  const week =
    typeof value.week === "string" && parseDayKey(value.week) !== undefined ? value.week : "";
  const awarded = Array.isArray(value.awarded)
    ? value.awarded.filter((a): a is string => typeof a === "string").slice(-AWARDS_KEPT)
    : [];
  return {
    day,
    daily: day === "" ? [] : parseProgress(value.daily, "daily"),
    week,
    weekly: week === "" ? [] : parseProgress(value.weekly, "weekly"),
    awarded,
  };
}
