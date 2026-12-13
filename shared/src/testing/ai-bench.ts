/**
 * The AI benchmark: whole races between AI cars (and optionally the prompt-02 test driver)
 * over many seeds. The AI tests (targets A1–A5, docs/game-design/ai-opponents.md) check
 * its numbers and `pnpm bench:ai` prints them. Not part of the public API of @game/shared.
 */
import type { AiDifficulty } from "../ai/skill.js";
import { GT_CLASS_ID } from "../car/gt.js";
import { STOCK_CAR } from "../car/stock.js";
import type { CarInput, CarParams, CarState } from "../car/types.js";
import { abs, atan2, clamp, max, min, sign, wrapPositive } from "../math/index.js";
import {
  CAR_CLASSES,
  gtGridMakes,
  type LapCount,
  lapChoices,
  type RaceConfig,
  resolveRaceConfig,
  SOLO_RACE_CONFIG,
} from "../race/config.js";
import {
  createRace,
  type DriverSpec,
  positionEntries,
  type RaceResult,
  type RaceState,
  racePositions,
  raceResults,
  stepRace,
} from "../race/race.js";
import { STEPS_PER_SECOND } from "../sim/timestep.js";
import { PROVING_OVAL } from "../track/proving-oval.js";
import { halfWidthAt } from "../track/road.js";
import type { Track } from "../track/types.js";
import { type DriverSetup, driverInput, laneSetup, racingLineSetup } from "./driver.js";
import { isSpinning } from "./spin-bench.js";

/**
 * The bench driver: centre lane, flat out, with the turn speed capped at 78 m/s (so it lifts
 * only when a draft has pushed it past what the centre lane holds, target B4). Since prompt
 * 06 the banking holds top speed, so this is the best solo plan; until then it lifted to 95%
 * from 1.5 s before a turn (the prompt-02 plan).
 */
export const BENCH_DRIVER = laneSetup("centre", {
  kind: "lift",
  turnThrottle: 1,
  anticipationSeconds: 1,
  turnSpeedCap: 78,
});

/** Overtakes are counted from positions sampled this often (steps), so side-by-side swaps are not counted many times. */
const OVERTAKE_SAMPLE_STEPS = STEPS_PER_SECOND;
/** Safety limit on race length. */
const MAX_RACE_SECONDS = 1200;

export interface RaceStats {
  readonly seed: number;
  readonly results: readonly RaceResult[];
  /** Grid slot → driver spec, as raced. */
  readonly drivers: readonly DriverSpec[];
  /** Winner's time to last finisher's time, s (finishers on the lead lap and lapped). */
  readonly spreadSeconds: number;
  /** Position changes between pairs of cars (sampled once a second, after lap 1 starts). */
  readonly overtakes: number;
  /**
   * Overtakes after lap 1 (prompt 16, open question #55): the same count, only between two
   * cars that have both completed a lap. On road courses nearly every pass used to happen
   * on lap 1, so this is what their A2 asks for.
   */
  readonly lateOvertakes: number;
  /**
   * Contact events per car per lap, counting only contacts of cars still racing: touches
   * while cars coast to a stop after the flag are not racing contact.
   */
  readonly contactsPerCarLap: number;
  /** Contact events of cars that had already taken the flag (not in contactsPerCarLap). */
  readonly coolDownContacts: number;
  /** Laps (of all cars) in which a car touched the grass / the wall at least once. */
  readonly grassLaps: number;
  readonly wallLaps: number;
  readonly laps: number;
  readonly dnfs: number;
  readonly invalidLaps: number;
  /**
   * Spins per car (A6): times a car started spinning (`isSpinning`: sliding wider than
   * 45° while moving) before taking the flag, by grid slot. Contact spins count too.
   */
  readonly spins: readonly number[];
}

export interface RaceSetup {
  readonly seed: number;
  readonly laps: LapCount;
  readonly drivers: readonly DriverSpec[];
  /** Track id (default: the Proving Oval). */
  readonly trackId?: string;
  /** Car class id (default: the stock car). */
  readonly carClass?: string;
  /**
   * A built track to race on instead of a roster track (`pnpm track check` on a template or
   * a spec being edited). Its id need not be in the roster.
   */
  readonly track?: Track;
  /**
   * SRL GT (prompt 17): each car's make by grid slot. By default a GT field is spread across
   * the four makes (`gtGridMakes`), the bench driver in CFT Racing's car.
   */
  readonly makes?: readonly string[];
}

