/**
 * Audio CPU benchmark for the e2e tests (prompt 18 part B). The audio thread: a busy race mix
 * (the player's engine, every AI voice, tyre squeal, kerb, wind, crowd and the limiter beep) is
 * set up by a few frames and rendered into an OfflineAudioContext in one go, as fast as the
 * browser can; render time over audio time is the share of one core the audio thread needs
 * for that mix. (Feeding a frame every 1/30 s through `suspend()` would time the round trips
 * to the main thread instead of the audio.) The main thread: the time of one frame's
 * `RaceSounds.update`, measured on a second graph that is never rendered. Only in the e2e
 * build (./hooks.ts).
 */
import { Surface } from "@game/shared";
import { type AudioCar, type RaceAudioFrame, RaceSounds } from "../audio/race-sounds.js";
import { makeNoise } from "../audio/synth.js";

export interface AudioBenchmark {
  /** Audio rendered, s, and the wall-clock time it took, ms. */
  readonly audioSeconds: number;
  readonly renderMs: number;
  /** Main-thread time of one RaceSounds.update, µs (averaged over the frames). */
  readonly updateMicroseconds: number;
  /** Engine voices sounding during the render. */
  readonly voices: number;
}

const RATE = 48_000;
/** One frame's time step, s. */
const FRAME_SECONDS = 1 / 30;

/** A pack of `cars` stock cars around an oval's straight, the player in the middle, at speed. */
function frameAt(t: number, cars: number): RaceAudioFrame {
  const list: AudioCar[] = [];
  for (let i = 0; i < cars; i++) {
    const speed = 70 + 3 * Math.sin(t + i);
    list.push({
      x: 40 * t + (i - cars / 2) * 9,
      y: (i % 2) * 4,
      vx: speed,
      vy: 0,
      heading: 0,
      speed,
      carClass: "stock",
      topSpeed: 82,
      ...(i === Math.floor(cars / 2) ? { throttle: 1 } : {}),
    });
  }
  return {
    cars: list,
    player: Math.floor(cars / 2),
    countdown: 0,
    finished: false,
    // A long slide with the squeal on, on a kerb, in a draft, by the grandstand.
    slip: { front: 0.12, rear: 0.1 },
    wheelSlip: { front: 0, rear: 0 },
    surface: Surface.Kerb,
    wallContact: false,
    contacts: 0,
    draft: 0.5,
    lapDistance: 0,
    trackLength: 2400,
    limiter: true,
    service: undefined,
  };
}

/** A race's sounds on `ctx`, into a bus at half level (the master volume's default range). */
function raceSounds(ctx: OfflineAudioContext): RaceSounds {
  const bus = ctx.createGain();
  bus.gain.value = 0.5;
  bus.connect(ctx.destination);
  return new RaceSounds(ctx, bus, bus, makeNoise(ctx));
}

export async function audioBenchmark(seconds: number, cars = 12): Promise<AudioBenchmark> {
  // The audio thread: the graph after a few frames (voices assigned, every sound on), rendered.
  const ctx = new OfflineAudioContext(2, Math.round(seconds * RATE), RATE);
  const sounds = raceSounds(ctx);
  for (let i = 0; i < 5; i++) sounds.update(frameAt(i * FRAME_SECONDS, cars), FRAME_SECONDS);
  const voices = sounds.voices;
  const started = performance.now();
  await ctx.startRendering();
  const renderMs = performance.now() - started;
  sounds.dispose();

  // The main thread: one update per frame, for the same length of race.
  const frames = Math.round(seconds / FRAME_SECONDS);
  const timed = raceSounds(new OfflineAudioContext(2, RATE, RATE));
  const updateStarted = performance.now();
  for (let i = 0; i < frames; i++) timed.update(frameAt(i * FRAME_SECONDS, cars), FRAME_SECONDS);
  const updateMs = performance.now() - updateStarted;
  timed.dispose();
  return {
    audioSeconds: seconds,
    renderMs,
    updateMicroseconds: (updateMs * 1000) / frames,
    voices,
  };
}
