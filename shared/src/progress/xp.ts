/**
 * XP and levels (prompt 21 part A, docs/systems/leveling.md). Pure rules, so a server can
 * recompute every award later from a validated race result (CLAUDE.md: never trust the client
 * for XP). Level measures time and effort only: nothing here reads or feeds a rating, and no
 * XP, level or prestige value ever reaches the physics, the AI or matchmaking.
 *
 * Every number is in `XP_RULES`, the one table the docs copy.
 */
import type { AiDifficulty } from "../ai/skill.js";
import { floor, max, min } from "../math/index.js";

/** Every XP number in one place (leveling.md, "XP table"). */
export const XP_RULES = {
  /** Finishing: XP per minute raced (from "go" to the flag). */
  finishPerMinute: 50,
  /** Minutes of a race that earn finishing XP; a longer race earns no more. */
  finishMinutesCap: 12,
  /**
   * A race this long (minutes) earns the full position, clean, racecraft and fastest-lap XP;
   * a shorter one earns that share of it, so short races cannot be farmed.
   */
  fullLengthMinutes: 4,
  /** Finishing position: the winner gets this, last place 0, linear in between. */
  positionMax: 150,
  /** A clean race: no contact with another car and no track-limit warning. */
  clean: 25,
  /** Each car overtaken (each car counts once per race) and each lap led at the line. */
  overtake: 5,
  lapLed: 5,
  /** Overtakes and laps led together never give more than this. */
  racecraftCap: 50,
  /** The fastest lap of the race (valid laps of every car). */
  fastestLap: 25,
  /** A championship round completed (finished, not retired). */
  championshipRound: 50,
  /** End of a championship season by final position: 1st, 2nd, 3rd. */
  seasonPodium: [1000, 750, 500] as readonly number[],
  /** End of a season in any other position. */
  seasonComplete: 250,
  /** A new time-trial personal best (part D): once per track per day. */
  personalBest: 50,
  /** The first race win of the (local) day. */
  firstWinOfDay: 300,
  /** Challenges (part C). */
  dailyChallenge: 400,
  weeklyChallenge: 1500,
  /** AI difficulty multiplier on the race sources (not on bonuses). */
  difficulty: { easy: 1, medium: 1.1 } as Readonly<Record<AiDifficulty, number>>,
  /** No race XP unless the player completed at least this share of the race's laps. */
  minLapShare: 0.5,
  /** A race shorter than this (minutes) is "very short" for the daily soft cap. */
  shortRaceMinutes: 2,
  /** XP per local day from very short races before the soft cap. */
  shortRaceDailyCap: 2000,
  /** Share of the race XP a very short race gives above the soft cap. */
  shortRaceOverCap: 0.5,
} as const;

/** The level curve (leveling.md, "XP curve"): rising, then flat. */
export const LEVEL_CURVE = {
  first: 1000,
  step: 150,
  flat: 5000,
  cap: 50,
  maxPrestige: 10,
} as const;

/** XP needed to go from `level` to `level + 1` (0 at the cap). */
export function xpToNext(level: number): number {
  if (level >= LEVEL_CURVE.cap) return 0;
  return min(LEVEL_CURVE.first + LEVEL_CURVE.step * (level - 1), LEVEL_CURVE.flat);
}

/** Total XP from level 1 to reach `level`. */
export function xpForLevel(level: number): number {
  let total = 0;
  for (let l = 1; l < min(level, LEVEL_CURVE.cap); l++) total += xpToNext(l);
  return total;
}

/** XP from level 1 to the cap (189,650 with the curve above). */
export const XP_TO_CAP = xpForLevel(LEVEL_CURVE.cap);

export interface LevelInfo {
  /** 1..cap. */
  readonly level: number;
  /** XP into the current level (at the cap: XP past the cap). */
  readonly into: number;
  /** XP the current level needs (0 at the cap). */
  readonly needed: number;
  /** 0..1 of the way to the next level (1 at the cap). */
  readonly fraction: number;
  readonly atCap: boolean;
}

