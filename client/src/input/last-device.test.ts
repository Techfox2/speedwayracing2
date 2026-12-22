import { describe, expect, it } from "vitest";
import type { InputAction, InputSource } from "./input-source.js";
import { reportingUse, watchLastDevice } from "./last-device.js";

const move = (x: number) =>
  Object.assign(new Event("pointermove"), { movementX: x, movementY: 0 }) as PointerEvent;

describe("the device last used (prompt 22)", () => {
  it("follows the keyboard, the mouse and the gamepad", () => {
    const target = new EventTarget();
    const seen: string[] = [];
    const { gamepadUsed } = watchLastDevice(target, (d) => seen.push(d));
    target.dispatchEvent(move(2));
    expect(seen).toEqual([]); // a knock on the desk
    target.dispatchEvent(move(9));
    gamepadUsed();
    gamepadUsed();
    target.dispatchEvent(new Event("keydown"));
    target.dispatchEvent(new Event("pointerdown"));
    expect(seen).toEqual(["mouse", "gamepad", "keyboard", "mouse"]);
  });

  it("counts a gamepad's buttons, not its unplugging", () => {
    let actions = new Set<InputAction>();
    let used = 0;
    const source = { consumeActions: () => actions } as unknown as InputSource;
    reportingUse(source, () => used++);
    source.consumeActions();
    actions = new Set(["forcePause"]);
    source.consumeActions();
    expect(used).toBe(0);
    actions = new Set(["confirm"]);
    expect(source.consumeActions()).toBe(actions);
    expect(used).toBe(1);
  });
});
