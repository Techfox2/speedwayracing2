/**
 * Race flow (docs/game-design/game-modes.md). Pure and step-based like the physics: the
 * same config and inputs always give the same race, so a server can re-run it.
 *
 *   countdown (3, 2, 1; inputs ignored) → racing → finished (every car has finished)
 *
 * Each car also has its own `finished` flag: from then on it coasts to a stop. The first
 * car to complete the race distance wins and the chequered flag is out: every other car
 * finishes the next time it crosses the line, so lapped cars end a lap or more down
 * ("+1 lap"). A car still running FINISH_GRACE_SECONDS after the winner is classified as
 * not finished (DNF).
 *
 * Time is counted in physics steps from the creation of the race; the race clock starts
 * at "go" (step COUNTDOWN_STEPS).
 */
import { type AiMemory, aiStep, createAiMemory } from "../ai/driver.js";
import { aiPitDecision } from "../ai/pit-strategy.js";
import { deriveSeed } from "../ai/random.js";
import { AI_SKILLS, type AiDifficulty } from "../ai/skill.js";
import { type Contact, resolveContacts } from "../car/contact.js";
import { computeDrafts } from "../car/draft.js";
import { availableGrip, limitDecel, maxTurnDecel, stepCar } from "../car/physics.js";
import { createCarState, ROLLING } from "../car/state.js";
import {
  type CarInput,
  type CarParams,
  type CarState,
  NEUTRAL_INPUT,
  type PitService,
  type TyreWear,
} from "../car/types.js";
import { abs, ceil, cos, max, min, sin, wrapPositive } from "../math/index.js";
import { STEPS_PER_SECOND } from "../sim/timestep.js";
import { pitBox, pitLayout, pitU } from "../track/pit.js";
import { halfWidthAt } from "../track/road.js";
import { poseAt, projectToTrack } from "../track/track.js";
import type { Track } from "../track/types.js";
import { carCount, carParamsFor, playerSlot, type RaceConfig } from "./config.js";
import {
  createLapProgress,
  isWrongWay,
  type LapProgress,
  lapDistance,
  type TrackPoint,
  updateLapProgress,
} from "./laps.js";
import {
  estimatedPitLoss,
  NO_PIT,
  type PitCarState,
  pitInput,
  rightSideServiceAllowed,
  updatePit,
} from "./pit.js";
import {
  NO_TRACK_LIMITS,
  TRACK_LIMIT_PENALTY_SECONDS,
  type TrackLimitState,
  trackLimitPenaltySeconds,
  updateTrackLimits,
} from "./track-limits.js";

export const COUNTDOWN_SECONDS = 3;
export const COUNTDOWN_STEPS = COUNTDOWN_SECONDS * STEPS_PER_SECOND;
/** The first grid slot is this far past the start/finish line, m (lap 1 starts at "go"). */
export const GRID_DISTANCE_AFTER_LINE = 3;
/** Distance between grid rows, m, and lateral offset of the two columns. */
export const GRID_ROW_SPACING = 10;
export const GRID_COLUMN_OFFSET = 3;
/**
 * After finishing, a car coasts with this much brake until it is nearly stopped. On the
 * proving oval the finishers stop together at the start of turn 1 and nudge each other.
 * TODO(open-question #36): keep, move finished cars out of the way, or no contact after the flag.
 */
const COOL_DOWN_BRAKE = 0.3;
/**
 * The cool-down brake on a road course (prompt 14): lighter, so the finishers roll on
 * through the first turn instead of stopping in a queue just past the line, which on a
 * narrow street circuit blocked the cars still racing (DNFs and contact). Still a coast to
 * a stop: TODO(open-question #36).
 */
const ROAD_COOL_DOWN_BRAKE = 0.1;
const COOL_DOWN_STOP_SPEED = 1;
/** Share of `maxTurnDecel` the cool-down uses. */
const COOL_DOWN_DECEL_MARGIN = 0.8;
/** After the winner finishes, the others have this long to cross the line, s. */
export const FINISH_GRACE_SECONDS = 60;
const FINISH_GRACE_STEPS = FINISH_GRACE_SECONDS * STEPS_PER_SECOND;
/** Upper bound on cars in one race (used to key car pairs). */
const MAX_CARS = 64;

