/**
 * Everything a race sounds like (prompt 18 part B): the player's engine, up to
 * `AI_ENGINE_VOICES` AI engines placed in stereo, tyres, surfaces, wind and draft, the crowd,
 * the wall scrape, the pit limiter and the air guns. Built when a race starts and disposed on
 * the menus, so its loops cost nothing there.
 */
import { Surface } from "@game/shared";
import {
  assignVoices,
  crowdLevel,
  impactLevel,
  type Listener,
  spatial,
  squealLevel,
  windLevel,
} from "./mix.js";
import { type EngineProfile, engineProfileFor, engineRpm, nextGear } from "./profiles.js";
import {
  airGun,
  countdownBeep,
  EngineVoice,
  finishFanfare,
  glide,
  impact,
  NoiseLoop,
  Squeal,
} from "./synth.js";

type Ctx = BaseAudioContext;

/** At most this many AI engines play at once (the nearest cars). */
export const AI_ENGINE_VOICES = 4;
/** An AI engine's level next to the player's (the player's is 1). */
export const AI_ENGINE_LEVEL = 0.42;
/** The listener sits this far behind the player's car (the chase camera), m. */
const LISTENER_BEHIND = 6;

export interface AudioCar {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly heading: number;
  /** Signed speed along the heading, m/s. */
  readonly speed: number;
  readonly carClass: string;
  readonly make?: string | undefined;
  readonly topSpeed: number;
  /** The player's throttle 0..1; left out for AI cars (estimated from their speed). */
  readonly throttle?: number;
}

/** What the race sounds need each frame. */
export interface RaceAudioFrame {
  readonly cars: readonly AudioCar[];
  readonly player: number;
  /** The countdown digit (3, 2, 1) or 0 once the race runs. */
  readonly countdown: number;
  readonly finished: boolean;
  /** The player's front and rear slip angles (radians) and wheel slips (−1 = locked). */
  readonly slip: { readonly front: number; readonly rear: number };
  readonly wheelSlip: { readonly front: number; readonly rear: number };
  readonly surface: Surface;
  readonly wallContact: boolean;
  /** Contacts with other cars so far (a new one is a bump). */
  readonly contacts: number;
  readonly draft: number;
  /** The player's distance along the lap and the lap's length, m (the crowd). */
  readonly lapDistance: number;
  readonly trackLength: number;
  readonly limiter: boolean;
  /** A pit service under way: seconds left, its length and how many tyres are changed. */
  readonly service:
    | { readonly left: number; readonly total: number; readonly tyres: number }
    | undefined;
}

interface CarMemory {
  gear: number;
  speed: number;
  throttle: number;
}

export class RaceSounds {
  private readonly player: EngineVoice;
  private readonly ai: EngineVoice[];
  private aiCars: number[];
  private readonly memory: CarMemory[] = [];
  private readonly squeal: Squeal;
  private readonly wind: NoiseLoop;
  private readonly crowd: NoiseLoop;
  private readonly kerb: NoiseLoop;
  private readonly grass: NoiseLoop;
  private readonly gravel: NoiseLoop;
  private readonly scrape: NoiseLoop;
  private readonly limiterGain: GainNode;
  private readonly sources: AudioScheduledSourceNode[] = [];
  private readonly nodes: AudioNode[] = [];
  private lastCountdown = -1;
  private lastContacts = -1;
  private lastWall = false;
  private lastVelocity: { vx: number; vy: number } | undefined;
  private finished = false;
  private cheer = 0;
  private serviceElapsed = -1;

