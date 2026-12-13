import { deriveSeed } from "../ai/random.js";
import { AI_DIFFICULTIES, type AiDifficulty } from "../ai/skill.js";
import {
  GT_CAR,
  GT_CLASS_ID,
  GT_MAKE_IDS,
  GT_MAKE_PARAMS,
  type GtMakeId,
  isGtMake,
} from "../car/gt.js";
import { OPEN_CAR } from "../car/open.js";
import { STOCK_CAR } from "../car/stock.js";
import type { CarParams } from "../car/types.js";
import { floor } from "../math/index.js";
import { BRINECLIFF_SPEEDWAY_DATA } from "../track/brinecliff-speedway.js";
import { COPPERBECK_RIDGE_DATA } from "../track/copperbeck-ridge.js";
import { DUSTVALE_BOWL_DATA } from "../track/dustvale-bowl.js";
import { FERNHALLOW_PARK_DATA } from "../track/fernhallow-park.js";
import { LARKMOOR_SUPERSPEEDWAY_DATA } from "../track/larkmoor-superspeedway.js";
import { PORT_VELLAMY_DATA } from "../track/port-vellamy.js";
import { PROVING_OVAL, PROVING_OVAL_DATA } from "../track/proving-oval.js";
import { buildTrack } from "../track/track.js";
import type { Track, TrackData, TrackDef } from "../track/types.js";

/**
 * Every track a race can be held on, in menu order: the SRL Stock ovals, the road course,
 * the street circuit (SRL Open and GT), the hill road course (SRL GT and Open, prompt 17),
 * then the practice track. Each track's data holds its
 * geometry, lap choices and venue theme.
 */
export const TRACK_LIST: readonly TrackData[] = [
  DUSTVALE_BOWL_DATA,
  BRINECLIFF_SPEEDWAY_DATA,
  LARKMOOR_SUPERSPEEDWAY_DATA,
  FERNHALLOW_PARK_DATA,
  PORT_VELLAMY_DATA,
  COPPERBECK_RIDGE_DATA,
  PROVING_OVAL_DATA,
];

/** Track data by id. */
export const TRACK_DATA: Readonly<Record<string, TrackData>> = Object.fromEntries(
  TRACK_LIST.map((t) => [t.def.id, t]),
);

/** Track definitions by id. */
export const TRACKS: Readonly<Record<string, TrackDef>> = Object.fromEntries(
  TRACK_LIST.map((t) => [t.def.id, t.def]),
);

/** A number of laps (one of the track's choices, see `lapChoices`). */
export type LapCount = number;

/**
 * The lap choices of a track for a car class (each class id is its series' id): `laps` for
 * SRL Stock, `openLaps` for SRL Open, `gtLaps` for SRL GT (prompt 17). A track hosts a series
 * when it has that series' lap choices.
 */
export function lapsFor(data: TrackData | undefined, carClass: string) {
  if (data === undefined) return undefined;
  if (carClass === OPEN_CAR.id) return data.openLaps;
  if (carClass === GT_CLASS_ID) return data.gtLaps;
  return data.laps;
}

/** True if track `trackId` hosts races for car class `carClass` (SRL Open: some tracks). */
export function hostsCarClass(trackId: string, carClass: string): boolean {
  return (
    CAR_CLASSES[carClass] !== undefined && lapsFor(TRACK_DATA[trackId], carClass) !== undefined
  );
}

/** Lap counts the player can choose from on a track (docs/game-design/game-modes.md). */
export function lapChoices(trackId: string, carClass: string = STOCK_CAR.id): readonly LapCount[] {
  return lapsFor(TRACK_DATA[trackId], carClass)?.choices ?? [];
}

/**
 * The default lap count on a track. TODO(open-question #6): race lengths per track are
 * still open (needs playtests); the numbers live in each track's data.
 */
export function defaultLapCount(trackId: string, carClass: string = STOCK_CAR.id): LapCount {
  const laps = lapsFor(TRACK_DATA[trackId], carClass);
  if (laps === undefined) throw new Error(`No ${carClass} races on track: ${trackId}`);
  return laps.default;
}

/** The Proving Oval's default (3 laps): the default race config's length. */
export const DEFAULT_LAP_COUNT: LapCount = PROVING_OVAL_DATA.laps?.default ?? 3;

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

/**
 * Tyre wear multiplier of a race (prompt 12): 1 = the default rate, where today's short
 * races (about 1.5–5 minutes) lose about 1–3% of lap time to wear by the end and never
 * need a stop. The start screen offers it as `TYRE_WEAR_CHOICES` (prompt 15, closing
 * open question #49).
 */
export const DEFAULT_TYRE_WEAR = 1;
/**
 * The start screen's tyre wear setting (prompt 15): Normal (1×, no stop needed) or High
 * (3×, where a well-timed stop pays in the longest oval races).
 */
export const TYRE_WEAR_CHOICES = { normal: 1, high: 3 } as const;
export type TyreWearChoice = keyof typeof TYRE_WEAR_CHOICES;

/**
 * The race's tyre wear multiplier for a setting on a track (prompt 16, open question #59):
 * Normal is 1 everywhere; High is the track's own `TrackData.highTyreWear`, else
 * `TYRE_WEAR_CHOICES.high`.
 */