export type RacePhase = "countdown" | "racing" | "finished";

/** Who drives a car: the player(s) through inputs, or the AI from its seed. */
export type Driver =
  | { readonly kind: "human" }
  | { readonly kind: "ai"; readonly difficulty: AiDifficulty; readonly memory: AiMemory };

/** Per grid slot: "human" or an AI difficulty (used to build races with mixed fields). */
export type DriverSpec = "human" | AiDifficulty;

export interface RaceCar {
  /** Index in `cars`, which is also the grid slot (0 = pole). */
  readonly id: number;
  readonly driver: Driver;
  readonly car: CarState;
  readonly point: TrackPoint;
  readonly progress: LapProgress;
  /** The car has taken the flag (or is out of the race, see `dnf`). */
  readonly finished: boolean;
  /** Did not finish: still running when the grace time after the winner ran out. */
  readonly dnf: boolean;
  /** Step at which the car took the flag (undefined while racing and for a DNF). */
  readonly finishStep: number | undefined;
  /** How much the car is drafting another car, 0..1 (for the HUD). */
  readonly draft: number;
  /** Number of contacts with other cars so far (a touch that lasts counts once). */
  readonly contacts: number;
  /** Track-limit warnings and penalties (road courses only, ./track-limits.ts). */
  readonly limits: TrackLimitState;
  /** Pit lane and stops (prompt 15, ./pit.ts). */
  readonly pit: PitCarState;
  /**
   * An AI driver's plan for the next pit entry, decided once a lap a little before it (its
   * strategy): the service it stops for, "stay" to stay out, undefined while not decided.
   */
  readonly pitPlan: PitService | "stay" | undefined;
  /**
   * The tyre wear and laps driven at the AI's last pit decision or stop, from which its
   * strategy works out how fast its tyres wear now (undefined before the first).
   */
  readonly pitMark: PitMark | undefined;
}

/** Tyre wear at a point of the race (see `RaceCar.pitMark`). */
export interface PitMark {
  readonly wear: TyreWear;
  readonly lapsDriven: number;
}

export interface RaceState {
  readonly config: RaceConfig;
  readonly phase: RacePhase;
  /** Physics steps since the race was created. */
  readonly step: number;
  readonly cars: readonly RaceCar[];
  /** Step at which the winner finished (the chequered flag came out), if it has. */
  readonly flagStep: number | undefined;
  /** Pairs of cars touching in the last step (for sound, vibration and statistics). */
  readonly contacts: readonly Contact[];
}

function trackPoint(track: Track, car: CarState): TrackPoint {
  const p = projectToTrack(track, car.x, car.y);
  return { s: p.s, lateral: p.lateral };
}

/** Grid slot `i` of several: rows of two behind the first slot. A lone car starts centred. */
function gridSlot(track: Track, i: number): CarState {
  const row = (i - (i % 2)) / 2;
  const s = GRID_DISTANCE_AFTER_LINE - row * GRID_ROW_SPACING;
  const lateral = i % 2 === 0 ? -GRID_COLUMN_OFFSET : GRID_COLUMN_OFFSET;
  return createCarState(track, s < 0 ? s + track.length : s, lateral);
}

/** Default drivers for a config: AI everywhere except the player's grid slot. */
export function defaultDrivers(config: RaceConfig): DriverSpec[] {
  const player = playerSlot(config);
  return Array.from({ length: carCount(config) }, (_, i) =>
    i === player ? "human" : config.aiDifficulty,
  );
}

/**
 * A new race in its countdown. `drivers` (one entry per grid slot) overrides who drives
 * each car; by default the player is in `config.playerGridSlot` and the rest are AI.
 */
