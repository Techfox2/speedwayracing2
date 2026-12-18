/**
 * Gamepad input through the browser Gamepad API, standard mapping only
 * (https://w3c.github.io/gamepad/#remapping). Polled, not event-driven: the browser
 * updates pad state once per frame. Pads that do not report the standard mapping are
 * ignored for now (see docs/game-design/controls.md). Which button does what comes from the
 * player's bindings (./bindings.ts, prompt 20 part B); the left stick always steers, and the
 * D-pad, Ⓐ, Ⓑ and Start always work in menus.
 */
import type { CarInput } from "@game/shared";
import { type Bindings, buttonActions, DEFAULT_BINDINGS, PAD } from "./bindings.js";
import type { InputAction, InputSource } from "./input-source.js";
import type { RebindCapture } from "./rebind-capture.js";
import { digitalToCarInput } from "./steering.js";

/** Gamepad tuning defaults, all in one place (no settings UI yet). */
export const GAMEPAD_SETTINGS = {
  /** Stick deflection below this is ignored (worn sticks rest off-centre). */
  stickDeadZone: 0.12,
  /** Multiplier after the dead zone: 1 = full lock at full deflection, more = earlier. */
  stickSensitivity: 1,
  /** Response curve exponent: >1 gives finer control near the centre. */
  stickResponseExponent: 1.5,
  /** Trigger travel below this is ignored. */
  triggerDeadZone: 0.05,
  /** A button or trigger counts as pressed (for menu actions) above this value. */
  pressThreshold: 0.5,
} as const;

export type GamepadSettings = typeof GAMEPAD_SETTINGS;

/** Standard-mapping indices used by the game (the full list is `PAD` in ./bindings.ts). */
export const STANDARD_BUTTON = PAD;
export const STANDARD_AXIS = { leftStickX: 0 } as const;

/** A pad's rumble motors (Chromium's `GamepadHapticActuator`), where the browser has them. */
export interface VibrationActuatorLike {
  playEffect(
    type: "dual-rumble",
    params: {
      readonly duration: number;
      readonly strongMagnitude: number;
      readonly weakMagnitude: number;
      readonly startDelay?: number;
    },
  ): Promise<unknown>;
  reset?(): Promise<unknown>;
}

/** The parts of the browser's Gamepad object the game reads (easy to fake in tests). */
export interface GamepadLike {
  readonly index: number;
  readonly connected: boolean;
  readonly mapping: string;
  readonly axes: readonly number[];
  readonly buttons: readonly { readonly pressed: boolean; readonly value: number }[];
  /** Rumble (prompt 20 part B); missing or null where the browser or the pad has none. */
  readonly vibrationActuator?: VibrationActuatorLike | null;
}

export type GamepadProvider = () => readonly (GamepadLike | null)[];

/** A gamepad source also tells which pad the player is using (for vibration). */
export interface GamepadInputSource extends InputSource {
  /** The pad the player touched last, if it is still connected. */
  activePad(): GamepadLike | undefined;
}

/** Removes the dead zone and rescales, so steering starts smoothly from 0 at its edge. */
export function applyDeadZone(value: number, deadZone: number): number {
  const magnitude = Math.abs(value);
  if (magnitude <= deadZone) return 0;
  return (Math.sign(value) * (Math.min(1, magnitude) - deadZone)) / (1 - deadZone);
}

/** Stick X axis (-1..1, right positive) → steer (-1..1). No smoothing: the stick is analogue. */
export function stickToSteer(axis: number, settings: GamepadSettings = GAMEPAD_SETTINGS): number {
  const v = applyDeadZone(axis, settings.stickDeadZone);
  const shaped = Math.sign(v) * Math.abs(v) ** settings.stickResponseExponent;
  return Math.max(-1, Math.min(1, shaped * settings.stickSensitivity));
}

export function triggerValue(value: number, settings: GamepadSettings = GAMEPAD_SETTINGS): number {
  return Math.max(0, applyDeadZone(value, settings.triggerDeadZone));
}

function button(pad: GamepadLike, index: number): { pressed: boolean; value: number } {
  return pad.buttons[index] ?? { pressed: false, value: 0 };
}

function isPressed(pad: GamepadLike, index: number, settings: GamepadSettings): boolean {
  const b = button(pad, index);
  return b.pressed || b.value > settings.pressThreshold;
}

/**
 * A pedal from a bound button: a trigger's travel (analogue), or 1 for a pressed digital
 * button (a face button reports value 1 when pressed). No button bound: 0.
 */
