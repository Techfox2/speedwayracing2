/**
 * Time trial (prompt 21 part D, docs/game-design/game-modes.md): the player alone on any
 * track, in any series and make, no AI, no tyre wear, lap after lap against the clock and
 * the ghost of their best lap.
 *
 * A time trial is an ordinary one-car race (`createRace` with no opponents), so every rule
 * of a race (laps, checkpoints, track limits, the pit lane) is the same. Its own rules:
 *
 * - **Inputs are quantised** (steering in 1/127 steps, pedals in 1/255 steps) before they
 *   reach the physics, so the ghost, which stores them in a byte each, replays exactly.
 * - **A lap counts** if every checkpoint was passed in order (`LapRecord.valid`) and no
 *   track-limit warning was given during it (a cut lap does not count).
 * - **The ghost** of the best lap is its start state and its inputs; replaying them with
 *   `stepRace` gives the same lap time and the same final car state, bit for bit. A ghost
 *   whose replay no longer gives its lap (the physics or the track changed since it was
 *   driven) is **outdated**: not shown, and replaced by the next valid lap.
 * - **Splits** are the times at the track's checkpoint gates.
 */
import type { CarInput, CarParams, CarState } from "../car/types.js";
import { floor, max } from "../math/index.js";
import { hashCarState } from "../sim/hash.js";
import type { Track } from "../track/types.js";
import { DEFAULT_AI_DIFFICULTY, lapChoices, type RaceConfig } from "./config.js";
import type { LapProgress, LapRecord, TrackPoint } from "./laps.js";
import { NO_PIT, type PitCarState } from "./pit.js";
import { COUNTDOWN_STEPS, type RaceCar, type RaceState, stepRace } from "./race.js";
import { NO_TRACK_LIMITS, type TrackLimitState } from "./track-limits.js";

/** Steps of the quantised steering (each side) and pedals. */
export const TT_STEER_STEPS = 127;
export const TT_PEDAL_STEPS = 255;

function quantise(value: number, steps: number): number {
  return floor(value * steps + 0.5);
}

/**
 * The input a time trial drives with: steering and pedals rounded to a byte each, and the
 * pit service always four tyres (the time trial has no strategy).
 */
export function timeTrialInput(input: CarInput): CarInput {
  return {
    steer: quantise(input.steer, TT_STEER_STEPS) / TT_STEER_STEPS,
    throttle: quantise(input.throttle, TT_PEDAL_STEPS) / TT_PEDAL_STEPS,
    brake: quantise(input.brake, TT_PEDAL_STEPS) / TT_PEDAL_STEPS,
    pitService: "four",
  };
}

/** The race behind a time trial: one car, no AI, no tyre wear, the track's longest run. */
export function timeTrialConfig(trackId: string, carClass: string, make?: string): RaceConfig {
  const choices = lapChoices(trackId, carClass);
  const laps = choices.reduce((a, b) => max(a, b), 1);
  return {
    trackId,
    laps,
    carClass,
    opponents: 0,
    aiDifficulty: DEFAULT_AI_DIFFICULTY,
    seed: 0,
    playerGridSlot: 0,
    tyreWear: 0,
    ...(make === undefined ? {} : { makes: [make] }),
  };
}

/** Which time trial: the track, the series' car class and, in SRL GT, the make. */
export interface TimeTrialKey {
  readonly trackId: string;
  readonly carClass: string;
  readonly make?: string;
}

/** The key's text form, used for personal bests and ghost storage ("track.class[.make]"). */
export function timeTrialId(key: TimeTrialKey): string {
  return [key.trackId, key.carClass, ...(key.make === undefined ? [] : [key.make])].join(".");
}

/** A lap counts: every checkpoint in order and no track-limit warning during it. */
export function timeTrialLapValid(
  record: LapRecord,
  warningsAtStart: number,
  now: number,
): boolean {
  return record.valid && now === warningsAtStart;
}

// ---- Ghost -------------------------------------------------------------------------------

/** Format of a stored ghost (a new format makes older ghosts unreadable, not wrong). */
export const GHOST_FORMAT = 1;

