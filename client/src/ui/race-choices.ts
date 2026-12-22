/**
 * What the player picks on the way into a race, and saving it between visits (prompt 08; the
 * series since prompt 10). Saving is optional: anything missing, unreadable or no longer
 * valid (a track removed, a track that does not host the series, a lap count that track does
 * not offer) falls back to the defaults, value by value.
 */
import {
  AI_DIFFICULTIES,
  type AiDifficulty,
  DEFAULT_AI_DIFFICULTY,
  DEFAULT_OPPONENT_COUNT,
  DEFAULT_PLAYER_MAKE,
  DEFAULT_RACE_CONFIG,
  DEFAULT_TYRE_WEAR_CHOICE,
  defaultLapCount,
  GT_MAKE_IDS,
  type GtMakeId,
  hostsCarClass,
  isLapCount,
  type LapCount,
  OPPONENT_COUNT_CHOICES,
  type OpponentCount,
  SERIES,
  type SeriesId,
  TRACK_DATA,
  TRACK_LIST,
  TYRE_WEAR_CHOICE_IDS,
  type TyreWearChoice,
} from "@game/shared";
import { QUALITY_CHOICES, type Quality } from "../render/quality.js";

export interface RaceChoices {
  /** The series (its car class has the same id): picks the car and the tracks on offer. */
  readonly series: SeriesId;
  /** SRL GT (prompt 17): the player's make (kept while another series is chosen). */
  readonly make: GtMakeId;
  readonly trackId: string;
  readonly laps: LapCount;
  readonly opponents: OpponentCount;
  readonly difficulty: AiDifficulty;
  /** Tyre wear: Normal (1×) or High (3×) (prompt 15). */
  readonly tyreWear: TyreWearChoice;
  /** Graphics preset (visual only). */
  readonly quality: Quality;
}

/** Key/value storage (the platform's; may be a no-op). */
export interface ChoiceStore {
  get(key: string): string | null;
  set(key: string, value: string): void;
}

/** Storage key. Neutral on purpose: never the game's name. */
export const CHOICES_KEY = "race-choices.v1";

/** The tracks that host `series`, in the game's track order. */
export function tracksFor(series: SeriesId): readonly string[] {
  return TRACK_LIST.map((d) => d.def.id).filter((id) => hostsCarClass(id, series));
}

/**
 * Every series with at least one track, in the order the series page shows them (a series
 * whose tracks are not in the game yet is not offered).
 */
export const SERIES_CHOICES = (Object.keys(SERIES) as SeriesId[]).filter(
  (s) => tracksFor(s).length > 0,
);

export function defaultChoices(quality: Quality): RaceChoices {
  const trackId = DEFAULT_RACE_CONFIG.trackId;
  return {
    series: "stock",
    make: DEFAULT_PLAYER_MAKE,
    trackId,
    laps: defaultLapCount(trackId),
    opponents: DEFAULT_OPPONENT_COUNT,
    difficulty: DEFAULT_AI_DIFFICULTY,
    tyreWear: DEFAULT_TYRE_WEAR_CHOICE,
    quality,
  };
}

/** The same choices on another track: its lap choices replace the old track's. */
export function withTrack(choices: RaceChoices, trackId: string): RaceChoices {
  if (choices.trackId === trackId) return choices;
  return { ...choices, trackId, laps: defaultLapCount(trackId, choices.series) };
}

/**
 * The same choices in another series: the track stays if it hosts that series (with that
 * series' lap choices), else the series' first track.
 */
export function withSeries(choices: RaceChoices, series: SeriesId): RaceChoices {
  if (choices.series === series) return choices;
  const trackId = hostsCarClass(choices.trackId, series)
    ? choices.trackId
    : (tracksFor(series)[0] ?? DEFAULT_RACE_CONFIG.trackId);
  return { ...choices, series, trackId, laps: defaultLapCount(trackId, series) };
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
  const series = oneOf(SERIES_CHOICES, r.series, fallback.series);
  const seriesFallback = withSeries(fallback, series);
  const trackId =
    typeof r.trackId === "string" &&
    TRACK_DATA[r.trackId] !== undefined &&
    hostsCarClass(r.trackId, series)
      ? r.trackId
      : seriesFallback.trackId;
  const laps =
    typeof r.laps === "number" && isLapCount(r.laps, trackId, series)
      ? r.laps
      : trackId === seriesFallback.trackId
        ? seriesFallback.laps
        : defaultLapCount(trackId, series);
  return {
    series,
    make: oneOf(GT_MAKE_IDS, r.make, fallback.make),
    trackId,
    laps,
    opponents: oneOf(OPPONENT_COUNT_CHOICES, r.opponents, fallback.opponents),
    difficulty: oneOf(AI_DIFFICULTIES, r.difficulty, fallback.difficulty),
    tyreWear: oneOf(TYRE_WEAR_CHOICE_IDS, r.tyreWear, fallback.tyreWear),
    quality: oneOf(QUALITY_CHOICES, r.quality, fallback.quality),
  };
}

export function loadChoices(
  store: ChoiceStore,
  fallback: RaceChoices,
  key: string = CHOICES_KEY,
): RaceChoices {
  try {
    return parseChoices(store.get(key), fallback);
  } catch {
    return fallback;
  }
}

/** The time trial's own choices (prompt 22), so "Race again" stays the last race. */
export const TIME_TRIAL_CHOICES_KEY = "time-trial-choices.v1";

/**
 * The last race driven, for "Race again" (prompt 22); undefined for a player who has not raced
 * yet. Choices saved by an older version of the game count as a race.
 */
export function lastRace(store: ChoiceStore, fallback: RaceChoices): RaceChoices | undefined {
  try {
    const text = store.get(CHOICES_KEY);
    const raw: unknown = text === null ? undefined : JSON.parse(text);
    if (typeof raw !== "object" || raw === null) return undefined;
    return "raced" in raw && raw.raced === false ? undefined : parseChoices(text, fallback);
  } catch {
    return undefined;
  }
}

/** Saves the choices; `raced: false` marks ones saved before any race (a graphics preset). */
export function saveChoices(
  store: ChoiceStore,
  choices: RaceChoices,
  options: { raced?: boolean; key?: string } = {},
): void {
  try {
    const { raced = true, key = CHOICES_KEY } = options;
    store.set(key, JSON.stringify(raced ? choices : { ...choices, raced }));
  } catch {
    // Storage full or blocked: the choices simply are not remembered.
  }
}
