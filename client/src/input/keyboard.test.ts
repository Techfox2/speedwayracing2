import { FIXED_DT } from "@game/shared";
import { describe, expect, it } from "vitest";
import { DEFAULT_BINDINGS, rebindKey } from "./bindings.js";
import { createKeyboardInput } from "./keyboard.js";
import { RebindCapture } from "./rebind-capture.js";

function key(type: "keydown" | "keyup", code: string, repeat = false): Event {
  const event = new Event(type, { cancelable: true });
  Object.assign(event, { code, repeat });
  return event;
}

describe("keyboard input", () => {
  it("holds driving keys and reports one-shot actions once per press", () => {
    const target = new EventTarget();
    const kb = createKeyboardInput(target);
    target.dispatchEvent(key("keydown", "ArrowUp"));
    target.dispatchEvent(key("keydown", "Escape"));
    target.dispatchEvent(key("keydown", "Escape", true)); // auto-repeat: ignored
    expect(kb.sample(FIXED_DT, { speed: 0 }).throttle).toBe(1);
    // ↑ also moves up in menus; screens ignore actions they do not use.
    expect([...kb.consumeActions()].sort()).toEqual(["back", "pause", "up"]);
    expect(kb.consumeActions().size).toBe(0);
    target.dispatchEvent(key("keyup", "ArrowUp"));
    expect(kb.sample(FIXED_DT, { speed: 0 }).throttle).toBe(0);
    kb.dispose();
  });

  it("R switches the pit service (prompt 15)", () => {
    const target = new EventTarget();
    const kb = createKeyboardInput(target);
    target.dispatchEvent(key("keydown", "KeyR"));
    expect([...kb.consumeActions()]).toEqual(["pitService"]);
    kb.dispose();
  });

  it("M mutes and unmutes (prompt 18)", () => {
    const target = new EventTarget();
    const kb = createKeyboardInput(target);
    target.dispatchEvent(key("keydown", "KeyM"));
    expect([...kb.consumeActions()]).toEqual(["toggleMute"]);
    kb.dispose();
  });

  it("forgets held keys and steering on releaseAll", () => {
    const target = new EventTarget();
    const kb = createKeyboardInput(target);
    target.dispatchEvent(key("keydown", "KeyD"));
    expect(kb.sample(FIXED_DT, { speed: 0 }).steer).toBeGreaterThan(0);
    kb.releaseAll();
    expect(kb.sample(FIXED_DT, { speed: 0 }).steer).toBe(0);
  });

  it("drives with rebound keys at once (prompt 20 part B)", () => {
    const target = new EventTarget();
    let bindings = DEFAULT_BINDINGS;
    const kb = createKeyboardInput(target, () => bindings);
    bindings = rebindKey(bindings, "steerLeft", 0, "KeyJ").bindings;
    target.dispatchEvent(key("keydown", "KeyA"));
    expect(kb.sample(FIXED_DT, { speed: 0 }).steer).toBe(0);
    target.dispatchEvent(key("keydown", "KeyJ"));
    expect(kb.sample(FIXED_DT, { speed: 0 }).steer).toBeLessThan(0);
    expect([...kb.consumeActions()]).toEqual(["left"]);
    kb.dispose();
  });

  it("hands the next key to a rebind, and Escape cancels it", () => {
    const target = new EventTarget();
    const capture = new RebindCapture();
    const kb = createKeyboardInput(target, () => DEFAULT_BINDINGS, capture);
    const got: unknown[] = [];
    capture.listen("key", (press) => got.push(press));
    target.dispatchEvent(key("keydown", "KeyW"));
    expect(got).toEqual([{ kind: "key", code: "KeyW" }]);
    expect(kb.consumeActions().size).toBe(0);
    expect(kb.sample(FIXED_DT, { speed: 0 }).throttle).toBe(0);
    capture.listen("key", (press) => got.push(press));
    target.dispatchEvent(key("keydown", "Escape"));
    expect(got[1]).toEqual({ kind: "cancel" });
    expect(kb.consumeActions().size).toBe(0);
    // Not listening any more: keys drive again.
    target.dispatchEvent(key("keydown", "KeyW"));
    expect(kb.sample(FIXED_DT, { speed: 0 }).throttle).toBe(1);
    kb.dispose();
  });
});