export function createRace(
  config: RaceConfig,
  track: Track,
  drivers: readonly DriverSpec[] = defaultDrivers(config),
): RaceState {
  const cars: RaceCar[] = drivers.map((spec, i) => {
    const car =
      drivers.length === 1 ? createCarState(track, GRID_DISTANCE_AFTER_LINE) : gridSlot(track, i);
    const point = trackPoint(track, car);
    const driver: Driver =
      spec === "human"
        ? { kind: "human" }
        : {
            kind: "ai",
            difficulty: spec,
            memory: createAiMemory(
              deriveSeed(config.seed, i),
              point.lateral,
              track,
              AI_SKILLS[spec],
              point.s,
              config.paceSeeds?.[i],
            ),
          };
    return {
      id: i,
      driver,
      car,
      point,
      progress: createLapProgress(COUNTDOWN_STEPS),
      finished: false,
      dnf: false,
      finishStep: undefined,
      draft: 0,
      contacts: 0,
      limits: NO_TRACK_LIMITS,
      pit: NO_PIT,
      pitPlan: undefined,
      pitMark: undefined,
    };
  });
  return { config, phase: "countdown", step: 0, cars, flagStep: undefined, contacts: [] };
}

/**
 * After the flag: brake gently to a stop, but no harder (lift included) than the rear
 * tyres take while the car is still turning (`maxTurnDecel`, against the flat-ground grip),
 * so a car slowing down in a turn does not spin (prompt 09).
 */
function coolDown(car: RaceCar, steer: number, params: CarParams, track: Track): CarInput {
  const { speed, yawRate } = car.car;
  const brake = track.def.road ? ROAD_COOL_DOWN_BRAKE : COOL_DOWN_BRAKE;
  const rolling = speed > COOL_DOWN_STOP_SPEED;
  const share = abs(yawRate * speed) / availableGrip(params, 0, 0, 0, speed);
  const pedals = limitDecel(
    params,
    speed,
    { throttle: 0, brake: rolling ? brake : 0 },
    maxTurnDecel(params, share, speed) * COOL_DOWN_DECEL_MARGIN,
  );
  return { steer, ...pedals };
}

/** The AI decides about a stop this far before the pit entry, m (or a third of a lap). */
export const PIT_DECISION_DISTANCE = 500;
/** Its bias (s, either way) on stopping now rather than a lap later: staggers the stops. */
export const PIT_STAGGER_SECONDS = 4;

/**
 * An AI car's pit plan this step: kept until it has passed the pit entry; decided afresh when
 * it crosses the decision point before the entry (`PIT_DECISION_DISTANCE`), from its strategy
 * (../ai/pit-strategy.ts).
 */
function lapsDrivenBy(rc: RaceCar, track: Track): number {
  return rc.progress.lapsCompleted + wrapPositive(rc.point.s, track.length) / track.length;
}

