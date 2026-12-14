/**
 * The player's settings (prompt 18): volumes, mute and first-race hints, saved between visits
 * through the platform's storage. Like the start-screen choices, every value is checked on
 * load and anything missing or invalid falls back to its default on its own; if the browser
 * keeps nothing, the settings last for the session.
 */
import type { KeyValueStore } from "../platform/platform.js";

export interface GameSettings {
  /** Volumes 0..1. */
  readonly masterVolume: number;
  readonly engineVolume: number;
  readonly effectsVolume: number;
  readonly musicVolume: number;
  readonly muted: boolean;
  /** Show the hints during the player's first race (prompt 18 part C). */
  readonly hints: boolean;
}

export const DEFAULT_SETTINGS: GameSettings = {
  masterVolume: 0.8,
  engineVolume: 0.8,
  effectsVolume: 0.8,
  musicVolume: 0.5,
  muted: false,
  hints: true,
};

/** Storage key. Neutral on purpose: never the game's name. */
export const SETTINGS_KEY = "settings.v1";

const VOLUMES = ["masterVolume", "engineVolume", "effectsVolume", "musicVolume"] as const;
const FLAGS = ["muted", "hints"] as const;

export function loadSettings(store: KeyValueStore): GameSettings {
  let saved: Record<string, unknown> = {};
  try {
    const raw = store.get(SETTINGS_KEY);
    const parsed: unknown = raw === null ? {} : JSON.parse(raw);
    if (parsed && typeof parsed === "object") saved = parsed as Record<string, unknown>;
  } catch {
    saved = {};
  }
  const out: Record<string, number | boolean> = { ...DEFAULT_SETTINGS };
  for (const key of VOLUMES) {
    const v = saved[key];
    if (typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 1) out[key] = v;
  }
  for (const key of FLAGS) {
    const v = saved[key];
    if (typeof v === "boolean") out[key] = v;
  }
  return out as unknown as GameSettings;
}

export function saveSettings(store: KeyValueStore, settings: GameSettings): void {
  store.set(SETTINGS_KEY, JSON.stringify(settings));
}