/** What a lap's replay starts from: the car right after it crossed the line. */
interface GhostStart {
  readonly car: CarState;
  readonly point: TrackPoint;
  readonly pit: PitCarState;
  readonly limits: TrackLimitState;
  readonly wrongWaySteps: number;
}

/** A best lap, stored: its start, its inputs and how it ended. */
export interface Ghost {
  readonly format: typeof GHOST_FORMAT;
  readonly trackId: string;
  readonly carClass: string;
  readonly make?: string;
  /** The lap's time in physics steps. */
  readonly lapSteps: number;
  /** The race step at which the lap started (the pit rules count steps). */
  readonly startStep: number;
  /** The start state as JSON (`-0` kept, see `encodeStart`). */
  readonly start: string;
  /** The inputs, run-length coded per channel, in base64 (`encodeInputs`). */
  readonly inputs: string;
  /** `hashCarState` of the car as the lap ended. */
  readonly finalHash: string;
}

/** JSON that keeps negative zero (the physics can tell `-0` from `0`, e.g. in atan2). */
function encodeStart(start: GhostStart): string {
  return JSON.stringify(start, (_k, v: unknown) => (Object.is(v, -0) ? "-0" : v));
}

function decodeStart(text: string): GhostStart {
  return JSON.parse(text, (_k, v: unknown) => (v === "-0" ? -0 : v)) as GhostStart;
}

// Inputs: three channels (steer + 127, throttle, brake), each a list of runs: the value's
// byte and the run's length as a variable-length number (7 bits a byte). Steering changes
// often with a pad, the pedals seldom, so coding them apart keeps the pedals tiny.

function inputBytes(input: CarInput): [number, number, number] {
  return [
    quantise(input.steer, TT_STEER_STEPS) + TT_STEER_STEPS,
    quantise(input.throttle, TT_PEDAL_STEPS),
    quantise(input.brake, TT_PEDAL_STEPS),
  ];
}

function pushLength(out: number[], length: number): void {
  let n = length;
  while (n >= 0x80) {
    out.push((n % 0x80) | 0x80);
    n = floor(n / 0x80);
  }
  out.push(n);
}

/** Codes a lap's inputs (already quantised or not: they are rounded the same way). */
export function encodeInputs(inputs: readonly CarInput[]): string {
  const bytes = inputs.map(inputBytes);
  const out: number[] = [];
  for (let ch = 0; ch < 3; ch++) {
    let i = 0;
    while (i < bytes.length) {
      const value = bytes[i]?.[ch] ?? 0;
      let j = i + 1;
      while (j < bytes.length && bytes[j]?.[ch] === value) j++;
      out.push(value);
      pushLength(out, j - i);
      i = j;
    }
  }
  return toBase64(out);
}

/** The inputs of a coded lap of `steps` steps, or undefined if the code is damaged. */
export function decodeInputs(code: string, steps: number): CarInput[] | undefined {
  const bytes = fromBase64(code);
  if (bytes === undefined) return undefined;
  const channels: number[][] = [[], [], []];
  let at = 0;
  for (const channel of channels) {
    while (channel.length < steps) {
      const value = bytes[at++];
      if (value === undefined) return undefined;
      let length = 0;
      let scale = 1;
      for (;;) {
        const b = bytes[at++];
        if (b === undefined) return undefined;
        length += (b % 0x80) * scale;
        if (b < 0x80) break;
        scale *= 0x80;
      }
      if (length === 0 || channel.length + length > steps) return undefined;
      for (let k = 0; k < length; k++) channel.push(value);
    }
  }
  if (at !== bytes.length) return undefined;
  const [steer, throttle, brake] = channels as [number[], number[], number[]];
  return steer.map((s, i) => ({
    steer: (s - TT_STEER_STEPS) / TT_STEER_STEPS,
    throttle: (throttle[i] ?? 0) / TT_PEDAL_STEPS,
    brake: (brake[i] ?? 0) / TT_PEDAL_STEPS,
    pitService: "four",
  }));
}

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function toBase64(bytes: readonly number[]): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i] ?? 0;
    const b = bytes[i + 1];
    const c = bytes[i + 2];
    const n = a * 0x10000 + (b ?? 0) * 0x100 + (c ?? 0);
    out += B64[floor(n / 0x40000) % 64];
    out += B64[floor(n / 0x1000) % 64];
    out += b === undefined ? "=" : B64[floor(n / 0x40) % 64];
    out += c === undefined ? "=" : B64[n % 64];
  }
  return out;
}