/** The level of a run's XP (the XP earned since the last prestige). */
export function levelInfo(xp: number): LevelInfo {
  let level = 1;
  let rest = max(0, floor(xp));
  while (level < LEVEL_CURVE.cap && rest >= xpToNext(level)) {
    rest -= xpToNext(level);
    level++;
  }
  const needed = xpToNext(level);
  const atCap = level >= LEVEL_CURVE.cap;
  return { level, into: rest, needed, fraction: atCap ? 1 : rest / needed, atCap };
}

/** True when a run can prestige: at the cap and below the highest prestige rank. */
export function canPrestige(xp: number, prestige: number): boolean {
  return levelInfo(xp).atCap && prestige < LEVEL_CURVE.maxPrestige;
}

/** Rounds XP to a whole number (halves up). */
export function roundXp(value: number): number {
  return floor(value + 0.5);
}

// --- Race XP ----------------------------------------------------------------------------

export type XpSource =
  | "finish"
  | "position"
  | "clean"
  | "racecraft"
  | "fastestLap"
  | "difficulty"
  | "shortRaceCap"
  | "firstWin"
  | "championshipRound"
  | "season"
  | "personalBest"
  | "dailyChallenge"
  | "weeklyChallenge";

/** One line of an XP breakdown. */
export interface XpLine {
  readonly source: XpSource;
  /** Short label for the results screen ("Finished · 3.2 min"). */
  readonly label: string;
  readonly xp: number;
}

/** What a finished race gives XP for (built from the race's results and tally). */
export interface RaceXpInput {
  readonly difficulty: AiDifficulty;
  /** Cars in the race, the player included. */
  readonly cars: number;
  /** The player's finishing position, 1 = won. */
  readonly position: number;
  /** Took the flag (false: DNF, retired or left). */
  readonly finished: boolean;
  readonly lapsCompleted: number;
  readonly raceLaps: number;
  /** The player's race time from "go" to the flag, s (penalties excluded). */
  readonly raceSeconds: number;
  /** Contacts with other cars and track-limit warnings in the race. */
  readonly contacts: number;
  readonly trackLimitWarnings: number;
  readonly overtakes: number;
  readonly lapsLed: number;
  /** The player set the race's fastest valid lap. */
  readonly fastestLap: boolean;
  /** A championship round (gives `championshipRound` on top). */
  readonly championshipRound?: boolean;
}

/** What the day so far allows (from the profile's daily record). */
export interface DailyXpState {
  /** The first win of today has not been rewarded yet. */
  readonly firstWinAvailable: boolean;
  /** XP already earned today from very short races. */
  readonly shortRaceXp: number;
}

export interface RaceXp {
  readonly lines: readonly XpLine[];
  readonly total: number;
  /** The race was very short (counts towards the daily soft cap). */
  readonly shortRace: boolean;
  /** The race XP that counts towards the soft cap (before bonuses). */
  readonly shortRaceXp: number;
  /** The first win of the day was rewarded. */
  readonly firstWin: boolean;
  /** Why the race gave nothing, if it gave nothing. */
  readonly none?: "dnf" | "notMoved";
}

const DIFFICULTY_NAMES: Readonly<Record<AiDifficulty, string>> = {
  easy: "Easy",
  medium: "Medium",
};

/** The share of the full position/clean/racecraft/fastest-lap XP a race this long earns. */
export function lengthFactor(minutes: number): number {
  return min(1, max(0, minutes / XP_RULES.fullLengthMinutes));
}

function minutesLabel(minutes: number): string {
  return `${floor(minutes * 10 + 0.5) / 10} min`;
}

/**
 * The XP of one race (quick race or championship round). A DNF or a retired race gives
 * nothing; so does a race where the player completed fewer than half its laps (the car
 * barely moved). Race sources scale with the race's length and the AI difficulty; the
 * first win of the day and the championship round bonus do not.
 */
