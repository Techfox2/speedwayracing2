/**
 * Gamepad input through the browser Gamepad API, standard mapping only
 * (https://w3c.github.io/gamepad/#remapping). Polled, not event-driven: the browser
 * updates pad state once per frame. Pads that do not report the standard mapping are
 * ignored for now (see docs/game-design/controls.md).
 */
import type { CarInput } from "@game/shared";
import type { InputAction, InputSource } from "./input-source.js";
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

/** Standard-mapping indices used by the game. */
export const STANDARD_BUTTON = {
  a: 0,
  b: 1,
  x: 2,
  y: 3,
  rightBumper: 5,
  leftTrigger: 6,
  rightTrigger: 7,
  back: 8,
  start: 9,
  dpadUp: 12,
  dpadDown: 13,
  dpadLeft: 14,
  dpadRight: 15,
} as const;
export const STANDARD_AXIS = { leftStickX: 0 } as const;

/** The parts of the browser's Gamepad object the game reads (easy to fake in tests). */
export interface GamepadLike {
  readonly index: number;
  readonly connected: boolean;
  readonly mapping: string;
  readonly axes: readonly number[];
  readonly buttons: readonly { readonly pressed: boolean; readonly value: number }[];
}

export type GamepadProvider = () => readonly (GamepadLike | null)[];

/** Button → actions, triggered on press. */
const BUTTON_ACTIONS: readonly (readonly [number, readonly InputAction[]])[] = [
  [STANDARD_BUTTON.start, ["pause", "confirm"]],
  [STANDARD_BUTTON.a, ["confirm"]],
  [STANDARD_BUTTON.b, ["back"]],
  [STANDARD_BUTTON.dpadLeft, ["left"]],
  [STANDARD_BUTTON.dpadRight, ["right"]],
  [STANDARD_BUTTON.dpadUp, ["up"]],
  [STANDARD_BUTTON.dpadDown, ["down"]],
  [STANDARD_BUTTON.y, ["toggleStandings"]],
  [STANDARD_BUTTON.x, ["toggleTyres"]],
  [STANDARD_BUTTON.rightBumper, ["pitService"]],
  [STANDARD_BUTTON.back, ["toggleDebug"]],
];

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
 * emits "forcePause" once and waits for any pad to be touched again.
 */
export function createGamepadInput(
  provider: GamepadProvider,
  settings: GamepadSettings = GAMEPAD_SETTINGS,
): InputSource {
  let activeIndex: number | undefined;
  let actions = new Set<InputAction>();
  /** Buttons held at the last poll, per pad index, for press (edge) detection. */
  const heldButtons = new Map<number, Set<number>>();

  function poll(): GamepadLike | undefined {
    const pads = provider();
    if (activeIndex !== undefined && !isUsable(pads[activeIndex])) {
      activeIndex = undefined;
      actions.add("forcePause");
    }
    for (const pad of pads) {
      if (!isUsable(pad)) continue;
      const before = heldButtons.get(pad.index) ?? new Set<number>();
      const now = new Set<number>();
      for (const [index, buttonActions] of BUTTON_ACTIONS) {
        if (!isPressed(pad, index, settings)) continue;
        now.add(index);
        if (!before.has(index)) for (const action of buttonActions) actions.add(action);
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
      const stick = stickToSteer(pad.axes[STANDARD_AXIS.leftStickX] ?? 0, settings);
      // The D-pad is digital, so it snaps like the keyboard keys (./steering.ts); the stick
      // is analogue and unchanged.
      const dpad = digitalToCarInput({
        left: isPressed(pad, STANDARD_BUTTON.dpadLeft, settings),
        right: isPressed(pad, STANDARD_BUTTON.dpadRight, settings),
        throttle: false,
        brake: false,
      });
      return {
        steer: Math.abs(dpad.steer) > Math.abs(stick) ? dpad.steer : stick,
        throttle: triggerValue(button(pad, STANDARD_BUTTON.rightTrigger).value, settings),
        brake: triggerValue(button(pad, STANDARD_BUTTON.leftTrigger).value, settings),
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
  };
}
