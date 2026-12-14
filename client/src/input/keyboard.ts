import type { InputAction, InputSource } from "./input-source.js";
import { type DigitalControls, digitalToCarInput } from "./steering.js";

/** Default bindings from docs/game-design/controls.md (KeyboardEvent.code values). */
export const KEY_BINDINGS = {
  throttle: ["KeyW", "ArrowUp"],
  brake: ["KeyS", "ArrowDown"],
  left: ["KeyA", "ArrowLeft"],
  right: ["KeyD", "ArrowRight"],
} as const;

/** One-shot actions per key. Screens decide what an action means (Esc pauses a race, backs out of results). */
export const KEY_ACTIONS: Readonly<Record<string, readonly InputAction[]>> = {
  Escape: ["pause", "back"],
  KeyP: ["pause"],
  Enter: ["confirm"],
  Space: ["confirm"],
  Backspace: ["back"],
  ArrowLeft: ["left"],
  KeyA: ["left"],
  ArrowRight: ["right"],
  KeyD: ["right"],
  ArrowUp: ["up"],
  KeyW: ["up"],
  ArrowDown: ["down"],
  KeyS: ["down"],
  KeyL: ["toggleStandings"],
  KeyT: ["toggleTyres"],
  KeyR: ["pitService"],
  KeyM: ["toggleMute"],
  F3: ["toggleDebug"],
};

const HELD_KEYS: ReadonlySet<string> = new Set(Object.values(KEY_BINDINGS).flat());

export function createKeyboardInput(target: EventTarget): InputSource {
  const held = new Set<string>();
  let actions = new Set<InputAction>();

  const isHeld = (codes: readonly string[]) => codes.some((c) => held.has(c));

  const onKeyDown = (event: Event) => {
    const { code, repeat } = event as KeyboardEvent;
    const keyActions = KEY_ACTIONS[code];
    if (!HELD_KEYS.has(code) && keyActions === undefined) return;
    event.preventDefault(); // stop arrow keys and space scrolling the page, F3 opening search
    if (!repeat) for (const action of keyActions ?? []) actions.add(action);
    if (HELD_KEYS.has(code)) held.add(code);
  };
  const onKeyUp = (event: Event) => {
    held.delete((event as KeyboardEvent).code);
  };
  target.addEventListener("keydown", onKeyDown);
  target.addEventListener("keyup", onKeyUp);

  return {
    sample() {
      // Snap steering (./steering.ts): the held keys alone set the steering, so there is no
      // steering state to carry between steps.
      const controls: DigitalControls = {
        left: isHeld(KEY_BINDINGS.left),
        right: isHeld(KEY_BINDINGS.right),
        throttle: isHeld(KEY_BINDINGS.throttle),
        brake: isHeld(KEY_BINDINGS.brake),
      };
      return digitalToCarInput(controls);
    },
    consumeActions() {
      const out = actions;
      actions = new Set();
      return out;
    },
    releaseAll() {
      held.clear();
    },
    dispose() {
      target.removeEventListener("keydown", onKeyDown);
      target.removeEventListener("keyup", onKeyUp);
    },
  };
}
