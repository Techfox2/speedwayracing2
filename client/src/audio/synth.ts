/**
 * The game's sounds, synthesised with the Web Audio API (prompt 18 part B): no sound files.
 * Each builder takes a context and an output node, so the same code runs in the game's
 * AudioContext and in an OfflineAudioContext (the CPU measurement in tests/e2e).
 * What each sound is made of: docs/art-and-audio/audio-guide.md.
 */
import { type EngineProfile, engineCutoff, firingHz } from "./profiles.js";

type Ctx = BaseAudioContext;

/** Seconds of noise in the shared noise buffers (looped). */
const NOISE_SECONDS = 2;

/** White noise, and a "crackle" of sparse decaying clicks (gravel), made once per context. */
export function makeNoise(ctx: Ctx): { white: AudioBuffer; crackle: AudioBuffer } {
  const length = Math.floor(ctx.sampleRate * NOISE_SECONDS);
  const white = ctx.createBuffer(1, length, ctx.sampleRate);
  const crackle = ctx.createBuffer(1, length, ctx.sampleRate);
  const w = white.getChannelData(0);
  const c = crackle.getChannelData(0);
  // A small deterministic generator: the same noise every time (no Math.random in audio).
  let seed = 3_107_613;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
  let env = 0;
  for (let i = 0; i < length; i++) {
    w[i] = rand() * 2 - 1;
    if (rand() < 0.0016) env = 0.6 + 0.4 * rand();
    env *= 0.985;
    c[i] = env * (rand() * 2 - 1);
  }
  return { white, crackle };
}

function noiseSource(ctx: Ctx, buffer: AudioBuffer): AudioBufferSourceNode {
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  return src;
}

/** A soft clipper: tanh with `drive` 0 (almost clean) .. 1 (raspy). */
function clipper(ctx: Ctx, drive: number): WaveShaperNode {
  const shaper = ctx.createWaveShaper();
  const n = 1024;
  const curve = new Float32Array(n);
  const k = 1 + drive * 9;
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = Math.tanh(k * x) / Math.tanh(k);
  }
  shaper.curve = curve;
  shaper.oversample = "none";
  return shaper;
}

/** Smoothly moves a parameter to a value (time constant `tau`, s). */
export function glide(param: AudioParam, value: number, ctx: Ctx, tau = 0.03): void {
  param.setTargetAtTime(value, ctx.currentTime, tau);
}

/**
 * One engine: the firing note (sawtooth), a sub-octave (square) and an octave (sawtooth),
 * mixed per profile, soft-clipped, low-passed (the throttle opens the filter) and wobbled by a
 * slow amplitude "lope", then panned. Four oscillators (three tones and the lope), a clipper,
 * a filter, six gains and a panner.
 */
export class EngineVoice {
  private readonly oscMain: OscillatorNode;
  private readonly oscSub: OscillatorNode;
  private readonly oscOct: OscillatorNode;
  private readonly lope: OscillatorNode;
  private readonly lopeDepth: GainNode;
  private readonly filter: BiquadFilterNode;
  private readonly amp: GainNode;
  private readonly out: GainNode;
  private readonly panner: StereoPannerNode;
  private readonly mixMain: GainNode;
  private readonly mixSub: GainNode;
  private readonly mixOct: GainNode;
  private readonly shaperIn: GainNode;
  private shaper: WaveShaperNode;
  profile: EngineProfile;

  constructor(
    private readonly ctx: Ctx,
    destination: AudioNode,
    profile: EngineProfile,
  ) {
    this.profile = profile;
    const osc = (type: OscillatorType) => {
      const o = ctx.createOscillator();
      o.type = type;
      return o;
    };
    this.oscMain = osc("sawtooth");
    this.oscSub = osc("square");
    this.oscOct = osc("sawtooth");
    this.oscOct.detune.value = 7;
    this.lope = osc("sine");
    this.mixMain = ctx.createGain();
    this.mixSub = ctx.createGain();
    this.mixOct = ctx.createGain();
    this.shaperIn = ctx.createGain();
    this.shaper = clipper(ctx, profile.drive);
    this.filter = ctx.createBiquadFilter();
    this.filter.type = "lowpass";
    this.amp = ctx.createGain();
    this.lopeDepth = ctx.createGain();
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.panner = ctx.createStereoPanner();
    this.oscMain.connect(this.mixMain).connect(this.shaperIn);
    this.oscSub.connect(this.mixSub).connect(this.shaperIn);
    this.oscOct.connect(this.mixOct).connect(this.shaperIn);
    this.shaperIn.connect(this.shaper).connect(this.filter).connect(this.amp);
    this.lope.connect(this.lopeDepth).connect(this.amp.gain);
    this.amp.connect(this.out).connect(this.panner).connect(destination);
    this.applyProfile(profile);
    for (const o of [this.oscMain, this.oscSub, this.oscOct, this.lope]) o.start();
  }

