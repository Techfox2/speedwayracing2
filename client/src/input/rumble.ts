/**
 * Controller vibration (prompt 20 part B, web and PC): the pad the player drives with rumbles
 * on contact with another car, on a wall hit, and while the car runs over kerbs or gravel,
 * through the Gamepad API's `vibrationActuator` ("dual-rumble": a strong, low motor and a weak,
 * high one) where the browser and the pad have it. Purely a feeling: nothing here reaches the
 * race. Off in Settings → Controls → Vibration, and silent while the race is paused.
 */
import type { GamepadLike } from "./gamepad.js";

/** What the player's car did this frame. */
export interface RumbleFrame {
  /** A new contact with another car this frame. */
  readonly contact: boolean;
  /** The car hit the wall this frame (it was not touching it the frame before). */
  readonly wallHit: boolean;
  /** On a kerb now, and how fast, 0..1 of the rumble's full speed. */
  readonly kerb: number;
  /** In gravel now, and how fast, 0..1. */
  readonly gravel: number;
}

export interface RumbleEffect {
  readonly duration: number;
  readonly strongMagnitude: number;
  readonly weakMagnitude: number;
}

/** A hit: short and strong. */
const CONTACT: RumbleEffect = { duration: 160, strongMagnitude: 0.7, weakMagnitude: 0.5 };
const WALL: RumbleEffect = { duration: 220, strongMagnitude: 1, weakMagnitude: 0.6 };
/** Surfaces: a light buzz, renewed while the car stays on them. */
const SURFACE_MS = 120;
const SURFACE_REPEAT_MS = 100;
const KERB = { strong: 0.12, weak: 0.45 };
const GRAVEL = { strong: 0.35, weak: 0.3 };

/**
 * The effect a frame calls for, or undefined. Hits win over surfaces; a surface's strength
 * follows the car's speed.
 */
export function rumbleEffect(frame: RumbleFrame): RumbleEffect | undefined {
  if (frame.wallHit) return WALL;
  if (frame.contact) return CONTACT;
  const kerb = Math.max(0, Math.min(1, frame.kerb));
  const gravel = Math.max(0, Math.min(1, frame.gravel));
  if (gravel > 0.05) {
    return {
      duration: SURFACE_MS,
      strongMagnitude: GRAVEL.strong * gravel,
      weakMagnitude: GRAVEL.weak * gravel,
    };
  }
  if (kerb > 0.05) {
    return {
      duration: SURFACE_MS,
      strongMagnitude: KERB.strong * kerb,
      weakMagnitude: KERB.weak * kerb,
    };
  }
  return undefined;
}

/** Plays the effects on the active pad, at most one surface buzz every 100 ms. */
export class Rumble {
  /** Until when the last effect plays, ms. */
  private busyUntil = 0;
  private lastSurface = Number.NEGATIVE_INFINITY;

  constructor(private readonly pad: () => GamepadLike | undefined) {}

  /** One frame at `now` ms; nothing when `enabled` is false. */
  update(enabled: boolean, frame: RumbleFrame, now: number): void {
    if (!enabled) return;
    const effect = rumbleEffect(frame);
    if (!effect) return;
    const hit = frame.wallHit || frame.contact;
    if (!hit && (now - this.lastSurface < SURFACE_REPEAT_MS || now < this.busyUntil)) return;
    const actuator = this.pad()?.vibrationActuator;
    if (!actuator || typeof actuator.playEffect !== "function") return;
    if (!hit) this.lastSurface = now;
    this.busyUntil = now + effect.duration;
    Promise.resolve(actuator.playEffect("dual-rumble", { ...effect, startDelay: 0 })).catch(() => {
      // A pad that refuses (or was unplugged): nothing to do.
    });
  }

  /** Stops the motors (pause, the end of a race, vibration switched off). */
  stop(): void {
    this.busyUntil = 0;
    const actuator = this.pad()?.vibrationActuator;
    if (actuator?.reset) Promise.resolve(actuator.reset()).catch(() => {});
  }
}
