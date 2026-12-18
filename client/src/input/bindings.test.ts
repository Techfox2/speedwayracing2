import { describe, expect, it } from "vitest";
import {
  BINDABLE_ACTIONS,
  buttonActions,
  buttonLabel,
  DEFAULT_BINDINGS,
  driveKeysText,
  isDefault,
  keyActions,
  keyLabel,
  keysText,
  PAD,
  parseBindings,
  rebindButton,
  rebindKey,
  resetBindings,
  steerKeysText,
} from "./bindings.js";

describe("default bindings (prompt 20 part B)", () => {
  it("are the controls before rebinding", () => {
    const keys = keyActions(DEFAULT_BINDINGS);
    expect(keys.get("Escape")).toEqual(["pause", "back"]);
    expect(keys.get("KeyP")).toEqual(["pause"]);
    expect(keys.get("KeyR")).toEqual(["pitService"]);
    expect(keys.get("KeyT")).toEqual(["toggleTyres"]);
    expect(keys.get("KeyL")).toEqual(["toggleStandings"]);
    expect(keys.get("KeyM")).toEqual(["toggleMute"]);
    expect(keys.get("F3")).toEqual(["toggleDebug"]);
    // W A S D move through menus too; the arrows are menu keys of their own.
    expect(keys.get("KeyW")).toEqual(["up"]);
    expect(keys.get("KeyA")).toEqual(["left"]);
    expect(keys.get("ArrowLeft")).toEqual(["left"]);
    const buttons = buttonActions(DEFAULT_BINDINGS);
    expect(buttons.get(PAD.start)).toEqual(["pause", "confirm"]);
    expect(buttons.get(PAD.rightBumper)).toEqual(["pitService"]);
    expect(buttons.get(PAD.back)).toEqual(["toggleDebug"]);
    expect(isDefault(DEFAULT_BINDINGS)).toBe(true);
  });

  it("name the keys for the screens", () => {
    expect(keysText(DEFAULT_BINDINGS, "throttle")).toBe("W or ↑");
    expect(steerKeysText(DEFAULT_BINDINGS)).toBe("A / D or ← / →");
    expect(driveKeysText(DEFAULT_BINDINGS)).toBe("W A S D or arrows");
    expect(keyLabel("Escape")).toBe("Esc");
    expect(keyLabel(null)).toBe("—");
    expect(buttonLabel(PAD.leftTrigger)).toBe("LT");
  });
});

describe("rebinding keys", () => {
  it("binds a free key and drives with it", () => {
    const { bindings, result } = rebindKey(DEFAULT_BINDINGS, "steerLeft", 0, "KeyJ");
    expect(result).toEqual({ kind: "set" });
    expect(bindings.keys.steerLeft).toEqual(["KeyJ", "ArrowLeft"]);
    expect(keyActions(bindings).get("KeyJ")).toEqual(["left"]);
    expect(keyActions(bindings).has("KeyA")).toBe(false);
    expect(driveKeysText(bindings)).toBe("W J S D or arrows");
    expect(isDefault(bindings)).toBe(false);
  });

  it("swaps a key another action has", () => {
    const { bindings, result } = rebindKey(DEFAULT_BINDINGS, "throttle", 0, "KeyS");
    expect(result).toEqual({ kind: "swapped", other: "brake" });
    expect(bindings.keys.throttle).toEqual(["KeyS", "ArrowUp"]);
    expect(bindings.keys.brake).toEqual(["KeyW", "ArrowDown"]);
  });

  it("moves a key into an empty slot, unless that leaves a driving control with none", () => {
    const moved = rebindKey(DEFAULT_BINDINGS, "pause", 1, "KeyR");
    expect(moved.result).toEqual({ kind: "moved", other: "pitService" });
    expect(moved.bindings.keys.pitService).toEqual([null, null]);
    // Brake down to one key, then give that key to the pause's empty slot: refused.
    const one = rebindKey(DEFAULT_BINDINGS, "pause", 1, "ArrowDown").bindings;
    expect(one.keys.brake).toEqual(["KeyS", null]);
    const refused = rebindKey(one, "toggleMute", 1, "KeyS");
    expect(refused.result).toEqual({ kind: "refused", reason: "lastKey", other: "brake" });
    expect(refused.bindings).toBe(one);
  });

  it("swaps an action's own two keys", () => {
    const { bindings } = rebindKey(DEFAULT_BINDINGS, "throttle", 0, "ArrowUp");
    expect(bindings.keys.throttle).toEqual(["ArrowUp", "KeyW"]);
  });

  it("never binds Escape or F11, and leaves an unchanged key alone", () => {
    for (const code of ["Escape", "F11"]) {
      const r = rebindKey(DEFAULT_BINDINGS, "pause", 0, code);
      expect(r.result).toEqual({ kind: "refused", reason: "reserved" });
      expect(r.bindings).toBe(DEFAULT_BINDINGS);
    }
    expect(rebindKey(DEFAULT_BINDINGS, "throttle", 0, "KeyW").result).toEqual({
      kind: "unchanged",
    });
  });

  it("keeps Escape as pause and back whatever the bindings", () => {
    let b = DEFAULT_BINDINGS;
    b = rebindKey(b, "pause", 0, "KeyQ").bindings;
    expect(keyActions(b).get("Escape")).toEqual(["pause", "back"]);
    expect(keyActions(b).get("KeyQ")).toEqual(["pause"]);
    expect(keyActions(b).has("KeyP")).toBe(false);
  });
});

