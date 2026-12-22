/**
 * The player's settings (prompt 18): volumes, mute and first-race hints, saved between visits
 * through the platform's storage. Like the start-screen choices, every value is checked on
 * load and anything missing or invalid falls back to its default on its own; if the browser
 * keeps nothing, the settings last for the session. Prompt 20 part B adds controller
 * vibration and the key and button bindings (web and PC), and the render scale and frame-rate
 * cap (shown in the PC app only; a browser keeps the defaults, which change nothing).
 */
import { FRAME_CAPS, type FrameCap } from "../game/frame-cap.js";
import { type Bindings, DEFAULT_BINDINGS, parseBindings } from "../input/bindings.js";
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
  /** Controller vibration on contact, wall hits, kerbs and gravel (prompt 20). */
  readonly vibration: boolean;
  /** Render resolution, × the graphics preset's own (prompt 20, PC app): 0.5..2. */
  readonly renderScale: number;
  /** Frame-rate cap (prompt 20, PC app). */
  readonly frameCap: FrameCap;
  /** Size of the interface, × its own (prompt 22): 0.8..1.3. */
  readonly uiScale: number;
  /** Keys and gamepad buttons (prompt 20). */
  readonly bindings: Bindings;
}

export const DEFAULT_SETTINGS: GameSettings = {
  masterVolume: 0.8,
  engineVolume: 0.8,
  effectsVolume: 0.8,
  musicVolume: 0.5,
  muted: false,
  hints: true,
  vibration: true,
  renderScale: 1,
  frameCap: "display",
  uiScale: 1,
  bindings: DEFAULT_BINDINGS,
};

/** The render scales offered (Settings → Display). */
export const RENDER_SCALES: readonly number[] = [0.5, 0.75, 1, 1.25, 1.5, 2];

/** The UI sizes offered (Settings → General, prompt 22). */
export const UI_SCALES: readonly number[] = [0.8, 0.9, 1, 1.1, 1.2, 1.3];

/** Storage key. Neutral on purpose: never the game's name. */
export const SETTINGS_KEY = "settings.v1";

const VOLUMES = ["masterVolume", "engineVolume", "effectsVolume", "musicVolume"] as const;
const FLAGS = ["muted", "hints", "vibration"] as const;

export function loadSettings(store: KeyValueStore): GameSettings {
  let saved: Record<string, unknown> = {};
  try {
    const raw = store.get(SETTINGS_KEY);
    const parsed: unknown = raw === null ? {} : JSON.parse(raw);
    if (parsed && typeof parsed === "object") saved = parsed as Record<string, unknown>;
  } catch {
    saved = {};
  }
  const out: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  for (const key of VOLUMES) {
    const v = saved[key];
    if (typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 1) out[key] = v;
  }
  for (const key of FLAGS) {
    const v = saved[key];
    if (typeof v === "boolean") out[key] = v;
  }
  const scale = saved.renderScale;
  if (typeof scale === "number" && RENDER_SCALES.includes(scale)) out.renderScale = scale;
  const ui = saved.uiScale;
  if (typeof ui === "number" && UI_SCALES.includes(ui)) out.uiScale = ui;
  const cap = FRAME_CAPS.find((c) => c === saved.frameCap);
  if (cap !== undefined) out.frameCap = cap;
  if (saved.bindings !== undefined) out.bindings = parseBindings(saved.bindings);
  return out as unknown as GameSettings;
}

export function saveSettings(store: KeyValueStore, settings: GameSettings): void {
  store.set(SETTINGS_KEY, JSON.stringify(settings));
}