export function tyreWearFor(choice: TyreWearChoice, trackId: string): number {
  if (choice === "normal") return TYRE_WEAR_CHOICES.normal;
  return TRACK_DATA[trackId]?.highTyreWear ?? TYRE_WEAR_CHOICES.high;
}
/** The settings in the order the start screen shows them. */
export const TYRE_WEAR_CHOICE_IDS: readonly TyreWearChoice[] = ["normal", "high"];
export const DEFAULT_TYRE_WEAR_CHOICE: TyreWearChoice = "normal";
/** Highest tyre wear multiplier a race accepts. */
export const MAX_TYRE_WEAR = 10;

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
  /** Tyre wear multiplier (`DEFAULT_TYRE_WEAR` = 1; 0 = no wear, up to `MAX_TYRE_WEAR`). */
  readonly tyreWear: number;
  /**
   * Championship drivers (prompt 16): each AI car's own pace seed, by grid slot, so a driver
   * keeps its pace (`AiMemory.pace`) from race to race wherever it starts. Leave out (or a
   * slot undefined) for the pace the race seed gives.
   */
  readonly paceSeeds?: readonly (number | undefined)[];
  /**
   * SRL GT (prompt 17): each car's make, by grid slot (`GtMakeId`). Only for the GT class; a
   * slot left out drives the class's reference car (`GT_CAR`). Build it with `gtGridMakes`.
   */
  readonly makes?: readonly (string | undefined)[];
}

/** Car classes a race can use, by id. */
export const CAR_CLASSES: Readonly<Record<string, CarParams>> = {
  [STOCK_CAR.id]: STOCK_CAR,
  [OPEN_CAR.id]: OPEN_CAR,
  // SRL GT (prompt 17): the class's reference car; each car drives its own make
  // (`RaceConfig.makes`, `carParamsFor`).
  [GT_CLASS_ID]: GT_CAR,
};

/**
 * The parameters car `slot` of a race drives with: its make's (SRL GT, `RaceConfig.makes`),
 * else the class's `params`.
 */
export function carParamsFor(config: RaceConfig, slot: number, params: CarParams): CarParams {
  const make = config.makes?.[slot];
  return make !== undefined && isGtMake(make) ? GT_MAKE_PARAMS[make] : params;
}

/**
 * The makes of an SRL GT grid (prompt 17): the player's make in its slot, and the AI cars
 * spread across the four makes, two cars of a make in a row (each make as often as the
 * field allows), starting from a make the race seed picks, so a grid mixes every make and
 * the same seed gives the same grid. In pairs, so a field that alternates two kinds of
 * driver (Easy and Medium) gives each kind the same makes.
 */
export function gtGridMakes(
  cars: number,
  playerSlot: number,
  playerMake: GtMakeId,
  seed: number,
): GtMakeId[] {
  const n = GT_MAKE_IDS.length;
  const offset = deriveSeed(seed, GT_GRID_SEED_OFFSET) % n;
  let ai = 0;
  return Array.from({ length: cars }, (_, i) => {
    if (i === playerSlot) return playerMake;
    const make = GT_MAKE_IDS[(offset + floor(ai / 2)) % n] ?? playerMake;
    ai++;
    return make;
  });
}

/** Offset of the seed stream that picks the first AI make of a GT grid. */
const GT_GRID_SEED_OFFSET = 7000;

export const DEFAULT_RACE_CONFIG: RaceConfig = {
  trackId: PROVING_OVAL.id,
  laps: DEFAULT_LAP_COUNT,
  carClass: STOCK_CAR.id,
  opponents: DEFAULT_OPPONENT_COUNT,
  aiDifficulty: DEFAULT_AI_DIFFICULTY,
  seed: 1,
  playerGridSlot: DEFAULT_PLAYER_GRID_SLOT,
  tyreWear: DEFAULT_TYRE_WEAR,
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

/** True if `value` is one of the lap choices of track `trackId`. */
export function isLapCount(
  value: unknown,
  trackId: string,
  carClass: string = STOCK_CAR.id,
): value is LapCount {
  return (lapChoices(trackId, carClass) as readonly unknown[]).includes(value);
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
  if (!hostsCarClass(config.trackId, config.carClass))
    throw new Error(`No ${config.carClass} races on track: ${config.trackId}`);
  if (!isLapCount(config.laps, config.trackId, config.carClass))
    throw new Error(`Unsupported lap count: ${config.laps}`);
  if (!isOpponentCount(config.opponents)) {
    throw new Error(`Unsupported opponent count: ${config.opponents}`);
  }
  if (!AI_DIFFICULTIES.includes(config.aiDifficulty)) {
    throw new Error(`Unknown AI difficulty: ${config.aiDifficulty}`);
  }
  if (!(config.tyreWear >= 0 && config.tyreWear <= MAX_TYRE_WEAR)) {
    throw new Error(`Tyre wear must be between 0 and ${MAX_TYRE_WEAR}: ${config.tyreWear}`);
  }
  if (!Number.isInteger(config.seed) || config.seed < 0 || config.seed > 0xffffffff) {
    throw new Error(`Seed must be an unsigned 32-bit integer: ${config.seed}`);
  }
  if (config.makes !== undefined) {
    if (config.carClass !== GT_CLASS_ID) throw new Error("Only SRL GT races have makes");
    if (config.makes.length > carCount(config)) throw new Error("More makes than cars");
    for (const make of config.makes) {
      if (make !== undefined && !isGtMake(make)) throw new Error(`Unknown GT make: ${make}`);
    }
  }
  return { track: buildTrack(trackDef), params };
}
