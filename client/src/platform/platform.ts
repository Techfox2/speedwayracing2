/**
 * Platform layer: the only place that touches browser globals (window, document,
 * performance). The PC wrapper (desktop/, later) can supply its own implementation of this
 * interface and reuse the rest of the client unchanged.
 */
import type { GamepadLike } from "../input/gamepad.js";
import type { HardwareHints } from "../render/quality.js";

export interface Viewport {
  readonly width: number;
  readonly height: number;
  readonly pixelRatio: number;
}

/** Small key/value storage for settings. Never throws; may forget everything (fallback). */
export interface KeyValueStore {
  get(key: string): string | null;
  set(key: string, value: string): void;
}

/** Storage that lives only as long as the page (when the browser blocks localStorage). */
export function memoryStore(): KeyValueStore {
  const values = new Map<string, string>();
  return {
    get: (key) => values.get(key) ?? null,
    set: (key, value) => {
      values.set(key, value);
    },
  };
}

/** localStorage when it works (it can throw in private modes or when disabled). */
function browserStore(): KeyValueStore {
  const fallback = memoryStore();
  let local: Storage | undefined;
  try {
    local = window.localStorage;
    const probe = "__probe__";
    local.setItem(probe, probe);
    local.removeItem(probe);
  } catch {
    local = undefined;
  }
  if (!local) return fallback;
  const store = local;
  return {
    get: (key) => {
      try {
        return store.getItem(key);
      } catch {
        return fallback.get(key);
      }
    },
    set: (key, value) => {
      try {
        store.setItem(key, value);
      } catch {
        fallback.set(key, value);
      }
    },
  };
}

export interface Platform {
  /** Milliseconds from a monotonic clock. */
  now(): number;
  requestFrame(callback: () => void): void;
  viewport(): Viewport;
  /** Element the game renders into and puts its overlays in. */
  readonly root: HTMLElement;
  /** Where keyboard events are read from. */
  readonly inputTarget: EventTarget;
  /** Connected gamepads, polled once per frame (empty if the Gamepad API is missing). */
  gamepads(): readonly (GamepadLike | null)[];
  setTitle(title: string): void;
  /** Calls back on resize; returns an unsubscribe function. */
  onResize(callback: () => void): () => void;
  /** Calls back when the page is hidden (tab switch, minimise) or shown again. */
  onVisibilityChange(callback: (hidden: boolean) => void): () => void;
  /** Calls back when the window loses focus (keys may be released without events). */
  onBlur(callback: () => void): () => void;
  /** GPU name, CPU cores and memory, for choosing the default graphics preset. */
  hardware(): HardwareHints;
  /** Reloads the page (after a loading error). */
  reload(): void;
  /** Settings storage (start-screen choices). */
  readonly storage: KeyValueStore;
}

/** Reads the GPU's name from a throwaway WebGL context (undefined if unavailable). */
function gpuName(): string | undefined {
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    if (!gl) return undefined;
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return name;
  } catch {
    return undefined;
  }
}

/** Device pixel ratio is capped to keep fill-rate reasonable on high-DPI laptops. */
const MAX_PIXEL_RATIO = 2;

export function createBrowserPlatform(rootSelector: string): Platform {
  const root = document.querySelector<HTMLElement>(rootSelector);
  if (!root) throw new Error(`Root element ${rootSelector} not found`);
  const listen = (target: EventTarget, type: string, fn: () => void) => {
    target.addEventListener(type, fn);
    return () => target.removeEventListener(type, fn);
  };
  return {
    root,
    inputTarget: window,
    gamepads: () => (typeof navigator.getGamepads === "function" ? navigator.getGamepads() : []),
    now: () => performance.now(),
    requestFrame: (callback) => {
      requestAnimationFrame(() => callback());
    },
    viewport: () => ({
      width: window.innerWidth,
      height: window.innerHeight,
      pixelRatio: Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO),
    }),
    setTitle: (title) => {
      document.title = title;
    },
    onResize: (callback) => listen(window, "resize", callback),
    onVisibilityChange: (callback) =>
      listen(document, "visibilitychange", () => callback(document.visibilityState === "hidden")),
    onBlur: (callback) => listen(window, "blur", callback),
    hardware: () => ({
      gpu: gpuName(),
      cores: navigator.hardwareConcurrency || undefined,
      memoryGb: (navigator as { deviceMemory?: number }).deviceMemory,
    }),
    reload: () => window.location.reload(),
    storage: browserStore(),
  };
}
