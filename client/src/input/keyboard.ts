import { type CarInput, NEUTRAL_INPUT } from "@game/shared";
import { type DigitalControls, digitalToCarInput } from "./steering.js";

/** Default bindings from docs/game-design/controls.md (KeyboardEvent.code values). */
export const KEY_BINDINGS = {
  throttle: ["KeyW", "ArrowUp"],
  brake: ["KeyS", "ArrowDown"],
  left: ["KeyA", "ArrowLeft"],
  right: ["KeyD", "ArrowRight"],
  pause: ["Escape", "KeyP"],
} as const;

/** Anything that produces a CarInput once per physics step (keyboard now, gamepad next). */
export interface InputSource {
  /** Input for the next physics step of length `dt` seconds. */
  sample(dt: number): CarInput;
  /** True once for each press of a pause key since the last call. */
  consumePauseToggle(): boolean;
  /** Forget held keys (e.g. after the window lost focus). */
  releaseAll(): void;
  dispose(): void;
}

const GAME_KEYS: ReadonlySet<string> = new Set(Object.values(KEY_BINDINGS).flat());

export function createKeyboardInput(target: EventTarget): InputSource {
  const held = new Set<string>();
  let pausePresses = 0;
  let steer = NEUTRAL_INPUT.steer;

  const isHeld = (codes: readonly string[]) => codes.some((c) => held.has(c));

  const onKeyDown = (event: Event) => {
    const { code, repeat } = event as KeyboardEvent;
    if (!GAME_KEYS.has(code)) return;
    event.preventDefault(); // stop arrow keys scrolling the page
    if ((KEY_BINDINGS.pause as readonly string[]).includes(code)) {
      if (!repeat) pausePresses++;
      return;
    }
    held.add(code);
  };
  const onKeyUp = (event: Event) => {
    held.delete((event as KeyboardEvent).code);
  };
  target.addEventListener("keydown", onKeyDown);
  target.addEventListener("keyup", onKeyUp);

  return {
    sample(dt) {
      const controls: DigitalControls = {
        left: isHeld(KEY_BINDINGS.left),
        right: isHeld(KEY_BINDINGS.right),
        throttle: isHeld(KEY_BINDINGS.throttle),
        brake: isHeld(KEY_BINDINGS.brake),
      };
      const input = digitalToCarInput(controls, steer, dt);
      steer = input.steer;
      return input;
    },
    consumePauseToggle() {
      const pressed = pausePresses > 0;
      pausePresses = 0;
      return pressed;
    },
    releaseAll() {
      held.clear();
      steer = 0;
    },
    dispose() {
      target.removeEventListener("keydown", onKeyDown);
      target.removeEventListener("keyup", onKeyUp);
    },
  };
}