describe("rebinding buttons", () => {
  it("swaps buttons and refuses Start, Home and a pedal's only button", () => {
    const swapped = rebindButton(DEFAULT_BINDINGS, "throttle", PAD.a);
    expect(swapped.result).toEqual({ kind: "set" });
    expect(swapped.bindings.buttons.throttle).toBe(PAD.a);
    const s2 = rebindButton(DEFAULT_BINDINGS, "toggleTyres", PAD.y);
    expect(s2.result).toEqual({ kind: "swapped", other: "toggleStandings" });
    expect(s2.bindings.buttons.toggleStandings).toBe(PAD.x);
    expect(rebindButton(DEFAULT_BINDINGS, "pause", PAD.start).result.kind).toBe("refused");
    expect(rebindButton(DEFAULT_BINDINGS, "pause", PAD.home).result.kind).toBe("refused");
    // The pause has no button: taking the brake's would leave the brake with none.
    expect(rebindButton(DEFAULT_BINDINGS, "pause", PAD.leftTrigger).result).toEqual({
      kind: "refused",
      reason: "lastKey",
      other: "brake",
    });
    // Mute has none either: the tyre panel's button moves over.
    const moved = rebindButton(DEFAULT_BINDINGS, "toggleMute", PAD.x);
    expect(moved.result).toEqual({ kind: "moved", other: "toggleTyres" });
    expect(moved.bindings.buttons.toggleTyres).toBeNull();
  });
});

describe("saving bindings", () => {
  it("round-trips through JSON and resets to the defaults", () => {
    const b = rebindButton(
      rebindKey(DEFAULT_BINDINGS, "brake", 1, "KeyK").bindings,
      "pause",
      PAD.b,
    ).bindings;
    expect(parseBindings(JSON.parse(JSON.stringify(b)))).toEqual(b);
    expect(resetBindings()).toEqual(DEFAULT_BINDINGS);
  });

  it("falls back to the defaults for anything broken", () => {
    expect(parseBindings(undefined)).toEqual(DEFAULT_BINDINGS);
    expect(parseBindings({ keys: {}, buttons: {} })).toEqual(DEFAULT_BINDINGS);
    const broken = JSON.parse(JSON.stringify(DEFAULT_BINDINGS));
    broken.keys.throttle = [null, null];
    expect(parseBindings(broken)).toEqual(DEFAULT_BINDINGS);
    const reserved = JSON.parse(JSON.stringify(DEFAULT_BINDINGS));
    reserved.keys.pause = ["Escape", null];
    expect(parseBindings(reserved)).toEqual(DEFAULT_BINDINGS);
    const twice = JSON.parse(JSON.stringify(DEFAULT_BINDINGS));
    twice.keys.pause = ["KeyW", null];
    expect(parseBindings(twice)).toEqual(DEFAULT_BINDINGS);
    expect(BINDABLE_ACTIONS.length).toBe(10);
  });
});
