/**
 * The drafting benchmark: fixed two- and three-car runs on the proving oval whose results
 * the draft tests check (targets D1–D3, docs/game-design/cars.md) and `pnpm bench:handling`
 * prints. The cars use the test driver (./driver.ts), plus simple gap keeping and pull-out
 * rules. Not game AI and not part of the public API of @game/shared.
 */
import { resolveContacts } from "../car/contact.js";
import { computeDrafts } from "../car/draft.js";
import { stepCar } from "../car/physics.js";
import { createCarState } from "../car/state.js";
import { STOCK_CAR } from "../car/stock.js";
import type { CarInput, CarParams, CarState } from "../car/types.js";
import { clamp, cos, max, min, sin } from "../math/index.js";
import { STEPS_PER_SECOND } from "../sim/timestep.js";
import { PROVING_OVAL, PROVING_OVAL_LAYOUT } from "../track/proving-oval.js";
import { buildTrack, projectToTrack, startLineCrossing } from "../track/track.js";
import type { Track } from "../track/types.js";
import { type DriverSetup, driverInput, laneSetup, type ThrottlePlan } from "./driver.js";

/**
 * The stretch of the proving oval the straight runs use (track distance, m): from half way
 * along turn 1's exit spiral to half way along turn 2's entry spiral, where the curvature
 * is under half the turn's. It is 400 m, as long as the back straight was before the turns
 * had spirals (prompt 06), so D1 and D2 measure the same thing. "The turn" below is its
 * end.
 */
const HALF_SPIRAL = PROVING_OVAL_LAYOUT.spiralLength / 2;
const DRAFT_STRAIGHT_START = PROVING_OVAL_LAYOUT.backStraightStart - HALF_SPIRAL;
export const DRAFT_STRAIGHT_END = PROVING_OVAL_LAYOUT.backStraightEnd + HALF_SPIRAL;
const TURN_APEX = PROVING_OVAL_LAYOUT.turn2Apex;
/**
 * Throttle plan of the drafting runs: flat on the straights and, from 1 s before a turn,
 * no faster than 78 m/s, a little under the ~80 m/s the centre lane holds (B4). Flat out
 * alone is the fastest solo lap (B1), but a drafting car arrives faster than top speed:
 * in traffic the driver has to manage the speed into the turn.
 */
export const LINE_PLAN: ThrottlePlan = {
  kind: "lift",
  turnThrottle: 1,
  anticipationSeconds: 1,
  turnSpeedCap: 78,
};
/** Lateral target of a car that pulls out to pass (to the outside of the lead car). */
const PASS_LATERAL = 3.5;
/** Gap at which a closing car pulls out rather than run into the car ahead, m. */
const PULL_OUT_GAP = 2;
/** Gap a following car keeps by lifting, m (bumper to bumper). */
const FOLLOW_GAP = 1;
/** Gap kept by the cars of a drafting line (D3), m. */
const LINE_GAP = 3;
/** Gap-keeping controller of the benchmark followers. */
const FOLLOW_GAP_GAIN = 0.8;
const FOLLOW_SPEED_GAIN = 1;
/** Car lengths tried by D1. */
export const D1_GAPS = [1, 1.5, 2] as const;
/** Laps timed in the D3 line runs (after one warm-up lap). */
const LINE_TIMED_LAPS = 2;
const LINE_MAX_SECONDS = 200;

/** Controller of one benchmark car: input from its own state and everyone's states. */
type Controller = (self: CarState, s: number, cars: readonly CarState[]) => CarInput;

/** The reference (solo) driver: centre lane, flat out (the fastest solo lap, B1). */
const reference = laneSetup("centre", { kind: "flat" });

/** Runs cars with drafting and contact (as stepRace does) until `stop` says so. */
function runCars(
  track: Track,
  params: CarParams,
  start: readonly CarState[],
  controllers: readonly Controller[],
  stop: (cars: readonly CarState[], s: readonly number[], step: number) => boolean,
  maxSteps: number,
): { cars: CarState[]; s: number[]; steps: number; contacts: number } {
  let contacts = 0;
  let cars = [...start];
  let s = cars.map((c) => projectToTrack(track, c.x, c.y).s);
  for (let step = 1; step <= maxSteps; step++) {
    const drafts = computeDrafts(cars, params);
    const inputs = cars.map((c, i) => (controllers[i] as Controller)(c, s[i] as number, cars));
    const stepped = cars.map((c, i) =>
      stepCar(c, inputs[i] as CarInput, params, track, drafts.dragFactor[i]),
    );
    const resolved = resolveContacts(stepped, params, track);
    cars = resolved.cars;
    contacts += resolved.contacts.length;
    s = cars.map((c) => projectToTrack(track, c.x, c.y).s);
    if (stop(cars, s, step)) return { cars, s, steps: step, contacts };
  }
  return { cars, s, steps: maxSteps, contacts };
}

