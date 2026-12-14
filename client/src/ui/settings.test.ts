import { describe, expect, it } from "vitest";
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