/** An AI car's pit plan this step and its new mark (see `RaceCar.pitPlan`, `pitMark`). */
function aiPitPlan(
  race: RaceState,
  rc: RaceCar,
  track: Track,
  params: CarParams,
): { readonly plan: PitService | "stay" | undefined; readonly mark: PitMark | undefined } {
  const keep = { plan: rc.pitPlan, mark: rc.pitMark };
  const layout = pitLayout(track);
  if (!layout) return { plan: undefined, mark: undefined };
  if (rc.pit.phase !== "out") return keep; // its stop under way
  // Past the entry, on its way to the pit-in line.
  const u = pitU(layout, track, rc.point.s);
  if (u !== undefined && u < layout.pitIn + PIT_IN_SLACK) {
    // Too far from the pit side at the entry (held up on the way over): it stays out this
    // lap rather than dive across.
    const offEdge = halfWidthAt(track, rc.point.s) - layout.sign * rc.point.lateral;
    if (rc.pitPlan !== "stay" && u < PIT_ENTRY_CHECK && offEdge > PIT_ENTRY_MAX_OFF_EDGE) {
      return { plan: "stay", mark: rc.pitMark };
    }
    return keep;
  }

  const reach = min(PIT_DECISION_DISTANCE, track.length / 3);
  const toEntry = wrapPositive(layout.def.entry - rc.point.s, track.length);
  if (toEntry > reach) return { plan: undefined, mark: rc.pitMark }; // past the entry
  if (rc.pitPlan !== undefined) return keep;
  // Decided once per pass, the first step it is within reach of the entry.
  const lapsDriven = lapsDrivenBy(rc, track);
  const last = rc.progress.laps[rc.progress.laps.length - 1];
  const lapSeconds =
    last?.valid === true ? last.steps / STEPS_PER_SECOND : track.length / (params.topSpeed * 0.8);
  const raceSpeed = params.topSpeed * 0.9;
  // The lane spans the line: after a stop now there are this many laps to go.
  const lapsLeft = race.config.laps - rc.progress.lapsCompleted - 1;
  const seed = deriveSeed(race.config.seed, rc.id + PIT_SEED_OFFSET);
  const bias = ((seed % 1000) / 1000 - 0.5) * 2 * PIT_STAGGER_SECONDS;
  const mark = rc.pitMark;
  const service = aiPitDecision({
    params,
    wear: rc.car.tyreWear,
    lapsDriven,
    since:
      mark !== undefined && lapsDriven - mark.lapsDriven >= 0.5
        ? { wear: mark.wear, laps: lapsDriven - mark.lapsDriven }
        : undefined,
    lapsLeft,
    lapSeconds,
    pitLoss: {
      four: estimatedPitLoss(track, params, "four", raceSpeed),
      right: rightSideServiceAllowed(track)
        ? estimatedPitLoss(track, params, "right", raceSpeed)
        : undefined,
    },
    bias,
  });
  return { plan: service ?? "stay", mark: { wear: rc.car.tyreWear, lapsDriven } };
}

/**
 * A car more than this far from the pit-side edge (m) within `PIT_ENTRY_CHECK` m of the pit
 * entry gives up its stop for this lap.
 */
const PIT_ENTRY_MAX_OFF_EDGE = 4.5;
const PIT_ENTRY_CHECK = 10;
/** A plan holds this far past the pit-in line while the car has not entered the lane, m. */
const PIT_IN_SLACK = 5;

/** Offset of the seed stream for the pit stagger (apart from the AI drivers' own streams). */
const PIT_SEED_OFFSET = 1000;

function pairKey(a: number, b: number): number {
  return a * MAX_CARS + b;
}

/**
 * Advances the race by one physics step. `humanInputs[k]` drives the k-th human car (in
 * grid order; missing = no input); AI cars compute their own input from their seed.
 * Order per step: drafts from the current positions → every car's physics step → contact
 * pass → lap progress. Finished cars keep rolling (cool-down), but their laps and times no
 * longer change, also after the whole race has finished.
 */