/**
 * The bench driver on any track: BENCH_DRIVER's plan on the Proving Oval; elsewhere the
 * centre lane with the "grip" plan (the fastest clean way round, lifting and braking where
 * the turns need it), so it races like a good player on every track.
 */
export function benchDriverFor(track: Track, params?: CarParams): DriverSetup {
  // BENCH_DRIVER's turn-speed cap is tuned for the stock car; other classes take the grip plan.
  const stock = params === undefined || params.id === "stock";
  if (track.def.id === PROVING_OVAL.id && stock) return BENCH_DRIVER;
  // A road course: its racing line at the bench's clean-lap braking (prompt 14; the open
  // car's 50 m/s² taken at the AI's planning share overshoots the hairpins).
  if (track.def.road) {
    const braking = (params ?? STOCK_CAR).braking * BENCH_ROAD_DRIVER_BRAKE_SHARE;
    return racingLineSetup({ kind: "grip", use: BENCH_ROAD_DRIVER_USE, decel: braking });
  }
  return laneSetup("centre", BENCH_GRIP_PLAN, track);
}

/** The bench driver on a road course: grip use and share of the car's braking it plans with. */
export const BENCH_ROAD_DRIVER_USE = 0.94;
export const BENCH_ROAD_DRIVER_BRAKE_SHARE = 0.6;

/** The bench driver's plan away from the Proving Oval: 97% of the grip, braking at 15 m/s². */
export const BENCH_GRIP_PLAN = { kind: "grip", use: 0.97, decel: 15 } as const;

/**
 * The bench driver's input: its plan, except while spinning (prompt 10), when it brakes and
 * steers into the slide like the AI, so a spun bench driver stops and drives on instead of
 * spinning again and again on full throttle.
 */
function benchInput(car: CarState, track: Track, setup: DriverSetup, params: CarParams): CarInput {
  if (!isSpinning(car)) return driverInput(car, track, setup, params);
  const slip = atan2(car.lateralSpeed, abs(car.speed));
  return { steer: clamp(sign(slip) * sign(car.speed), -1, 1), throttle: 0, brake: 1 };
}

/**
 * The bench driver in traffic on a road course (prompt 15, open question #55): it keeps its
 * plan, but never runs into a car in its path: within `BENCH_TRAFFIC_SIGHT` m ahead and
 * `BENCH_TRAFFIC_HALF_WIDTH` m of its own lateral it slows to that car's speed, keeping a
 * gap of `BENCH_TRAFFIC_GAP` m plus `BENCH_TRAFFIC_GAP_PER_SPEED` s. Like a player who lifts
 * behind a slower car instead of driving through it; the racing physics are unchanged.
 * Before prompt 15 it was blind to traffic and on Fernhallow's first lap ran into the pack and
 * out into the gravel.
 */
const BENCH_TRAFFIC_SIGHT = 80;
const BENCH_TRAFFIC_HALF_WIDTH = 2.6;
const BENCH_TRAFFIC_GAP = 5;
const BENCH_TRAFFIC_GAP_PER_SPEED = 0.15;
const BENCH_TRAFFIC_GAIN = 0.6;

export function benchTrafficInput(
  race: RaceState,
  index: number,
  track: Track,
  setup: DriverSetup,
  params: CarParams,
): CarInput {
  const me = race.cars[index];
  if (!me) throw new Error(`no car ${index}`);
  const input = benchInput(me.car, track, setup, params);
  if (!track.def.road || isSpinning(me.car)) return input;
  let limit = Number.POSITIVE_INFINITY;
  for (let j = 0; j < race.cars.length; j++) {
    const other = race.cars[j];
    if (j === index || !other) continue;
    const ds = wrapPositive(other.point.s - me.point.s, track.length);
    if (ds <= 0 || ds > BENCH_TRAFFIC_SIGHT) continue;
    if (abs(other.point.lateral - me.point.lateral) > BENCH_TRAFFIC_HALF_WIDTH) continue;
    const gap = ds - 2 * params.halfLength;
    const keep = BENCH_TRAFFIC_GAP + BENCH_TRAFFIC_GAP_PER_SPEED * me.car.speed;
    limit = min(limit, other.car.speed + (gap - keep) * BENCH_TRAFFIC_GAIN);
  }
  const over = me.car.speed - max(0, limit);
  if (over <= 0) return input;
  return { ...input, throttle: 0, brake: max(input.brake, min(1, over * 0.5)) };
}