function fromBase64(text: string): number[] | undefined {
  if (text.length % 4 !== 0) return undefined;
  const out: number[] = [];
  for (let i = 0; i < text.length; i += 4) {
    let n = 0;
    let pad = 0;
    for (let k = 0; k < 4; k++) {
      const ch = text[i + k] ?? "";
      if (ch === "=" && i + 4 === text.length && k >= 2) {
        pad++;
        n *= 64;
        continue;
      }
      const v = B64.indexOf(ch);
      if (v < 0 || pad > 0) return undefined;
      n = n * 64 + v;
    }
    out.push(floor(n / 0x10000) % 0x100);
    if (pad < 2) out.push(floor(n / 0x100) % 0x100);
    if (pad < 1) out.push(n % 0x100);
  }
  return out;
}

// ---- Recording ---------------------------------------------------------------------------

/** A lap being recorded: where it started and the inputs so far. */
export interface LapRecording {
  readonly startStep: number;
  readonly start: GhostStart;
  readonly warningsAtStart: number;
  readonly inputs: readonly CarInput[];
}

/** A lap the player has just completed in a time trial. */
export interface TimeTrialLap {
  readonly steps: number;
  readonly valid: boolean;
  /** Steps from the line to each checkpoint gate, in order. */
  readonly splits: readonly number[];
  /** The lap as a ghost (also for an invalid lap: the caller keeps only valid bests). */
  readonly ghost: Ghost;
}

/** The time-trial recorder's state, carried from step to step (pure, like the race). */
export interface TimeTrialRecorder {
  readonly key: TimeTrialKey;
  readonly lap: LapRecording | undefined;
  readonly splits: readonly number[];
}

export function createRecorder(key: TimeTrialKey): TimeTrialRecorder {
  return { key, lap: undefined, splits: [] };
}

function startOf(car: RaceCar): GhostStart {
  return {
    car: car.car,
    point: car.point,
    pit: car.pit,
    limits: car.limits,
    wrongWaySteps: car.progress.wrongWaySteps,
  };
}

function beginLap(car: RaceCar, step: number): LapRecording {
  return { startStep: step, start: startOf(car), warningsAtStart: car.limits.warnings, inputs: [] };
}

/**
 * Records one step of a time trial: `input` is the (quantised) input the step was driven
 * with, `before` and `after` the race around it. Returns the new recorder and the lap the
 * step completed, if it did.
 */
export function recordStep(
  recorder: TimeTrialRecorder,
  input: CarInput,
  before: RaceState,
  after: RaceState,
): { recorder: TimeTrialRecorder; lap?: TimeTrialLap } {
  const car = after.cars[0];
  const was = before.cars[0];
  if (car === undefined || was === undefined) return { recorder };
  // The first lap starts at "go"; recording begins with the state after that step.
  if (recorder.lap === undefined) {
    if (after.phase === "racing" && after.step >= COUNTDOWN_STEPS && !car.finished) {
      return { recorder: { ...recorder, lap: beginLap(car, after.step), splits: [] } };
    }
    return { recorder };
  }
  const recording: LapRecording = { ...recorder.lap, inputs: [...recorder.lap.inputs, input] };
  const splits =
    car.progress.nextCheckpoint > was.progress.nextCheckpoint
      ? [...recorder.splits, after.step - recording.startStep]
      : recorder.splits;
  const record = car.progress.laps[was.progress.laps.length];
  if (record === undefined) return { recorder: { ...recorder, lap: recording, splits } };
  const lap: TimeTrialLap = {
    steps: record.steps,
    valid: timeTrialLapValid(record, recording.warningsAtStart, car.limits.warnings),
    splits,
    ghost: {
      format: GHOST_FORMAT,
      trackId: recorder.key.trackId,
      carClass: recorder.key.carClass,
      ...(recorder.key.make === undefined ? {} : { make: recorder.key.make }),
      lapSteps: record.steps,
      startStep: recording.startStep,
      start: encodeStart(recording.start),
      inputs: encodeInputs(recording.inputs),
      finalHash: hashCarState(car.car),
    },
  };
  const next = car.finished ? undefined : beginLap(car, after.step);
  return { recorder: { ...recorder, lap: next, splits: [] }, lap };
}