  constructor(
    private readonly ctx: Ctx,
    engines: AudioNode,
    private readonly fx: AudioNode,
    private readonly noise: { white: AudioBuffer; crackle: AudioBuffer },
  ) {
    const stock = engineProfileFor("stock");
    this.player = new EngineVoice(ctx, engines, stock);
    this.ai = Array.from({ length: AI_ENGINE_VOICES }, () => new EngineVoice(ctx, engines, stock));
    this.aiCars = this.ai.map(() => -1);
    this.squeal = new Squeal(ctx, fx, noise.white);
    this.wind = new NoiseLoop(ctx, fx, noise.white, { type: "bandpass", frequency: 700, q: 0.6 });
    this.crowd = new NoiseLoop(ctx, fx, noise.white, {
      type: "bandpass",
      frequency: 1000,
      q: 0.45,
      lfo: { type: "sine", frequency: 0.23, depth: 0.3 },
    });
    this.kerb = new NoiseLoop(ctx, fx, noise.white, {
      type: "lowpass",
      frequency: 260,
      q: 1,
      lfo: { type: "square", frequency: 12, depth: 0.85 },
    });
    this.grass = new NoiseLoop(ctx, fx, noise.white, {
      type: "lowpass",
      frequency: 480,
      lfo: { type: "sine", frequency: 9, depth: 0.4 },
    });
    this.gravel = new NoiseLoop(ctx, fx, noise.crackle, {
      type: "bandpass",
      frequency: 2800,
      q: 0.6,
    });
    this.scrape = new NoiseLoop(ctx, fx, noise.white, {
      type: "bandpass",
      frequency: 1900,
      q: 2.2,
      lfo: { type: "sawtooth", frequency: 17, depth: 0.5 },
    });
    // The pit limiter: a soft beep pulsing four times a second.
    const beep = ctx.createOscillator();
    beep.type = "square";
    beep.frequency.value = 880;
    const gate = ctx.createGain();
    gate.gain.value = 0.5;
    const pulse = ctx.createOscillator();
    pulse.type = "square";
    pulse.frequency.value = 4;
    const pulseDepth = ctx.createGain();
    pulseDepth.gain.value = 0.5;
    pulse.connect(pulseDepth).connect(gate.gain);
    this.limiterGain = ctx.createGain();
    this.limiterGain.gain.value = 0;
    beep.connect(gate).connect(this.limiterGain).connect(fx);
    beep.start();
    pulse.start();
    this.sources.push(beep, pulse);
    this.nodes.push(gate, pulseDepth, this.limiterGain);
  }

  /** How many engine voices are sounding (for the e2e checks): the player's and the AI's. */
  get voices(): number {
    return 1 + this.aiCars.filter((i) => i >= 0).length;
  }

  private remember(i: number, car: AudioCar): CarMemory {
    let m = this.memory[i];
    if (!m) {
      m = { gear: 1, speed: car.speed, throttle: 0.5 };
      this.memory[i] = m;
    }
    return m;
  }

  /** One engine's gear, rpm and throttle this frame; true at a gear change. */
  private drive(i: number, car: AudioCar, profile: EngineProfile, dt: number) {
    const m = this.remember(i, car);
    let throttle = car.throttle;
    if (throttle === undefined) {
      // AI cars: on the throttle while they gain speed or hold it near the top, off it while
      // they slow down.
      const accel = dt > 0 ? (car.speed - m.speed) / dt : 0;
      const target = accel > 0.3 || car.speed > 0.92 * car.topSpeed ? 1 : accel < -1.5 ? 0.1 : 0.55;
      throttle = m.throttle + (target - m.throttle) * Math.min(1, dt * 6);
    }
    const gear = nextGear(profile, car.topSpeed, m.gear, car.speed);
    const shifted = gear !== m.gear;
    m.gear = gear;
    m.speed = car.speed;
    m.throttle = throttle;
    return { rpm: engineRpm(profile, car.topSpeed, gear, car.speed, throttle), throttle, shifted };
  }