  /** Switches to another car's engine (a voice moves between AI cars). */
  applyProfile(profile: EngineProfile): void {
    this.profile = profile;
    this.mixMain.gain.value = profile.mix.main;
    this.mixSub.gain.value = profile.mix.sub;
    this.mixOct.gain.value = profile.mix.octave;
    this.shaperIn.gain.value = 0.6 + profile.drive;
    this.shaper.disconnect();
    this.shaperIn.disconnect();
    this.shaper = clipper(this.ctx, profile.drive);
    this.shaperIn.connect(this.shaper).connect(this.filter);
    this.filter.Q.value = profile.resonance;
    this.amp.gain.value = 1 - profile.lope.depth;
    this.lopeDepth.gain.value = profile.lope.depth;
  }

  /**
   * Sets the engine's pitch, load and level. `level` 0..1 (silent .. full), `pan` −1..1,
   * `pitch` a factor on the frequency (Doppler). `jump` sets the pitch at once (a new car).
   */
  set(rpm: number, throttle: number, level: number, pan = 0, pitch = 1, jump = false): void {
    const f = firingHz(this.profile, rpm) * pitch;
    const t = this.ctx.currentTime;
    const freq = (param: AudioParam, value: number) => {
      if (jump) param.setValueAtTime(value, t);
      else param.setTargetAtTime(value, t, 0.025);
    };
    freq(this.oscMain.frequency, f);
    freq(this.oscSub.frequency, f / 2);
    freq(this.oscOct.frequency, f * 2);
    freq(this.lope.frequency, Math.max(0.5, f * this.profile.lope.ratio));
    glide(this.filter.frequency, engineCutoff(this.profile, rpm, throttle), this.ctx, 0.04);
    // Off the throttle an engine is quieter but never silent (overrun).
    const loudness = this.profile.level * (0.45 + 0.55 * throttle);
    glide(this.out.gain, level * loudness * 0.32, this.ctx, jump ? 0.01 : 0.05);
    glide(this.panner.pan, pan, this.ctx, 0.05);
  }

  /** A short dip at a gear change. */
  shiftDip(): void {
    const t = this.ctx.currentTime;
    const g = this.out.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(g.value * 0.35, t + 0.03);
    g.linearRampToValueAtTime(g.value, t + 0.12);
  }

  silence(): void {
    glide(this.out.gain, 0, this.ctx, 0.08);
  }

  /** Stops the oscillators and leaves the graph (the voice can't be used again). */
  stop(): void {
    for (const o of [this.oscMain, this.oscSub, this.oscOct, this.lope]) o.stop();
    this.panner.disconnect();
  }
}

/**
 * A looping noise-based sound with a filter and a level: wind, crowd, kerb rumble, gravel,
 * wall scrape. Optional amplitude modulation (an LFO on the level) for rumbles and murmur.
 */
export class NoiseLoop {
  readonly filter: BiquadFilterNode;
  readonly gain: GainNode;
  private readonly src: AudioBufferSourceNode;
  private readonly lfo: OscillatorNode | undefined;
  private readonly lfoDepth: GainNode | undefined;

  constructor(
    private readonly ctx: Ctx,
    destination: AudioNode,
    buffer: AudioBuffer,
    options: {
      type: BiquadFilterType;
      frequency: number;
      q?: number;
      lfo?: { type: OscillatorType; frequency: number; depth: number };
    },
  ) {
    this.src = noiseSource(ctx, buffer);
    this.filter = ctx.createBiquadFilter();
    this.filter.type = options.type;
    this.filter.frequency.value = options.frequency;
    this.filter.Q.value = options.q ?? 0.7;
    const body = ctx.createGain();
    this.gain = ctx.createGain();
    this.gain.gain.value = 0;
    this.src.connect(this.filter).connect(body).connect(this.gain).connect(destination);
    if (options.lfo) {
      this.lfo = ctx.createOscillator();
      this.lfo.type = options.lfo.type;
      this.lfo.frequency.value = options.lfo.frequency;
      this.lfoDepth = ctx.createGain();
      this.lfoDepth.gain.value = options.lfo.depth;
      body.gain.value = 1 - options.lfo.depth;
      this.lfo.connect(this.lfoDepth).connect(body.gain);
      this.lfo.start();
    }
    this.src.start();
  }