export function stepRace(
  race: RaceState,
  humanInputs: readonly CarInput[],
  track: Track,
  params: CarParams,
): RaceState {
  const step = race.step + 1;
  // Each car's own parameters (prompt 17: SRL GT's makes; the class's for every other car).
  const carParams = race.cars.map((_, i) => carParamsFor(race.config, i, params));
  const countdown = race.phase === "countdown";
  const racing = race.phase === "racing";
  const views = race.cars.map((c) => ({ car: c.car, point: c.point, pitPhase: c.pit.phase }));

  // 1. Inputs (AI memories advance here). The pit rules then hold a car being serviced,
  // steer it into its box and limit its speed in the lane (./pit.ts).
  let human = 0;
  const drivers: Driver[] = [];
  const asked: (PitService | undefined)[] = [];
  const pitPlans = race.cars.map((rc, i) =>
    racing && rc.driver.kind === "ai" && !rc.finished
      ? aiPitPlan(race, rc, track, carParams[i] ?? params)
      : { plan: undefined, mark: rc.pitMark },
  );
  const driverInputs = race.cars.map((rc, i): CarInput => {
    const d = rc.driver;
    const p = carParams[i] ?? params;
    if (d.kind === "human") {
      const given = humanInputs[human++] ?? NEUTRAL_INPUT;
      drivers.push(d);
      asked.push(given.pitService);
      if (countdown) return NEUTRAL_INPUT; // inputs are ignored until "go"
      return rc.finished ? coolDown(rc, given.steer, p, track) : given;
    }
    if (countdown) {
      drivers.push(d);
      asked.push(undefined);
      return NEUTRAL_INPUT;
    }
    const plan = pitPlans[i]?.plan;
    const service = plan === "stay" ? undefined : plan;
    asked.push(service);
    const order = track.def.pit
      ? { phase: rc.pit.phase, wanted: service !== undefined }
      : undefined;
    const ai = aiStep(rc.id, views, d.memory, AI_SKILLS[d.difficulty], track, p, step, order);
    drivers.push({ ...d, memory: ai.memory });
    return rc.finished ? coolDown(rc, ai.input.steer, p, track) : ai.input;
  });
  const inputs = race.cars.map((rc, i) =>
    pitInput(
      track,
      carParams[i] ?? params,
      rc.pit,
      rc.car,
      rc.point,
      rc.id,
      driverInputs[i] ?? NEUTRAL_INPUT,
    ),
  );

  // 2. Drafts, physics, contact.
  const drafts = computeDrafts(
    race.cars.map((c) => c.car),
    carParams,
  );
  const stepped = race.cars.map((rc, i) =>
    stepCar(
      rc.car,
      inputs[i] ?? NEUTRAL_INPUT,
      carParams[i] ?? params,
      track,
      drafts.dragFactor[i],
      race.config.tyreWear,
    ),
  );
  const contact = resolveContacts(stepped, carParams, track);
  const before = new Set(race.contacts.map((c) => pairKey(c.a, c.b)));
  const newContacts = new Array<number>(race.cars.length).fill(0);
  for (const c of contact.contacts) {
    if (before.has(pairKey(c.a, c.b))) continue;
    newContacts[c.a] = (newContacts[c.a] ?? 0) + 1;
    newContacts[c.b] = (newContacts[c.b] ?? 0) + 1;
  }

  // 3. Laps and the flag.
  const flagOut = race.flagStep !== undefined;
  const timeUp = race.flagStep !== undefined && step >= race.flagStep + FINISH_GRACE_STEPS;
  const cars = race.cars.map((rc, i): RaceCar => {
    const point = trackPoint(track, contact.cars[i] as CarState);
    const pitted = updatePit(
      rc.pit,
      track,
      rc.id,
      contact.cars[i] as CarState,
      rc.point,
      point,
      step,
      asked[i],
    );
    const car = pitted.car;
    const limits =
      racing && !rc.finished
        ? updateTrackLimits(
            rc.limits,
            track,
            rc.point,
            point,
            (carParams[i] ?? params).halfWidth,
            step,
          )
        : rc.limits;
    const common = {
      ...rc,
      limits,
      driver: drivers[i] as Driver,
      car,
      point,
      draft: drafts.amount[i] ?? 0,
      contacts: rc.contacts + (newContacts[i] ?? 0),
      pit: pitted.pit,
      pitPlan: pitPlans[i]?.plan,
      // A stop resets the mark to the fresh tyres.
      pitMark:
        pitted.pit.stops > rc.pit.stops
          ? { wear: car.tyreWear, lapsDriven: lapsDrivenBy({ ...rc, point }, track) }
          : pitPlans[i]?.mark,
    };
    if (!racing || rc.finished) return common;
    const progress = updateLapProgress(rc.progress, track, rc.point, point, step);
    const crossed = progress.laps.length > rc.progress.laps.length;
    const finished = progress.lapsCompleted >= race.config.laps || (flagOut && crossed);
    if (!finished && timeUp) return { ...common, progress, finished: true, dnf: true };
    return { ...common, progress, finished, finishStep: finished ? step : undefined };
  });
  const flagStep =
    race.flagStep ?? (cars.some((c) => c.finishStep !== undefined) ? step : undefined);
  let phase: RacePhase = race.phase;
  if (phase === "countdown" && step >= COUNTDOWN_STEPS) phase = "racing";
  else if (phase === "racing" && cars.every((c) => c.finished)) phase = "finished";
  return { config: race.config, phase, step, cars, flagStep, contacts: contact.contacts };
}