// ---- Replay ------------------------------------------------------------------------------

/** A ghost's lap, replayed: the car on each step and the splits. */
export interface GhostReplay {
  /** The car before the lap's first step (index 0) and after each step (1..lapSteps). */
  readonly cars: readonly CarState[];
  readonly splits: readonly number[];
}

const PROGRESS_AT_LINE = (step: number, wrongWaySteps: number): LapProgress => ({
  lapsCompleted: 0,
  nextCheckpoint: 1,
  missedCheckpoint: false,
  lapStartStep: step,
  laps: [],
  wrongWaySteps,
});

/**
 * Replays a ghost. Undefined if it is damaged or **outdated**: its replay does not end its
 * lap in the same number of steps with the same car state (the physics or the track have
 * changed since it was driven).
 */
export function replayGhost(
  ghost: Ghost,
  track: Track,
  params: CarParams,
): GhostReplay | undefined {
  if (ghost.format !== GHOST_FORMAT || track.def.id !== ghost.trackId) return undefined;
  const inputs = decodeInputs(ghost.inputs, ghost.lapSteps);
  if (inputs === undefined) return undefined;
  let start: GhostStart;
  try {
    start = decodeStart(ghost.start);
  } catch {
    return undefined;
  }
  const config = timeTrialConfig(ghost.trackId, ghost.carClass, ghost.make);
  const car: RaceCar = {
    id: 0,
    driver: { kind: "human" },
    car: start.car,
    point: start.point,
    progress: PROGRESS_AT_LINE(ghost.startStep, start.wrongWaySteps),
    finished: false,
    dnf: false,
    finishStep: undefined,
    draft: 0,
    contacts: 0,
    limits: start.limits ?? NO_TRACK_LIMITS,
    pit: start.pit ?? NO_PIT,
    pitPlan: undefined,
    pitMark: undefined,
  };
  let race: RaceState = {
    config,
    phase: "racing",
    step: ghost.startStep,
    cars: [car],
    flagStep: undefined,
    contacts: [],
  };
  const cars: CarState[] = [start.car];
  const splits: number[] = [];
  for (const input of inputs) {
    const before = race.cars[0]?.progress.nextCheckpoint ?? 0;
    race = stepRace(race, [input], track, params);
    const now = race.cars[0];
    if (now === undefined) return undefined;
    if (now.progress.nextCheckpoint > before) splits.push(race.step - ghost.startStep);
    cars.push(now.car);
    if (now.progress.laps.length > 0 && cars.length - 1 < inputs.length) return undefined;
  }
  const end = race.cars[0];
  const record = end?.progress.laps[0];
  if (end === undefined || record?.steps !== ghost.lapSteps) return undefined;
  if (hashCarState(end.car) !== ghost.finalHash) return undefined;
  return { cars, splits };
}

/** Reads a stored ghost (undefined for anything that is not one). */
export function parseGhost(text: string | null): Ghost | undefined {
  if (text === null) return undefined;
  try {
    const g = JSON.parse(text) as Partial<Ghost>;
    const ok =
      g.format === GHOST_FORMAT &&
      typeof g.trackId === "string" &&
      typeof g.carClass === "string" &&
      (g.make === undefined || typeof g.make === "string") &&
      Number.isInteger(g.lapSteps) &&
      (g.lapSteps ?? 0) > 0 &&
      Number.isInteger(g.startStep) &&
      typeof g.start === "string" &&
      typeof g.inputs === "string" &&
      typeof g.finalHash === "string";
    return ok ? (g as Ghost) : undefined;
  } catch {
    return undefined;
  }
}

/** Storage key of a time trial's ghost (one per track, series and make). */
export function ghostKey(key: TimeTrialKey): string {
  return `ghost.${timeTrialId(key)}`;
}