  set(level: number, tau = 0.08): void {
    glide(this.gain.gain, level, this.ctx, tau);
  }

  setFilter(frequency: number, tau = 0.08): void {
    glide(this.filter.frequency, frequency, this.ctx, tau);
  }

  setLfo(frequency: number): void {
    if (this.lfo) glide(this.lfo.frequency, frequency, this.ctx, 0.05);
  }

  setRate(rate: number): void {
    glide(this.src.playbackRate, rate, this.ctx, 0.05);
  }

  stop(): void {
    this.src.stop();
    this.lfo?.stop();
    this.gain.disconnect();
  }
}

/**
 * Tyre squeal: two detuned triangle tones with a quick vibrato through a resonant band-pass,
 * over a little band-passed noise; the pitch rises a touch with the slide.
 */
export class Squeal {
  private readonly a: OscillatorNode;
  private readonly b: OscillatorNode;
  private readonly gain: GainNode;
  private readonly hiss: NoiseLoop;
  private readonly oscillators: OscillatorNode[];

  constructor(
    private readonly ctx: Ctx,
    destination: AudioNode,
    noise: AudioBuffer,
  ) {
    this.gain = ctx.createGain();
    this.gain.gain.value = 0;
    const band = ctx.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = 1500;
    band.Q.value = 3;
    this.a = ctx.createOscillator();
    this.b = ctx.createOscillator();
    this.a.type = "triangle";
    this.b.type = "triangle";
    this.a.frequency.value = 1180;
    this.b.frequency.value = 1730;
    const vibrato = ctx.createOscillator();
    vibrato.frequency.value = 7.5;
    const vibratoDepth = ctx.createGain();
    vibratoDepth.gain.value = 35;
    vibrato.connect(vibratoDepth);
    vibratoDepth.connect(this.a.frequency);
    vibratoDepth.connect(this.b.frequency);
    this.a.connect(band);
    this.b.connect(band);
    band.connect(this.gain).connect(destination);
    this.hiss = new NoiseLoop(ctx, destination, noise, {
      type: "bandpass",
      frequency: 2600,
      q: 1.5,
    });
    this.oscillators = [this.a, this.b, vibrato];
    for (const o of this.oscillators) o.start();
  }

  stop(): void {
    for (const o of this.oscillators) o.stop();
    this.gain.disconnect();
    this.hiss.stop();
  }

  set(level: number): void {
    glide(this.gain.gain, 0.16 * level, this.ctx, 0.05);
    this.hiss.set(0.05 * level, 0.05);
    glide(this.a.frequency, 1120 + 140 * level, this.ctx, 0.1);
    glide(this.b.frequency, 1650 + 200 * level, this.ctx, 0.1);
  }
}

/** A tone with an attack-decay envelope, starting `delay` s from now. */
export function tone(
  ctx: Ctx,
  destination: AudioNode,
  options: {
    type: OscillatorType;
    frequency: number;
    /** Frequency at the end (a slide), Hz. */
    to?: number;
    duration: number;
    level: number;
    delay?: number;
    attack?: number;
  },
): void {
  const t = ctx.currentTime + (options.delay ?? 0);
  const o = ctx.createOscillator();
  o.type = options.type;
  o.frequency.setValueAtTime(options.frequency, t);
  if (options.to !== undefined)
    o.frequency.exponentialRampToValueAtTime(options.to, t + options.duration);
  const g = ctx.createGain();
  const attack = options.attack ?? 0.004;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(options.level, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + options.duration);
  o.connect(g).connect(destination);
  o.start(t);
  o.stop(t + options.duration + 0.02);
}