function pedal(pad: GamepadLike, index: number | null, settings: GamepadSettings): number {
  if (index === null) return 0;
  const b = button(pad, index);
  return triggerValue(b.pressed && b.value === 0 ? 1 : b.value, settings);
}

/** True if the pad is being touched at all (used to pick the active pad). */
function hasInput(pad: GamepadLike, settings: GamepadSettings): boolean {
  if (Math.abs(pad.axes[STANDARD_AXIS.leftStickX] ?? 0) > settings.stickDeadZone) return true;
  return pad.buttons.some((b) => b.pressed || b.value > settings.pressThreshold);
}

function isUsable(pad: GamepadLike | null | undefined): pad is GamepadLike {
  return pad?.connected === true && pad.mapping === "standard";
}

/**
 * The active pad is the last standard pad that was touched. If it disconnects, the source
 * emits "forcePause" once and waits for any pad to be touched again. While the settings
 * screen waits for a new button (`capture`), the next button press goes there (Start
 * cancels) and makes no game action.
 */
export function createGamepadInput(
  provider: GamepadProvider,
  settings: GamepadSettings = GAMEPAD_SETTINGS,
  bindings: () => Bindings = () => DEFAULT_BINDINGS,
  capture?: RebindCapture,
): GamepadInputSource {
  let activeIndex: number | undefined;
  let actions = new Set<InputAction>();
  /** Buttons held at the last poll, per pad index, for press (edge) detection. */
  const heldButtons = new Map<number, Set<number>>();
  let seen: Bindings | undefined;
  let actionsOf: ReadonlyMap<number, readonly InputAction[]> = new Map();

  function poll(): GamepadLike | undefined {
    const b = bindings();
    if (b !== seen) {
      seen = b;
      actionsOf = buttonActions(b);
    }
    const pads = provider();
    if (activeIndex !== undefined && !isUsable(pads[activeIndex])) {
      activeIndex = undefined;
      actions.add("forcePause");
    }
    for (const pad of pads) {
      if (!isUsable(pad)) continue;
      const before = heldButtons.get(pad.index) ?? new Set<number>();
      const now = new Set<number>();
      for (let index = 0; index < pad.buttons.length; index++) {
        if (!isPressed(pad, index, settings)) continue;
        now.add(index);
        if (before.has(index)) continue;
        const waiting = capture?.listening;
        if (waiting !== undefined) {
          // Rebinding: Start cancels; a keyboard rebind ignores other buttons.
          if (index === PAD.start) capture?.take({ kind: "cancel" });
          else if (waiting === "button") capture?.take({ kind: "button", button: index });
          continue;
        }
        for (const action of actionsOf.get(index) ?? []) actions.add(action);
      }
      heldButtons.set(pad.index, now);
      if (pad.index !== activeIndex && hasInput(pad, settings)) {
        activeIndex = pad.index;
      }
    }
    for (const index of heldButtons.keys()) {
      if (!isUsable(pads[index])) heldButtons.delete(index);
    }
    return activeIndex === undefined ? undefined : (pads[activeIndex] ?? undefined);
  }

  return {
    sample(): CarInput {
      const pad = poll();
      if (pad === undefined) return { steer: 0, throttle: 0, brake: 0 };
      const b = bindings();
      const stick = stickToSteer(pad.axes[STANDARD_AXIS.leftStickX] ?? 0, settings);
      // Digital steering buttons (the D-pad by default) snap like the keyboard keys
      // (./steering.ts); the stick is analogue and unchanged.
      const pressed = (index: number | null) => index !== null && isPressed(pad, index, settings);
      const digital = digitalToCarInput({
        left: pressed(b.buttons.steerLeft),
        right: pressed(b.buttons.steerRight),
        throttle: false,
        brake: false,
      });
      return {
        steer: Math.abs(digital.steer) > Math.abs(stick) ? digital.steer : stick,
        throttle: pedal(pad, b.buttons.throttle, settings),
        brake: pedal(pad, b.buttons.brake, settings),
      };
    },
    consumeActions() {
      poll();
      const out = actions;
      actions = new Set();
      return out;
    },
    releaseAll() {
      // Nothing to forget: the pad is polled afresh every step and the D-pad snaps.
    },
    dispose() {
      activeIndex = undefined;
    },
    activePad() {
      if (activeIndex === undefined) return undefined;
      const pad = provider()[activeIndex];
      return isUsable(pad) ? pad : undefined;
    },
  };
}