/** State of the reference driver (centre lane, flat out) arriving at track distance `s` on its second lap. */
function referenceStateAt(track: Track, params: CarParams, s: number): CarState {
  let car = createCarState(track, 0);
  let prevS = 0;
  let lap = 0;
  for (let step = 0; step < 120 * STEPS_PER_SECOND; step++) {
    car = stepCar(car, driverInput(car, track, reference), params, track);
    const here = projectToTrack(track, car.x, car.y).s;
    if (startLineCrossing(track, prevS, here) === 1) lap++;
    prevS = here;
    if (lap === 1 && here >= s) return car;
  }
  throw new Error("reference driver did not reach the back straight");
}

/** The same state moved `back` metres backwards along its heading. */
function behind(car: CarState, back: number): CarState {
  return { ...car, x: car.x - cos(car.heading) * back, y: car.y - sin(car.heading) * back };
}

/** Gap from the car ahead's tail to this car's nose, along the track, m. */
function gapTo(sAhead: number, s: number, params: CarParams): number {
  return sAhead - s - 2 * params.halfLength;
}

/** Throttle (and brake) that keeps `gap` metres behind the car ahead. */
function keepGap(base: CarInput, car: CarState, ahead: CarState, gap: number, target: number) {
  const desired = ahead.speed + FOLLOW_GAP_GAIN * (gap - target);
  const throttle = min(
    base.throttle,
    clamp(base.throttle + FOLLOW_SPEED_GAIN * (desired - car.speed), 0, 1),
  );
  const brake = clamp((car.speed - desired - 3) * 0.2, 0, 1);
  return { ...base, throttle, brake };
}

export interface StraightResult {
  readonly name: string;
  /** Starting gap, car lengths. */
  readonly startLengths: number;
  /** Track distance where the trailing car pulled out, or undefined. */
  readonly pulledOutAt: number | undefined;
  /**
   * Gap from the lead car's tail to the trailing car's nose when the lead car reaches the
   * turn, m. Negative = nose past the other car's tail; see alongside() and passed().
   */
  readonly gapAtTurn: number;
  /** The same gap when the lead car reaches the middle of the following turn, m. */
  readonly gapAtApex: number;
  /** Highest speed of the trailing car, m/s. */
  readonly topSpeed: number;
}

/** Alongside: the trailing car's nose is level with the middle of the other car or further. */
export function alongside(gap: number, params: CarParams): boolean {
  return gap <= -params.halfLength;
}

/** Pass complete: the trailing car's middle is ahead of the other car's, so it leads. */
export function passed(gap: number, params: CarParams): boolean {
  return gap <= -2 * params.halfLength;
}

type PullOut = "never" | "closing" | { readonly at: number };

/**
 * Two cars in the centre lane at the start of the straight stretch, the trailing one
 * `lengths` car lengths behind. Both drive LINE_PLAN (flat on the straight, turn speed
 * capped). The trailing car either keeps its foot down until it pulls out ("closing": when
 * within PULL_OUT_GAP) or holds station FOLLOW_GAP behind until it pulls out at a fixed
 * point, or never. Pulling out = moving to the outside (PASS_LATERAL) for the rest of the
 * run. The run ends when the lead car reaches the middle of the next turn.
 */
function straightRun(
  track: Track,
  params: CarParams,
  name: string,
  lengths: number,
  pullOut: PullOut,
): StraightResult {
  const lead = referenceStateAt(track, params, DRAFT_STRAIGHT_START + 5);
  const trailing = behind(lead, 2 * params.halfLength + lengths * 2 * params.halfLength);
  const centre = laneSetup("centre", LINE_PLAN);
  const outside: DriverSetup = {
    ...centre,
    straightLateral: PASS_LATERAL,
    turnLateral: PASS_LATERAL,
  };
  let pulledOutAt: number | undefined;
  let topSpeed = 0;
  let gapAtTurn: number | undefined;
  const controllers: Controller[] = [
    (self) => driverInput(self, track, centre),
    (self, s, cars) => {
      const ahead = cars[0] as CarState;
      const sAhead = projectToTrack(track, ahead.x, ahead.y).s;
      const gap = gapTo(sAhead, s, params);
      if (pulledOutAt === undefined && pullOut !== "never") {
        const trigger = pullOut === "closing" ? gap < PULL_OUT_GAP : s >= pullOut.at;
        if (trigger) pulledOutAt = s;
      }
      topSpeed = max(topSpeed, self.speed);
      if (pulledOutAt !== undefined) return driverInput(self, track, outside);
      const own = driverInput(self, track, centre);
      // A closing car keeps its foot down until it pulls out; the others hold station.
      return pullOut === "closing" ? own : keepGap(own, self, ahead, gap, FOLLOW_GAP);
    },
  ];
  const end = runCars(
    track,
    params,
    [lead, trailing],
    controllers,
    (_cars, s) => {
      const s0 = s[0] as number;
      if (gapAtTurn === undefined && s0 >= DRAFT_STRAIGHT_END) {
        gapAtTurn = gapTo(s0, s[1] as number, params);
      }
      return s0 >= TURN_APEX;
    },
    30 * STEPS_PER_SECOND,
  );
  return {
    name,
    startLengths: lengths,
    pulledOutAt,
    gapAtTurn: gapAtTurn ?? Number.NaN,
    gapAtApex: gapTo(end.s[0] as number, end.s[1] as number, params),
    topSpeed,
  };
}