  update(frame: RaceAudioFrame, dt: number): void {
    const me = frame.cars[frame.player];
    if (!me) return;
    const listener: Listener = {
      x: me.x - Math.cos(me.heading) * LISTENER_BEHIND,
      y: me.y - Math.sin(me.heading) * LISTENER_BEHIND,
      heading: me.heading,
      vx: me.vx,
      vy: me.vy,
    };
    // The player's engine: loud, centred.
    const myProfile = engineProfileFor(me.carClass, me.make);
    if (this.player.profile !== myProfile) this.player.applyProfile(myProfile);
    const mine = this.drive(frame.player, me, myProfile, dt);
    this.player.set(mine.rpm, mine.throttle, 1);
    if (mine.shifted) this.player.shiftDip();

    // The nearest AI cars get the AI voices; the others are silent.
    const distances = frame.cars.map((c) => Math.hypot(c.x - listener.x, c.y - listener.y));
    const next = assignVoices(distances, frame.player, this.aiCars);
    next.forEach((carIndex, slot) => {
      const voice = this.ai[slot];
      if (!voice) return;
      const car = carIndex >= 0 ? frame.cars[carIndex] : undefined;
      if (!car) {
        if (this.aiCars[slot] !== -1) voice.silence();
        return;
      }
      const profile = engineProfileFor(car.carClass, car.make);
      const fresh = this.aiCars[slot] !== carIndex;
      if (voice.profile !== profile) voice.applyProfile(profile);
      const e = this.drive(carIndex, car, profile, dt);
      const where = spatial(listener, car);
      voice.set(e.rpm, e.throttle, AI_ENGINE_LEVEL * where.gain, where.pan, where.doppler, fresh);
    });
    // Keep every AI car's gear current, voiced or not, so a voice joins in the right gear.
    frame.cars.forEach((car, i) => {
      if (i === frame.player || next.includes(i)) return;
      const m = this.remember(i, car);
      m.gear = nextGear(engineProfileFor(car.carClass, car.make), car.topSpeed, m.gear, car.speed);
      m.speed = car.speed;
    });
    this.aiCars = next;

    // Tyres and surfaces.
    const speed = Math.abs(me.speed);
    const onTrack =
      frame.surface === Surface.Track ||
      frame.surface === Surface.Pit ||
      frame.surface === Surface.Runoff;
    this.squeal.set(
      onTrack || frame.surface === Surface.Kerb
        ? squealLevel(
            frame.slip.front,
            frame.slip.rear,
            speed,
            frame.wheelSlip.front,
            frame.wheelSlip.rear,
          )
        : 0,
    );
    const pace = Math.min(1, speed / 30);
    this.kerb.set(frame.surface === Surface.Kerb ? 0.55 * pace : 0, 0.03);
    // Kerb blocks every 2 m: the rumble's rate follows the speed.
    this.kerb.setLfo(Math.max(4, speed / 2));
    this.grass.set(frame.surface === Surface.Grass ? 0.22 * pace : 0, 0.05);
    this.gravel.set(frame.surface === Surface.Gravel ? 0.9 * Math.min(1, speed / 18) : 0, 0.04);
    this.gravel.setRate(0.6 + speed / 25);

    // Wind, darker and calmer in a draft.
    const top = me.topSpeed;
    const wind = windLevel(speed, top);
    this.wind.set(0.11 * wind * (1 - 0.35 * frame.draft));
    this.wind.setFilter((450 + 1300 * Math.min(1, speed / top)) * (1 - 0.45 * frame.draft), 0.12);

    // Contact, wall hits and the scrape along the wall.
    const dv = this.lastVelocity
      ? Math.hypot(me.vx - this.lastVelocity.vx, me.vy - this.lastVelocity.vy)
      : 0;
    if (this.lastContacts >= 0 && frame.contacts > this.lastContacts) {
      const level = Math.max(0.3, impactLevel(dv));
      impact(this.ctx, this.fx, this.noise.white, level, false);
    }
    if (frame.wallContact && !this.lastWall) {
      const level = impactLevel(dv);
      if (level > 0) impact(this.ctx, this.fx, this.noise.white, level, true);
    }
    this.scrape.set(frame.wallContact ? 0.3 * pace : 0, 0.04);
    this.lastContacts = frame.contacts;
    this.lastWall = frame.wallContact;
    this.lastVelocity = { vx: me.vx, vy: me.vy };

    // The crowd swells at the main grandstand, and cheers at the flag.
    this.cheer = Math.max(0, this.cheer - dt / 4);
    const crowd = crowdLevel(frame.lapDistance, frame.trackLength);
    this.crowd.set(0.1 * Math.min(1.6, crowd + this.cheer), 0.25);

    // The countdown beeps and the flag.
    if (frame.countdown !== this.lastCountdown) {
      // 3, 2, 1: short beeps; the step to 0 (the start) is the long "go".
      if (frame.countdown > 0) countdownBeep(this.ctx, this.fx, false);
      else if (this.lastCountdown > 0) countdownBeep(this.ctx, this.fx, true);
      this.lastCountdown = frame.countdown;
    }
    if (frame.finished && !this.finished) {
      finishFanfare(this.ctx, this.fx);
      this.cheer = 1;
    }
    this.finished = frame.finished;

    // The pit lane: the limiter beep, and the air guns through the stop.
    glide(this.limiterGain.gain, frame.limiter && !frame.service ? 0.05 : 0, this.ctx, 0.02);
    if (frame.service && frame.service.total > 0) {
      const { total, left, tyres } = frame.service;
      const elapsed = total - left;
      const before = this.serviceElapsed;
      for (let t = 0; t < tyres; t++) {
        // Off with the old wheel, then on with the new one.
        for (const at of [(t + 0.15) * (total / tyres), (t + 0.62) * (total / tyres)]) {
          if (at > before && at <= elapsed) airGun(this.ctx, this.fx, this.noise.white);
        }
      }
      this.serviceElapsed = elapsed;
    } else {
      this.serviceElapsed = -1;
    }
  }

  /** Stops every source and leaves the graph (a new race builds a new one). */
  dispose(): void {
    for (const v of [this.player, ...this.ai]) v.stop();
    for (const loop of [
      this.squeal,
      this.wind,
      this.crowd,
      this.kerb,
      this.grass,
      this.gravel,
      this.scrape,
    ]) {
      loop.stop();
    }
    for (const s of this.sources) s.stop();
    for (const n of this.nodes) n.disconnect();
  }
}
