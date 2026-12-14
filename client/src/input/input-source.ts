import type { CarInput } from "@game/shared";

/** One-shot actions for menus and the game loop (edge-triggered, not held). */
export type InputAction =
  | "pause"
  | "confirm"
  | "back"
  | "left"
  | "right"
  | "up"
  | "down"
  | "toggleDebug"
  /** Show or hide the standings list during a race. */
  | "toggleStandings"
  /** Show or hide the tyre panel during a race (prompt 12). */
  | "toggleTyres"
  /** Switch the pit service between four tyres and right side only (ovals, prompt 15). */
  | "pitService"
  /** Mute or unmute all sound (prompt 18; the M key). */
  | "toggleMute"
  /** The active gamepad was disconnected: the game must pause (not toggle). */
  | "forcePause";

/** What a source may need to know about the car to shape its input. */
export interface InputContext {
  /** Car speed, m/s (for sources that need it; keyboard steering does not depend on it). */
  readonly speed: number;
}

/** Anything that produces a CarInput once per physics step (keyboard, gamepad, both). */
export interface InputSource {
  /** Input for the next physics step of length `dt` seconds. */
  sample(dt: number, context: InputContext): CarInput;
  /** Actions triggered since the last call. Call once per frame, also while paused. */
  consumeActions(): ReadonlySet<InputAction>;
  /** Forget held controls and steering state (e.g. after the window lost focus). */
  releaseAll(): void;
  dispose(): void;
}

/**
 * Per control, the stronger of two inputs wins (steer by magnitude). A pit-service choice
 * (prompt 15; only the e2e autopilot sends one) is kept, the later source's first.
 */
export function strongerInput(a: CarInput, b: CarInput): CarInput {
  const pitService = b.pitService ?? a.pitService;
  return {
    steer: Math.abs(b.steer) > Math.abs(a.steer) ? b.steer : a.steer,
    throttle: Math.max(a.throttle, b.throttle),
    brake: Math.max(a.brake, b.brake),
    ...(pitService !== undefined && { pitService }),
  };
}

/** Combines several sources: every source is sampled every step; the stronger input wins. */
export function combineInputs(sources: readonly InputSource[]): InputSource {
  return {
    sample(dt, context) {
      let combined: CarInput = { steer: 0, throttle: 0, brake: 0 };
      for (const source of sources) combined = strongerInput(combined, source.sample(dt, context));
      return combined;
    },
    consumeActions() {
      const all = new Set<InputAction>();
      for (const source of sources) for (const action of source.consumeActions()) all.add(action);
      return all;
    },
    releaseAll() {
      for (const source of sources) source.releaseAll();
    },
    dispose() {
      for (const source of sources) source.dispose();
    },
  };
}