export function raceXp(input: RaceXpInput, daily: DailyXpState): RaceXp {
  const empty = (none: "dnf" | "notMoved"): RaceXp => ({
    lines: [],
    total: 0,
    shortRace: false,
    shortRaceXp: 0,
    firstWin: false,
    none,
  });
  if (!input.finished) return empty("dnf");
  if (input.lapsCompleted < input.raceLaps * XP_RULES.minLapShare || input.raceSeconds <= 0)
    return empty("notMoved");

  const minutes = input.raceSeconds / 60;
  const factor = lengthFactor(minutes);
  const lines: XpLine[] = [];
  const add = (source: XpSource, label: string, xp: number) => {
    const rounded = roundXp(xp);
    if (rounded !== 0) lines.push({ source, label, xp: rounded });
  };

  add(
    "finish",
    `Finished · ${minutesLabel(minutes)}`,
    XP_RULES.finishPerMinute * min(minutes, XP_RULES.finishMinutesCap),
  );
  const beaten = max(0, input.cars - input.position);
  const share = input.cars > 1 ? beaten / (input.cars - 1) : 0;
  add("position", `P${input.position} of ${input.cars}`, XP_RULES.positionMax * share * factor);
  if (input.contacts === 0 && input.trackLimitWarnings === 0)
    add("clean", "Clean race", XP_RULES.clean * factor);
  const racecraft = min(
    XP_RULES.racecraftCap,
    input.overtakes * XP_RULES.overtake + input.lapsLed * XP_RULES.lapLed,
  );
  if (racecraft > 0)
    add(
      "racecraft",
      `Overtakes ${input.overtakes} · laps led ${input.lapsLed}`,
      racecraft * factor,
    );
  if (input.fastestLap) add("fastestLap", "Fastest lap", XP_RULES.fastestLap * factor);

  const base = lines.reduce((sum, l) => sum + l.xp, 0);
  const multiplier = XP_RULES.difficulty[input.difficulty] ?? 1;
  if (multiplier !== 1)
    add(
      "difficulty",
      `${DIFFICULTY_NAMES[input.difficulty]} AI · +${roundXp((multiplier - 1) * 100)}%`,
      base * (multiplier - 1),
    );
  let raceTotal = lines.reduce((sum, l) => sum + l.xp, 0);

  // The daily soft cap on very short races: past it, a very short race gives a share.
  const shortRace = minutes < XP_RULES.shortRaceMinutes;
  if (shortRace) {
    const room = max(0, XP_RULES.shortRaceDailyCap - daily.shortRaceXp);
    const over = max(0, raceTotal - room);
    const cut = roundXp(over * (1 - XP_RULES.shortRaceOverCap));
    if (cut > 0) {
      lines.push({ source: "shortRaceCap", label: "Short races today", xp: -cut });
      raceTotal -= cut;
    }
  }

  const firstWin = input.position === 1 && daily.firstWinAvailable;
  if (firstWin) add("firstWin", "First win of the day", XP_RULES.firstWinOfDay);
  if (input.championshipRound)
    add("championshipRound", "Championship round", XP_RULES.championshipRound);
  return {
    lines,
    total: lines.reduce((sum, l) => sum + l.xp, 0),
    shortRace,
    shortRaceXp: shortRace ? raceTotal : 0,
    firstWin,
  };
}

/** The season-end bonus by the player's final position (1 = champion). */
export function seasonEndXp(position: number): XpLine {
  const podium = XP_RULES.seasonPodium[position - 1];
  if (podium !== undefined) {
    const names = ["Champion", "Season 2nd", "Season 3rd"];
    return { source: "season", label: names[position - 1] ?? "Season", xp: podium };
  }
  return { source: "season", label: `Season complete · P${position}`, xp: XP_RULES.seasonComplete };
}