/** A retired car's service never ends: it stays parked in its box (`retireCar`). */
const RETIRED_SERVICE_END = Number.MAX_SAFE_INTEGER;

/**
 * A driver retires (prompt 18 part C, open question #61): the car is out of the race,
 * classified as not finished (DNF: no points), and parked at rest in its own pit box, held
 * there by a service that never ends, so the cars still racing never meet it on track. (Every
 * track has 12 boxes, one per grid slot; a bigger grid would share boxes, see `pitBox`.) On a
 * track without a pit lane (only test tracks) it stops where it is and coasts out like any
 * finished car. A car that has already finished keeps its result; the others race on.
 */
export function retireCar(race: RaceState, track: Track, slot: number): RaceState {
  const rc = race.cars[slot];
  if (!rc || rc.finished) return race;
  let car: CarState = {
    ...rc.car,
    speed: 0,
    lateralSpeed: 0,
    vx: 0,
    vy: 0,
    yawRate: 0,
    brake: 0,
    reverseHold: 0,
    wheelSlip: ROLLING,
  };
  let pit = rc.pit;
  const box = pitBox(track, slot);
  if (box) {
    const pose = poseAt(track, box.s);
    // Lateral offsets are to the right of the track's direction: (sin h, -cos h).
    car = {
      ...car,
      x: pose.x + box.lateral * sin(pose.heading),
      y: pose.y - box.lateral * cos(pose.heading),
      heading: pose.heading,
    };
    pit = { ...rc.pit, phase: "service", serviceEndStep: RETIRED_SERVICE_END };
  }
  const retired: RaceCar = {
    ...rc,
    car,
    pit,
    point: trackPoint(track, car),
    finished: true,
    dnf: true,
    finishStep: undefined,
  };
  const cars = race.cars.map((c, i) => (i === slot ? retired : c));
  const phase: RacePhase =
    race.phase === "racing" && cars.every((c) => c.finished) ? "finished" : race.phase;
  return { ...race, cars, phase };
}

/** Number to show during the countdown (3, 2, 1), or 0 once the race has started. */
export function countdownValue(race: RaceState): number {
  return race.phase === "countdown" ? ceil((COUNTDOWN_STEPS - race.step) / STEPS_PER_SECOND) : 0;
}

/** Race clock in seconds: 0 during the countdown, time since "go" afterwards. */
export function raceSeconds(race: RaceState): number {
  return max(0, race.step - COUNTDOWN_STEPS) / STEPS_PER_SECOND;
}

/** Seconds into the car's current lap (0 during the countdown). */
export function currentLapSeconds(race: RaceState, car: RaceCar): number {
  if (race.phase === "countdown") return 0;
  const end = car.finishStep ?? race.step;
  return (end - car.progress.lapStartStep) / STEPS_PER_SECOND;
}

export function carWrongWay(car: RaceCar): boolean {
  return !car.finished && isWrongWay(car.progress);
}

// --- Positions and results -------------------------------------------------------------

export interface PositionEntry {
  /** Step the car took the flag at, or undefined if still racing (or a DNF). */
  readonly finishStep: number | undefined;
  /** Out of the race without finishing (classified last). */
  readonly dnf?: boolean;
  readonly lapsCompleted: number;
  /** Distance into the current lap, m (see lapDistance). */
  readonly lapDistance: number;
  /** Time penalty in steps (track limits), added to the finishing step when ranking. */
  readonly penaltySteps?: number;
}

/**
 * Race positions (1 = leading) for any number of cars: by laps completed; on the same lap
 * a car that has taken the flag is ahead of one still running, two finished cars by
 * finishing time, two running cars by distance into the current lap. Cars that did not
 * finish come last. Ties keep the order of the input.
 */
