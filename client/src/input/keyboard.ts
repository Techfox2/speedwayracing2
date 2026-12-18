import { type Bindings, DEFAULT_BINDINGS, keyActions } from "./bindings.js";
import type { InputAction, InputSource } from "./input-source.js";
import type { RebindCapture } from "./rebind-capture.js";
import { type DigitalControls, digitalToCarInput } from "./steering.js";

/**
 * Keyboard input. Which keys drive and what the other keys do come from the player's bindings
 * (./bindings.ts, prompt 20 part B; the defaults are docs/game-design/controls.md), read again
 * whenever they change, so a rebind applies at once, also mid-race. Snap steering
 * (./steering.ts) works the same with any steering keys. While the settings screen waits for
 * a new key (`capture`), the next key press goes there instead of to the game.
 */
export function createKeyboardInput(
  target: EventTarget,
  bindings: () => Bindings = () => DEFAULT_BINDINGS,
  capture?: RebindCapture,
): InputSource {
  const held = new Set<string>();
  let actions = new Set<InputAction>();
  /** The key maps of the bindings last seen (rebuilt when they change). */
  let seen: Bindings | undefined;
  let actionsOf: ReadonlyMap<string, readonly InputAction[]> = new Map();
  let driving: ReadonlySet<string> = new Set();

  const current = (): Bindings => {
    const b = bindings();
    if (b !== seen) {
      seen = b;
      actionsOf = keyActions(b);
      driving = new Set(
        [b.keys.throttle, b.keys.brake, b.keys.steerLeft, b.keys.steerRight]
          .flat()
          .filter((k): k is string => k !== null),
      );
    }
    return b;
  };
  const isHeld = (codes: readonly (string | null)[]) =>
    codes.some((c) => c !== null && held.has(c));

  const onKeyDown = (event: Event) => {
    const { code, repeat } = event as KeyboardEvent;
    if (capture?.listening !== undefined) {
      // Rebinding: Escape cancels (it can't be bound); a pad rebind ignores other keys.
      event.preventDefault();
      if (repeat) return;
      if (code === "Escape") capture.take({ kind: "cancel" });
      else if (capture.listening === "key") capture.take({ kind: "key", code });
      return;
    }
    current();
    const keyActionList = actionsOf.get(code);
    if (!driving.has(code) && keyActionList === undefined) return;
    event.preventDefault(); // stop arrow keys and space scrolling the page, F3 opening search
    if (!repeat) for (const action of keyActionList ?? []) actions.add(action);
    if (driving.has(code)) held.add(code);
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
      const b = current();
      const controls: DigitalControls = {
        left: isHeld(b.keys.steerLeft),
        right: isHeld(b.keys.steerRight),
        throttle: isHeld(b.keys.throttle),
        brake: isHeld(b.keys.brake),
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
