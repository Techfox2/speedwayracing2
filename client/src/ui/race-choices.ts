/**
 * What the player picks on the start screen, and saving it between visits (prompt 08).
 * Saving is optional: anything missing, unreadable or no longer valid (a track removed, a
 * lap count that track does not offer) falls back to the defaults, value by value.
 */
import {
  AI_DIFFICULTIES,
  type AiDifficulty,
  DEFAULT_AI_DIFFICULTY,
  DEFAULT_OPPONENT_COUNT,
  DEFAULT_RACE_CONFIG,
  defaultLapCount,
  isLapCount,
  type LapCount,
  OPPONENT_COUNT_CHOICES,
  type OpponentCount,
  TRACK_DATA,
} from "@game/shared";
import { QUALITY_CHOICES, type Quality } from "../render/quality.js";

export interface RaceChoices {
  readonly trackId: string;
  readonly laps: LapCount;
  readonly opponents: OpponentCount;
  readonly difficulty: AiDifficulty;
  /** Graphics preset (visual only). */
  readonly quality: Quality;
}

/** Key/value storage (the platform's; may be a no-op). */
export interface ChoiceStore {
  get(key: string): string | null;
  set(key: string, value: string): void;
}

/** Storage key. Neutral on purpose: never the game's working title. */
export const CHOICES_KEY = "race-choices.v1";

export function defaultChoices(quality: Quality): RaceChoices {
  const trackId = DEFAULT_RACE_CONFIG.trackId;
  return {
    trackId,
    laps: defaultLapCount(trackId),
    opponents: DEFAULT_OPPONENT_COUNT,
    difficulty: DEFAULT_AI_DIFFICULTY,
    quality,
  };
}

/** The same choices on another track: its lap choices replace the old track's. */
export function withTrack(choices: RaceChoices, trackId: string): RaceChoices {
  if (choices.trackId === trackId) return choices;
  return { ...choices, trackId, laps: defaultLapCount(trackId) };
}

function oneOf<T>(values: readonly T[], value: unknown, fallback: T): T {
  return values.includes(value as T) ? (value as T) : fallback;
}

/** Reads saved choices; every invalid or missing value takes the fallback's. */
export function parseChoices(text: string | null, fallback: RaceChoices): RaceChoices {
  if (text === null) return fallback;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return fallback;
  }
  if (typeof raw !== "object" || raw === null) return fallback;
  const r = raw as Record<string, unknown>;
  const trackId =
    typeof r.trackId === "string" && TRACK_DATA[r.trackId] !== undefined
      ? r.trackId
      : fallback.trackId;
  const laps =
    typeof r.laps === "number" && isLapCount(r.laps, trackId)
      ? r.laps
      : trackId === fallback.trackId
        ? fallback.laps
        : defaultLapCount(trackId);
  return {
    trackId,
    laps,
    opponents: oneOf(OPPONENT_COUNT_CHOICES, r.opponents, fallback.opponents),
    difficulty: oneOf(AI_DIFFICULTIES, r.difficulty, fallback.difficulty),
    quality: oneOf(QUALITY_CHOICES, r.quality, fallback.quality),
  };
}

export function loadChoices(store: ChoiceStore, fallback: RaceChoices): RaceChoices {
  try {
    return parseChoices(store.get(CHOICES_KEY), fallback);
  } catch {
    return fallback;
  }
}

export function saveChoices(store: ChoiceStore, choices: RaceChoices): void {
  try {
    store.set(CHOICES_KEY, JSON.stringify(choices));
  } catch {
    // Storage full or blocked: the choices simply are not remembered.
  }
}
