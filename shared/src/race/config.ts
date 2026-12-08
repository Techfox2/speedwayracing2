import { AI_DIFFICULTIES, type AiDifficulty } from "../ai/skill.js";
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

/** Numbers of AI opponents the player can choose from (M1 asks for 5–11). */
export const OPPONENT_COUNT_CHOICES = [5, 7, 11] as const;
export type OpponentCount = (typeof OPPONENT_COUNT_CHOICES)[number];
export const DEFAULT_OPPONENT_COUNT: OpponentCount = 7;
export const DEFAULT_AI_DIFFICULTY: AiDifficulty = "easy";
/**
 * The player's grid slot. Negative values count from the back: -1 = last slot, so the
 * player has to race through traffic. Change here after playtests.
 */
export const DEFAULT_PLAYER_GRID_SLOT = -1;

/** Everything that defines a race. Plain data, so it can travel to a server later. */
export interface RaceConfig {
  readonly trackId: string;
  readonly laps: LapCount;
  /** Car class id (CarParams.id). */
  readonly carClass: string;
  /** AI cars in the race: 0 (solo) or one of OPPONENT_COUNT_CHOICES. */
  readonly opponents: number;
  readonly aiDifficulty: AiDifficulty;
  /** Seed for every random choice the AI makes (unsigned 32-bit integer). */
  readonly seed: number;
  /** Grid slot of the player (0 = pole; negative counts from the back). */
  readonly playerGridSlot: number;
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
  opponents: DEFAULT_OPPONENT_COUNT,
  aiDifficulty: DEFAULT_AI_DIFFICULTY,
  seed: 1,
  playerGridSlot: DEFAULT_PLAYER_GRID_SLOT,
};

/** A race with no AI cars (time trial style; used by tests and benchmarks). */
export const SOLO_RACE_CONFIG: RaceConfig = { ...DEFAULT_RACE_CONFIG, opponents: 0 };

export function isOpponentCount(value: unknown): boolean {
  return value === 0 || (OPPONENT_COUNT_CHOICES as readonly unknown[]).includes(value);
}

/** Total cars in the race (opponents plus the player). */
export function carCount(config: RaceConfig): number {
  return config.opponents + 1;
}

/** The player's grid slot as an index from 0 (resolves negative "from the back" slots). */
export function playerSlot(config: RaceConfig): number {
  const n = carCount(config);
  const slot = config.playerGridSlot < 0 ? n + config.playerGridSlot : config.playerGridSlot;
  return slot < 0 ? 0 : slot >= n ? n - 1 : slot;
}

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
  if (!isOpponentCount(config.opponents)) {
    throw new Error(`Unsupported opponent count: ${config.opponents}`);
  }
  if (!AI_DIFFICULTIES.includes(config.aiDifficulty)) {
    throw new Error(`Unknown AI difficulty: ${config.aiDifficulty}`);
  }
  if (!Number.isInteger(config.seed) || config.seed < 0 || config.seed > 0xffffffff) {
    throw new Error(`Seed must be an unsigned 32-bit integer: ${config.seed}`);
  }
  return { track: buildTrack(trackDef), params };
}
