/**
 * Which device the player used last (prompt 22): the key bar at the bottom of every menu page
 * shows the prompts of that one only. A key press, a mouse move or a gamepad button switches.
 */
import type { InputSource } from "./input-source.js";

export type InputDevice = "keyboard" | "gamepad" | "mouse";

/** A mouse must move this far before it takes over, px (a knock on the desk doesn't). */
const MOUSE_TRAVEL = 6;

export function watchLastDevice(
  target: EventTarget,
  onChange: (device: InputDevice) => void,
): { readonly gamepadUsed: () => void } {
  let current: InputDevice = "keyboard";
  let travel = 0;
  const use = (device: InputDevice) => {
    travel = 0;
    if (device === current) return;
    current = device;
    onChange(device);
  };
  target.addEventListener("keydown", () => use("keyboard"), { capture: true });
  target.addEventListener("pointerdown", () => use("mouse"), { capture: true });
  target.addEventListener(
    "pointermove",
    (event) => {
      const { movementX, movementY } = event as PointerEvent;
      travel += Math.abs(movementX) + Math.abs(movementY);
      if (travel >= MOUSE_TRAVEL) use("mouse");
    },
    { capture: true },
  );
  return { gamepadUsed: () => use("gamepad") };
}

/** A gamepad source that says when the player presses one of its buttons. */
export function reportingUse<T extends InputSource>(source: T, used: () => void): T {
  const consume = source.consumeActions.bind(source);
  source.consumeActions = () => {
    const actions = consume();
    if ([...actions].some((a) => a !== "forcePause")) used();
    return actions;
  };
  return source;
}
