import { STOCK_CAR } from "../car/stock.js";
import type { CarParams } from "../car/types.js";
import { PROVING_OVAL } from "../track/proving-oval.js";
import { buildTrack } from "../track/track.js";
import type { Track, TrackDef } from "../track/types.js";

/** Lap counts the player can choose from (docs/game-design/game-modes.md). */
export const LAP_COUNT_CHOICES = [3, 5, 10] as const;
export type LapCount = (typeof LAP_COUNT_CHOICES)[number];

// TODO(open-question #6): the default race length per track type is still open (needs
// playtests). 3 laps is a prototype default only; change it here and nowhere else.
export const DEFAULT_LAP_COUNT: LapCount = 3;

/** Everything that defines a race. Plain data, so it can travel to a server later. */
export interface RaceConfig {
  readonly trackId: string;
  readonly laps: LapCount;
  /** Car class id (CarParams.id). */
  readonly carClass: string;
}

/** Tracks a race can be held on, by id. */
export const TRACKS: Readonly<Record<string, TrackDef>> = {
  [PROVING_OVAL.id]: PROVING_OVAL,
};

/** Car classes a race can use, by id. */
export const CAR_CLASSES: Readonly<Record<string, CarParams>> = {
  [STOCK_CAR.id]: STOCK_CAR,
};

export const DEFAULT_RACE_CONFIG: RaceConfig = {
  trackId: PROVING_OVAL.id,
  laps: DEFAULT_LAP_COUNT,
  carClass: STOCK_CAR.id,
};

export function isLapCount(value: unknown): value is LapCount {
  return (LAP_COUNT_CHOICES as readonly unknown[]).includes(value);
}

/** Looks up the track and car class of a config; throws if either is unknown. */
export function resolveRaceConfig(config: RaceConfig): {
  readonly track: Track;
  readonly params: CarParams;
} {
  const trackDef = TRACKS[config.trackId];
  const params = CAR_CLASSES[config.carClass];
  if (trackDef === undefined) throw new Error(`Unknown track: ${config.trackId}`);
  if (params === undefined) throw new Error(`Unknown car class: ${config.carClass}`);
  if (!isLapCount(config.laps)) throw new Error(`Unsupported lap count: ${config.laps}`);
  return { track: buildTrack(trackDef), params };
}
