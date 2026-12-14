/**
 * The menu music (prompt 18 part B): a short original loop made in code, played on the menus
 * and faded out when a race starts. Eight bars at 116 beats a minute in E minor (about 16.6 s):
 * a syncopated sawtooth bass, short square-wave chord stabs on the off-beats, a sine kick, a
 * noise snare and hi-hats, and an arpeggio in the second half. The notes below are ours.
 */
import { burst, tone } from "./synth.js";

type Ctx = BaseAudioContext;

export const MUSIC_BPM = 116;
const STEPS_PER_BAR = 16;
/** Schedule notes this far ahead of the audio clock, s. */
const LOOKAHEAD = 0.25;

/** Per bar: the bass root (MIDI note) and the chord (MIDI notes). */
const BARS: readonly { readonly root: number; readonly chord: readonly number[] }[] = [
  { root: 40, chord: [64, 67, 71] }, // E minor
  { root: 40, chord: [64, 67, 71] },
  { root: 36, chord: [60, 64, 67] }, // C
  { root: 36, chord: [60, 64, 67] },
  { root: 43, chord: [62, 67, 71] }, // G
  { root: 43, chord: [62, 67, 71] },
  { root: 38, chord: [62, 66, 69] }, // D
  { root: 35, chord: [59, 62, 66] }, // B minor
];

/** Bass hits per bar (16th steps), with an octave jump on the starred ones. */
const BASS_STEPS = [0, 3, 6, 8, 11, 14];
const BASS_OCTAVE = new Set([6, 14]);
const STAB_STEPS = new Set([2, 7, 10]);
const ARP = [0, 1, 2, 1];

export const LOOP_STEPS = BARS.length * STEPS_PER_BAR;
export const LOOP_SECONDS = (LOOP_STEPS * 60) / MUSIC_BPM / 4;

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

export class MenuMusic {
  private step = 0;
  private nextTime = 0;
  private running = false;

  constructor(
    private readonly ctx: Ctx,
    private readonly out: AudioNode,
    private readonly noise: AudioBuffer,
  ) {}

  get playing(): boolean {
    return this.running;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.step = 0;
    this.nextTime = this.ctx.currentTime + 0.08;
  }

  stop(): void {
    this.running = false;
  }

  /** Schedules the notes due in the next `LOOKAHEAD` seconds (call every frame). */
  update(): void {
    if (!this.running) return;
    const now = this.ctx.currentTime;
    // After a long gap (a suspended context, a slow frame) start again from now.
    if (this.nextTime < now - 0.1) this.nextTime = now + 0.02;
    const stepSeconds = 60 / MUSIC_BPM / 4;
    while (this.nextTime < now + LOOKAHEAD) {
      this.play(this.step, this.nextTime - now);
      this.nextTime += stepSeconds;
      this.step = (this.step + 1) % LOOP_STEPS;
    }
  }

  private play(step: number, delay: number): void {
    const { ctx, out, noise } = this;
    const bar = BARS[Math.floor(step / STEPS_PER_BAR)];
    if (!bar) return;
    const s = step % STEPS_PER_BAR;
    const stepSeconds = 60 / MUSIC_BPM / 4;
    // Kick on the beats 1 and 3, snare on 2 and 4, hats on the off-beat eighths.
    if (s === 0 || s === 8) {
      tone(ctx, out, { type: "sine", frequency: 140, to: 44, duration: 0.24, level: 0.55, delay });
    }
    if (s === 4 || s === 12) {
      burst(ctx, out, noise, {
        type: "bandpass",
        frequency: 1900,
        q: 0.7,
        duration: 0.14,
        level: 0.22,
        delay,
      });
    }
    if (s % 2 === 0) {
      burst(ctx, out, noise, {
        type: "highpass",
        frequency: 8000,
        duration: s % 4 === 2 ? 0.05 : 0.025,
        level: s % 4 === 2 ? 0.07 : 0.035,
        delay,
      });
    }
    if (BASS_STEPS.includes(s)) {
      const note = bar.root + (BASS_OCTAVE.has(s) ? 12 : 0);
      tone(ctx, out, {
        type: "sawtooth",
        frequency: hz(note),
        duration: stepSeconds * 2.2,
        level: 0.16,
        delay,
        attack: 0.006,
      });
    }
    if (STAB_STEPS.has(s)) {
      for (const n of bar.chord) {
        tone(ctx, out, {
          type: "square",
          frequency: hz(n),
          duration: stepSeconds * 1.4,
          level: 0.035,
          delay,
        });
      }
    }
    // The second half: an arpeggio of the chord an octave up, on the eighths.
    if (step >= LOOP_STEPS / 2 && s % 2 === 0) {
      const n = bar.chord[ARP[(s / 2) % ARP.length] ?? 0] ?? bar.chord[0] ?? 64;
      tone(ctx, out, {
        type: "triangle",
        frequency: hz(n + 12),
        duration: stepSeconds * 1.6,
        level: 0.06,
        delay,
      });
    }
  }
}
