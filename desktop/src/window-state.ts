/**
 * The window the PC app remembers (prompt 20 part A): its size, position, maximised and
 * fullscreen state, and the vsync choice (which only takes effect at the next launch: Chromium
 * reads it from the command line). Kept in `window.json` in the user-data folder, apart from
 * the game's saves, because the main process needs it before the window exists.
 *
 * Plain Node (no Electron), so the unit tests can check it.
 */
import type { FileStore } from "./storage.js";

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface WindowState {
  /** Size and position of the window when not maximised or fullscreen. */
  readonly bounds: Rect | undefined;
  readonly maximized: boolean;
  readonly fullscreen: boolean;
  /** Vsync on (the default) or off; off also lifts Chromium's frame-rate limit. */
  readonly vsync: boolean;
}

/** The first launch: a 1280 × 720 window, centred by Electron. */
export const DEFAULT_WINDOW_STATE: WindowState = {
  bounds: undefined,
  maximized: false,
  fullscreen: false,
  vsync: true,
};
export const DEFAULT_SIZE = { width: 1280, height: 720 } as const;
/** The smallest window the menus are laid out for (800 × 600, design-language.md). */
export const MIN_SIZE = { width: 800, height: 600 } as const;

/** Storage key of the window state. Neutral (CLAUDE.md name rule). */
export const WINDOW_KEY = "window.v1";

const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Checks every value of a saved state; anything invalid falls back to its default alone. */
export function parseWindowState(text: string | undefined): WindowState {
  let raw: Record<string, unknown> = {};
  try {
    const parsed: unknown = text === undefined ? {} : JSON.parse(text);
    if (parsed && typeof parsed === "object") raw = parsed as Record<string, unknown>;
  } catch {
    raw = {};
  }
  const b = raw.bounds as Record<string, unknown> | undefined;
  const bounds =
    b && finite(b.x) && finite(b.y) && finite(b.width) && finite(b.height)
      ? {
          x: Math.round(b.x),
          y: Math.round(b.y),
          width: Math.round(b.width),
          height: Math.round(b.height),
        }
      : undefined;
  const flag = (key: string, fallback: boolean) =>
    typeof raw[key] === "boolean" ? (raw[key] as boolean) : fallback;
  return {
    bounds,
    maximized: flag("maximized", DEFAULT_WINDOW_STATE.maximized),
    fullscreen: flag("fullscreen", DEFAULT_WINDOW_STATE.fullscreen),
    vsync: flag("vsync", DEFAULT_WINDOW_STATE.vsync),
  };
}

/** How much of `a` lies inside `b`, px². */
function overlap(a: Rect, b: Rect): number {
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

/**
 * The saved bounds if the window would still be usable there, else undefined (Electron then
 * centres a default window). A window counts as usable when at least half of the strip along
 * the top of its first 200 px (where the title bar is) is on one of today's displays (a monitor
 * may have been unplugged since); it is then shrunk and moved to fit that display's work area.
 */
export function fitToDisplays(
  bounds: Rect | undefined,
  workAreas: readonly Rect[],
): Rect | undefined {
  if (!bounds) return undefined;
  const titleBar: Rect = {
    x: bounds.x,
    y: bounds.y,
    width: Math.min(bounds.width, 200),
    height: 100,
  };
  const area = workAreas.find(
    (w) => overlap(titleBar, w) >= (titleBar.width * titleBar.height) / 2,
  );
  if (!area) return undefined;
  const width = Math.max(MIN_SIZE.width, Math.min(bounds.width, area.width));
  const height = Math.max(MIN_SIZE.height, Math.min(bounds.height, area.height));
  const x = Math.min(Math.max(bounds.x, area.x), area.x + area.width - Math.min(width, area.width));
  const y = Math.min(
    Math.max(bounds.y, area.y),
    area.y + area.height - Math.min(height, area.height),
  );
  return { x, y, width, height };
}

/** Loads and saves the window state through a FileStore (safe writes, damaged-file fallback). */
export class WindowStateStore {
  private state: WindowState;

  constructor(private readonly store: FileStore) {
    this.state = parseWindowState(store.loadAll().values[WINDOW_KEY]);
  }

  get current(): WindowState {
    return this.state;
  }

  update(patch: Partial<WindowState>): void {
    this.state = { ...this.state, ...patch };
    try {
      this.store.set(WINDOW_KEY, JSON.stringify(this.state));
    } catch {
      // A read-only profile: the window is remembered for this session only.
    }
  }
}