export function racePositions(entries: readonly PositionEntry[]): number[] {
  const order = entries.map((_, i) => i);
  order.sort((a, b) => {
    const ea = entries[a] as PositionEntry;
    const eb = entries[b] as PositionEntry;
    const da = ea.dnf === true;
    const db = eb.dnf === true;
    if (da !== db) return da ? 1 : -1;
    if (ea.lapsCompleted !== eb.lapsCompleted) return eb.lapsCompleted - ea.lapsCompleted;
    const fa = ea.finishStep === undefined ? undefined : ea.finishStep + (ea.penaltySteps ?? 0);
    const fb = eb.finishStep === undefined ? undefined : eb.finishStep + (eb.penaltySteps ?? 0);
    if (fa !== undefined && fb !== undefined && fa !== fb) return fa - fb;
    if (fa !== undefined && fb === undefined) return -1;
    if (fa === undefined && fb !== undefined) return 1;
    if (ea.lapDistance !== eb.lapDistance) return eb.lapDistance - ea.lapDistance;
    return a - b;
  });
  const positions = new Array<number>(entries.length);
  order.forEach((carIndex, rank) => {
    positions[carIndex] = rank + 1;
  });
  return positions;
}

export function positionEntries(race: RaceState, track: Track): PositionEntry[] {
  return race.cars.map((c) => ({
    finishStep: c.finishStep,
    dnf: c.dnf,
    lapsCompleted: c.progress.lapsCompleted,
    lapDistance: lapDistance(track, c.progress, c.point),
    ...(c.limits.penalties > 0
      ? { penaltySteps: c.limits.penalties * TRACK_LIMIT_PENALTY_SECONDS * STEPS_PER_SECOND }
      : {}),
  }));
}

export interface LapResult {
  readonly seconds: number;
  readonly valid: boolean;
}

export interface RaceResult {
  readonly carId: number;
  readonly position: number;
  /** Took the flag. */
  readonly finished: boolean;
  readonly dnf: boolean;
  readonly lapsCompleted: number;
  /** Laps behind the winner (0 = on the lead lap). */
  readonly lapsDown: number;
  /**
   * Time from "go" to the finish plus any time penalty, s (undefined if the car has not
   * finished).
   */
  readonly totalSeconds: number | undefined;
  /** Time penalty included in `totalSeconds` (track limits), s. */
  readonly penaltySeconds: number;
  /** Track-limit warnings in the race. */
  readonly trackLimitWarnings: number;
  /** Pit stops made (services completed, prompt 15). */
  readonly pitStops: number;
  /** Every lap attempt in order; invalid laps did not count towards the race distance. */
  readonly laps: readonly LapResult[];
  /** Fastest valid lap, s, and its index in `laps`. */
  readonly bestLapSeconds: number | undefined;
  readonly bestLapIndex: number | undefined;
}

/** Results for every car, ordered by position. */
export function raceResults(race: RaceState, track: Track): RaceResult[] {
  const positions = racePositions(positionEntries(race, track));
  const leaderLaps = race.cars.reduce((m, c) => max(m, c.progress.lapsCompleted), 0);
  const results = race.cars.map((c, i): RaceResult => {
    const laps = c.progress.laps.map((l) => ({
      seconds: l.steps / STEPS_PER_SECOND,
      valid: l.valid,
    }));
    let bestLapIndex: number | undefined;
    laps.forEach((lap, j) => {
      const best = bestLapIndex === undefined ? undefined : laps[bestLapIndex];
      if (lap.valid && (best === undefined || lap.seconds < best.seconds)) bestLapIndex = j;
    });
    return {
      carId: c.id,
      position: positions[i] ?? i + 1,
      finished: c.finished && !c.dnf,
      dnf: c.dnf,
      lapsCompleted: c.progress.lapsCompleted,
      lapsDown: leaderLaps - c.progress.lapsCompleted,
      totalSeconds:
        c.finishStep === undefined
          ? undefined
          : (c.finishStep - COUNTDOWN_STEPS) / STEPS_PER_SECOND +
            trackLimitPenaltySeconds(c.limits),
      penaltySeconds: trackLimitPenaltySeconds(c.limits),
      trackLimitWarnings: c.limits.warnings,
      pitStops: c.pit.stops,
      laps,
      bestLapSeconds: bestLapIndex === undefined ? undefined : laps[bestLapIndex]?.seconds,
      bestLapIndex,
    };
  });
  return results.sort((a, b) => a.position - b.position);
}
