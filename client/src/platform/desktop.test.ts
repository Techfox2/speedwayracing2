import { describe, expect, it } from "vitest";
import { bridgeStore, fullscreenKeys, isFullscreenKey } from "./desktop.js";
import { findDesktopBridge } from "./desktop-bridge.js";

describe("bridgeStore (the PC app's saves, seen from the client)", () => {
  it("reads the saves loaded at start and writes each change through", () => {
    const written: [string, string][] = [];
    const store = bridgeStore({
      loadSaves: () => ({ "settings.v1": '{"muted":true}' }),
      save: (key, value) => written.push([key, value]),
    });
    expect(store.get("settings.v1")).toBe('{"muted":true}');
    expect(store.get("hints.v1")).toBeNull();
    store.set("hints.v1", '["steer"]');
    expect(store.get("hints.v1")).toBe('["steer"]');
    expect(written).toEqual([["hints.v1", '["steer"]']]);
  });

  it("keeps working for the session if the bridge fails", () => {
    const store = bridgeStore({
      loadSaves: () => {
        throw new Error("no main process");
      },
      save: () => {
        throw new Error("disk full");
      },
    });
    store.set("settings.v1", "{}");
    expect(store.get("settings.v1")).toBe("{}");
  });
});

describe("findDesktopBridge", () => {
  it("finds the bridge only when the app's preload put it there", () => {
    expect(findDesktopBridge({})).toBeUndefined();
    expect(findDesktopBridge({ desktopBridge: { version: 2 } })).toBeUndefined();
    const bridge = { version: 1 };
    expect(findDesktopBridge({ desktopBridge: bridge })).toBe(bridge);
  });
});

describe("fullscreen keys (F11 and Alt+Enter in the PC app)", () => {
  const key = (code: string, mods: { altKey?: boolean; ctrlKey?: boolean } = {}) =>
    Object.assign(new Event("keydown", { cancelable: true }), {
      code,
      altKey: mods.altKey ?? false,
      ctrlKey: mods.ctrlKey ?? false,
      metaKey: false,
      repeat: false,
    });

  it("knows F11 and Alt+Enter, not Enter or Ctrl+Alt+Enter", () => {
    expect(isFullscreenKey(key("F11"))).toBe(true);
    expect(isFullscreenKey(key("Enter", { altKey: true }))).toBe(true);
    expect(isFullscreenKey(key("Enter"))).toBe(false);
    expect(isFullscreenKey(key("Enter", { altKey: true, ctrlKey: true }))).toBe(false);
  });

  it("toggles and stops the key before the game sees it", () => {
    const target = new EventTarget();
    let toggles = 0;
    const seen: string[] = [];
    fullscreenKeys(target, () => toggles++);
    target.addEventListener("keydown", (e) => seen.push((e as Event & { code: string }).code));
    target.dispatchEvent(key("Enter", { altKey: true }));
    target.dispatchEvent(key("Enter"));
    expect(toggles).toBe(1);
    expect(seen).toEqual(["Enter"]);
  });
});