/** Runs one race; any "human" slots are driven by BENCH_DRIVER. */
export function runRace(setup: RaceSetup): RaceStats {
  const config: RaceConfig = {
    ...SOLO_RACE_CONFIG,
    trackId: setup.trackId ?? SOLO_RACE_CONFIG.trackId,
    carClass: setup.carClass ?? SOLO_RACE_CONFIG.carClass,
    laps: setup.laps,
    opponents: setup.drivers.length - 1,
    seed: setup.seed,
    ...((setup.carClass ?? SOLO_RACE_CONFIG.carClass) === GT_CLASS_ID
      ? {
          makes:
            setup.makes ??
            gtGridMakes(setup.drivers.length, setup.drivers.indexOf("human"), "cft", setup.seed),
        }
      : {}),
  };
  // The bench may race any number of laps, not only the track's menu choices.
  const { track, params } = setup.track
    ? { track: setup.track, params: CAR_CLASSES[config.carClass] ?? STOCK_CAR }
    : resolveRaceConfig({
        ...config,
        laps: lapChoices(config.trackId, config.carClass)[0] ?? config.laps,
      });
  const bench = benchDriverFor(track, params);
  let race: RaceState = createRace(config, track, setup.drivers);
  const n = race.cars.length;
  const lapGrass = new Array<boolean>(n).fill(false);
  const lapWall = new Array<boolean>(n).fill(false);
  let grassLaps = 0;
  let wallLaps = 0;
  let overtakes = 0;
  let lateOvertakes = 0;
  let contacts = 0;
  let coolDownContacts = 0;
  let last: number[] | undefined;
  const spins = new Array<number>(n).fill(0);
  const wasSpinning = new Array<boolean>(n).fill(false);
  const maxSteps = MAX_RACE_SECONDS * STEPS_PER_SECOND;
  while (race.phase !== "finished" && race.step < maxSteps) {
    const current = race;
    const human = race.cars.flatMap((c, i) =>
      c.driver.kind === "human" ? [benchTrafficInput(current, i, track, bench, params)] : [],
    );
    const prevLaps = race.cars.map((c) => c.progress.laps.length);
    const prev = race.cars;
    race = stepRace(race, human, track, params);
    race.cars.forEach((c, i) => {
      const before = prev[i];
      const touched = c.contacts - (before?.contacts ?? c.contacts);
      if (before?.finished) coolDownContacts += touched;
      else contacts += touched;
      if (c.finished) return;
      const spinning = isSpinning(c.car);
      if (spinning && !wasSpinning[i]) spins[i] = (spins[i] ?? 0) + 1;
      wasSpinning[i] = spinning;
      if (abs(c.point.lateral) > halfWidthAt(track, c.point.s)) lapGrass[i] = true;
      if (c.car.wallContact) lapWall[i] = true;
      if (c.progress.laps.length > (prevLaps[i] ?? 0)) {
        if (lapGrass[i]) grassLaps++;
        if (lapWall[i]) wallLaps++;
        lapGrass[i] = false;
        lapWall[i] = false;
      }
    });
    if (race.phase === "racing" && race.step % OVERTAKE_SAMPLE_STEPS === 0) {
      const positions = racePositions(positionEntries(race, track));
      if (last !== undefined) {
        for (let i = 0; i < n; i++) {
          for (let j = i + 1; j < n; j++) {
            const before = (last[i] as number) < (last[j] as number);
            const now = (positions[i] as number) < (positions[j] as number);
            const finished = race.cars[i]?.finished || race.cars[j]?.finished;
            if (before === now || finished) continue;
            overtakes++;
            const lapped = (k: number) => (race.cars[k]?.progress.laps.length ?? 0) >= 1;
            if (lapped(i) && lapped(j)) lateOvertakes++;
          }
        }
      }
      last = positions;
    }
  }
  const results = raceResults(race, track);
  const times = results.flatMap((r) => (r.totalSeconds === undefined ? [] : [r.totalSeconds]));
  const laps = results.reduce((sum, r) => sum + r.laps.length, 0);
  return {
    seed: setup.seed,
    results,
    drivers: setup.drivers,
    spreadSeconds: times.length > 0 ? times.reduce(max) - times.reduce(min) : 0,
    overtakes,
    lateOvertakes,
    // A car's count goes up for every contact it is part of.
    contactsPerCarLap: laps > 0 ? contacts / laps : 0,
    coolDownContacts,
    grassLaps,
    wallLaps,
    laps,
    dnfs: results.filter((r) => r.dnf).length,
    invalidLaps: results.reduce((sum, r) => sum + r.laps.filter((l) => !l.valid).length, 0),
    spins,
  };
}