/** A noise burst through a filter with an attack-decay envelope. */
export function burst(
  ctx: Ctx,
  destination: AudioNode,
  noise: AudioBuffer,
  options: {
    type: BiquadFilterType;
    frequency: number;
    to?: number;
    q?: number;
    duration: number;
    level: number;
    delay?: number;
    /** Chop the burst at this rate, Hz (an air gun's rattle). */
    rattle?: number;
  },
): void {
  const t = ctx.currentTime + (options.delay ?? 0);
  const src = noiseSource(ctx, noise);
  const f = ctx.createBiquadFilter();
  f.type = options.type;
  f.Q.value = options.q ?? 0.8;
  f.frequency.setValueAtTime(options.frequency, t);
  if (options.to !== undefined)
    f.frequency.exponentialRampToValueAtTime(options.to, t + options.duration);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(options.level, t + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t + options.duration);
  let last: AudioNode = src.connect(f).connect(g);
  if (options.rattle) {
    const chop = ctx.createGain();
    chop.gain.value = 0.5;
    const lfo = ctx.createOscillator();
    lfo.type = "square";
    lfo.frequency.value = options.rattle;
    const depth = ctx.createGain();
    depth.gain.value = 0.5;
    lfo.connect(depth).connect(chop.gain);
    lfo.start(t);
    lfo.stop(t + options.duration + 0.02);
    last = last.connect(chop);
  }
  last.connect(destination);
  src.start(t, (t * 0.37) % NOISE_SECONDS);
  src.stop(t + options.duration + 0.02);
}

/** A contact thump: a falling low sine and a low noise knock. `wall` adds a metal scrape. */
export function impact(
  ctx: Ctx,
  destination: AudioNode,
  noise: AudioBuffer,
  level: number,
  wall: boolean,
): void {
  tone(ctx, destination, {
    type: "sine",
    frequency: 120,
    to: 42,
    duration: 0.22,
    level: 0.9 * level,
  });
  burst(ctx, destination, noise, {
    type: "lowpass",
    frequency: 900,
    to: 200,
    duration: 0.16,
    level: 0.7 * level,
  });
  if (wall)
    burst(ctx, destination, noise, {
      type: "bandpass",
      frequency: 2400,
      to: 900,
      q: 2.5,
      duration: 0.45,
      level: 0.35 * level,
    });
}

/** The air gun during a pit stop: a rattling high noise with a rising whine, about 0.4 s. */
export function airGun(ctx: Ctx, destination: AudioNode, noise: AudioBuffer, delay = 0): void {
  burst(ctx, destination, noise, {
    type: "highpass",
    frequency: 1800,
    duration: 0.42,
    level: 0.35,
    rattle: 58,
    delay,
  });
  tone(ctx, destination, {
    type: "sawtooth",
    frequency: 1900,
    to: 3100,
    duration: 0.4,
    level: 0.04,
    delay,
  });
}

/** The UI's sounds: short and crisp, like the slanted ink buttons. */
export type UiSound = "move" | "confirm" | "back" | "toggle";

export function uiSound(ctx: Ctx, destination: AudioNode, kind: UiSound): void {
  switch (kind) {
    case "move":
      tone(ctx, destination, {
        type: "triangle",
        frequency: 1700,
        to: 1400,
        duration: 0.05,
        level: 0.18,
      });
      break;
    case "toggle":
      tone(ctx, destination, { type: "square", frequency: 1250, duration: 0.04, level: 0.07 });
      break;
    case "confirm":
      tone(ctx, destination, { type: "triangle", frequency: 880, duration: 0.07, level: 0.22 });
      tone(ctx, destination, {
        type: "triangle",
        frequency: 1320,
        duration: 0.12,
        level: 0.22,
        delay: 0.055,
      });
      break;
    case "back":
      tone(ctx, destination, { type: "triangle", frequency: 1180, duration: 0.06, level: 0.2 });
      tone(ctx, destination, {
        type: "triangle",
        frequency: 790,
        duration: 0.1,
        level: 0.2,
        delay: 0.05,
      });
      break;
  }
}

/** Countdown beeps: three short ones, then a long high "go". */
export function countdownBeep(ctx: Ctx, destination: AudioNode, go: boolean): void {
  tone(ctx, destination, {
    type: "square",
    frequency: go ? 1320 : 660,
    duration: go ? 0.55 : 0.16,
    level: 0.16,
  });
}

/** The chequered flag: a bright rising arpeggio. */
export function finishFanfare(ctx: Ctx, destination: AudioNode): void {
  [523.25, 659.25, 783.99, 1046.5].forEach((frequency, i) => {
    tone(ctx, destination, {
      type: "triangle",
      frequency,
      duration: i === 3 ? 0.9 : 0.25,
      level: 0.2,
      delay: i * 0.11,
    });
  });
}