export interface LineResult {
  readonly cars: number;
  /** Mean lap time of the lead car / of the last car over the timed laps, s. */
  readonly leadLapTime: number;
  readonly lastLapTime: number;
  /** Car-to-car contact steps (pairs touching, summed over steps). */
  readonly contacts: number;
}

/**
 * A line of `count` cars in the centre lane driving `plan` (LINE_PLAN), each keeping LINE_GAP
 * behind the one ahead: one standing-start warm-up lap, then LINE_TIMED_LAPS timed laps.
 */
export function lineRun(
  track: Track,
  params: CarParams,
  count: number,
  plan: ThrottlePlan = LINE_PLAN,
): LineResult {
  const setup = laneSetup("centre", plan);
  const start: CarState[] = [];
  for (let i = 0; i < count; i++) {
    // All cars start just past the line, so each times the same laps.
    start.push(createCarState(track, 3 + (count - 1 - i) * (2 * params.halfLength + LINE_GAP)));
  }
  const prev = start.map((c) => projectToTrack(track, c.x, c.y).s);
  const crossings = start.map(() => 0);
  const timedStart = start.map(() => 0);
  const timedEnd = start.map(() => 0);
  const controllers: Controller[] = start.map((_, i) => (self, s, cars) => {
    const base = driverInput(self, track, setup);
    if (i === 0) return base;
    const ahead = cars[i - 1] as CarState;
    let sAhead = projectToTrack(track, ahead.x, ahead.y).s;
    if (sAhead < s - track.length / 2) sAhead += track.length;
    return keepGap(base, self, ahead, gapTo(sAhead, s, params), LINE_GAP);
  });
  const end = runCars(
    track,
    params,
    start,
    controllers,
    (cars, s, step) => {
      for (let i = 0; i < cars.length; i++) {
        if (startLineCrossing(track, prev[i] as number, s[i] as number) === 1) {
          crossings[i] = (crossings[i] as number) + 1;
          if (crossings[i] === 1) timedStart[i] = step;
          if (crossings[i] === LINE_TIMED_LAPS + 1) timedEnd[i] = step;
        }
        prev[i] = s[i] as number;
      }
      return timedEnd.every((t) => t > 0);
    },
    LINE_MAX_SECONDS * STEPS_PER_SECOND,
  );
  const lap = (i: number) =>
    ((timedEnd[i] as number) - (timedStart[i] as number)) / STEPS_PER_SECOND / LINE_TIMED_LAPS;
  return { cars: count, leadLapTime: lap(0), lastLapTime: lap(count - 1), contacts: end.contacts };
}

export interface DraftBenchmark {
  /** D1: per starting gap, with and without drafting (pull out when closing). */
  readonly close: readonly { readonly draft: StraightResult; readonly noDraft: StraightResult }[];
  /** D2: a late pull-out with a run, and the same car on the bumper without a run. */
  readonly passWithRun: StraightResult;
  readonly pullOutNoRun: StraightResult;
  readonly stayBehindNoRun: StraightResult;
  /** D3: lines of 1, 2, 3 and 4 cars. */
  readonly lines: readonly LineResult[];
}

/** A late pull-out: within the last 250 m of the 400 m stretch. */
export const LATE_PULL_OUT = DRAFT_STRAIGHT_END - 250;
/** Starting gap of the D2 run, car lengths: far enough back that the run is built late. */
export const D2_RUN_LENGTHS = 2;

export function runDraftBenchmark(
  track: Track = buildTrack(PROVING_OVAL),
  params: CarParams = STOCK_CAR,
): DraftBenchmark {
  const noDraftParams: CarParams = { ...params, draftStrength: 0 };
  return {
    close: D1_GAPS.map((lengths) => ({
      draft: straightRun(track, params, `D1 ${lengths} lengths`, lengths, "closing"),
      noDraft: straightRun(
        track,
        noDraftParams,
        `D1 ${lengths} lengths, no draft`,
        lengths,
        "closing",
      ),
    })),
    passWithRun: straightRun(track, params, "D2 run, late pull-out", D2_RUN_LENGTHS, "closing"),
    pullOutNoRun: straightRun(track, params, "D2 no run, pull out", 1, {
      at: DRAFT_STRAIGHT_START,
    }),
    stayBehindNoRun: straightRun(track, params, "D2 no run, stay behind", 1, "never"),
    lines: [1, 2, 3, 4].map((n) => lineRun(track, params, n)),
  };
}
