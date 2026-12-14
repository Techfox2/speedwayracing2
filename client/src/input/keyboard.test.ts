import { FIXED_DT } from "@game/shared";
import { describe, expect, it } from "vitest";
import { createKeyboardInput } from "./keyboard.js";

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
});