/** `count` AI cars of one difficulty, plus the bench driver at the back if `withPlayer`. */
export function field(difficulty: AiDifficulty, count: number, withPlayer = false): DriverSpec[] {
  const ai: DriverSpec[] = Array.from({ length: count }, () => difficulty);
  return withPlayer ? [...ai, "human"] : ai;
}

/** Alternating Easy and Medium AI (Medium on pole for even seeds, Easy for odd). */
export function mixedField(count: number, seed: number): DriverSpec[] {
  const first: AiDifficulty = seed % 2 === 0 ? "medium" : "easy";
  const second: AiDifficulty = first === "medium" ? "easy" : "medium";
  return Array.from({ length: count }, (_, i) => (i % 2 === 0 ? first : second));
}

export interface BenchSummary {
  readonly name: string;
  readonly races: number;
  readonly spreadSeconds: number;
  readonly overtakesPerRace: number;
  /** Overtakes after lap 1 per race (`RaceStats.lateOvertakes`). */
  readonly lateOvertakesPerRace: number;
  readonly contactsPerCarLap: number;
  /** Contacts after the flag (cool-down), per race (not in contactsPerCarLap). */
  readonly coolDownContactsPerRace: number;
  /** Share of laps (all cars) with grass / wall contact. */
  readonly grassLapShare: number;
  readonly wallLapShare: number;
  readonly dnfs: number;
  readonly invalidLaps: number;
  /** A6: spins per AI car per race, by difficulty (the bench driver is not counted). */
  readonly spinsPerCar: Readonly<Partial<Record<AiDifficulty, number>>>;
}

/** A6: spins per AI car of `difficulty` per race over `stats` (NaN when none raced). */
export function spinsPerCar(stats: readonly RaceStats[], difficulty: AiDifficulty): number {
  let spins = 0;
  let cars = 0;
  for (const s of stats) {
    s.drivers.forEach((d, i) => {
      if (d !== difficulty) return;
      cars++;
      spins += s.spins[i] ?? 0;
    });
  }
  return cars > 0 ? spins / cars : Number.NaN;
}

export function summarise(name: string, stats: readonly RaceStats[]): BenchSummary {
  const mean = (f: (s: RaceStats) => number) =>
    stats.reduce((sum, s) => sum + f(s), 0) / max(1, stats.length);
  const laps = stats.reduce((sum, s) => sum + s.laps, 0);
  return {
    name,
    races: stats.length,
    spreadSeconds: mean((s) => s.spreadSeconds),
    overtakesPerRace: mean((s) => s.overtakes),
    lateOvertakesPerRace: mean((s) => s.lateOvertakes),
    contactsPerCarLap: mean((s) => s.contactsPerCarLap),
    coolDownContactsPerRace: mean((s) => s.coolDownContacts),
    grassLapShare: stats.reduce((sum, s) => sum + s.grassLaps, 0) / max(1, laps),
    wallLapShare: stats.reduce((sum, s) => sum + s.wallLaps, 0) / max(1, laps),
    dnfs: stats.reduce((sum, s) => sum + s.dnfs, 0),
    invalidLaps: stats.reduce((sum, s) => sum + s.invalidLaps, 0),
    spinsPerCar: Object.fromEntries(
      (["easy", "medium"] as const)
        .map((d) => [d, spinsPerCar(stats, d)] as const)
        .filter(([, v]) => !Number.isNaN(v)),
    ),
  };
}

/** Seeds 1..count. */
export function seeds(count: number, first = 1): number[] {
  return Array.from({ length: count }, (_, i) => first + i);
}

/** Position of the first car driven by `spec` in a race (1 = winner). */
export function positionOf(stats: RaceStats, spec: DriverSpec): number {
  const slot = stats.drivers.indexOf(spec);
  return stats.results.find((r) => r.carId === slot)?.position ?? Number.NaN;
}
