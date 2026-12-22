import { describe, expect, it } from "vitest";
import { DEFAULT_BINDINGS, rebindKey } from "../input/bindings.js";
import { memoryStore } from "../platform/platform.js";
import { DEFAULT_SETTINGS, loadSettings, SETTINGS_KEY, saveSettings } from "./settings.js";

describe("settings (prompt 18)", () => {
  it("round-trips through the store", () => {
    const store = memoryStore();
    const changed = { ...DEFAULT_SETTINGS, masterVolume: 0.3, muted: true, hints: false };
    saveSettings(store, changed);
    expect(loadSettings(store)).toEqual(changed);
  });

  it("falls back to the default value by value", () => {
    const store = memoryStore();
    expect(loadSettings(store)).toEqual(DEFAULT_SETTINGS);
    store.set(SETTINGS_KEY, JSON.stringify({ masterVolume: 4, engineVolume: 0.2, muted: "yes" }));
    expect(loadSettings(store)).toEqual({ ...DEFAULT_SETTINGS, engineVolume: 0.2 });
    store.set(SETTINGS_KEY, "{not json");
    expect(loadSettings(store)).toEqual(DEFAULT_SETTINGS);
  });
});

describe("the UI size (prompt 22)", () => {
  it("is kept, and falls back to 100 % for old saves and for sizes not offered", () => {
    const store = memoryStore();
    expect(DEFAULT_SETTINGS.uiScale).toBe(1);
    saveSettings(store, { ...DEFAULT_SETTINGS, uiScale: 1.3 });
    expect(loadSettings(store).uiScale).toBe(1.3);
    store.set(SETTINGS_KEY, JSON.stringify({ uiScale: 9, muted: true }));
    expect(loadSettings(store)).toEqual({ ...DEFAULT_SETTINGS, muted: true });
  });
});

describe("settings (prompt 20 part B)", () => {
  it("keeps vibration, the display settings and the bindings with the rest", () => {
    const store = memoryStore();
    const bindings = rebindKey(DEFAULT_BINDINGS, "steerLeft", 0, "KeyJ").bindings;
    const changed = {
      ...DEFAULT_SETTINGS,
      vibration: false,
      renderScale: 1.5,
      frameCap: 144 as const,
      bindings,
    };
    saveSettings(store, changed);
    expect(loadSettings(store)).toEqual(changed);
  });

  it("checks the new values one by one", () => {
    const store = memoryStore();
    expect(DEFAULT_SETTINGS).toMatchObject({
      vibration: true,
      renderScale: 1,
      frameCap: "display",
    });
    store.set(
      SETTINGS_KEY,
      JSON.stringify({ renderScale: 3, frameCap: 75, vibration: false, bindings: { keys: 1 } }),
    );
    expect(loadSettings(store)).toEqual({ ...DEFAULT_SETTINGS, vibration: false });
  });
});
