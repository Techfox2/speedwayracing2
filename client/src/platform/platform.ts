/**
 * Platform layer: the only place that touches browser globals (window, document,
 * performance). The PC app (desktop/, prompt 20) supplies its own implementation
 * (./desktop.ts), chosen at runtime by `createPlatform` (./create.ts); the rest of the client
 * is the same in a browser and in the app.
 */
import type { GamepadLike } from "../input/gamepad.js";
import type { HardwareHints } from "../render/quality.js";
import type { DesktopOs } from "./desktop-bridge.js";

/**
 * What only the PC app has (prompt 20): its window and Quit. Undefined in a browser, so the
 * game shows the PC-only settings (Display) and the start screen's Quit only in the app.
 */
export interface DesktopWindow {
  readonly os: DesktopOs;
  quit(): void;
  isFullscreen(): boolean;
  setFullscreen(on: boolean): void;
  /** Calls back whenever the window enters or leaves fullscreen (F11, Alt+Enter, the OS). */
  onFullscreenChange(callback: (on: boolean) => void): void;
  /** Vsync as the app started, and at the next launch (it applies after a restart). */
  vsync(): { readonly now: boolean; readonly next: boolean };
  setVsync(on: boolean): void;
  /** Refresh rate of the window's display, Hz (0 if unknown). */
  displayRefreshRate(): number;
}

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
  /** The document's root element, which carries the theme's custom properties. */
  readonly documentRoot: HTMLElement;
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
  /**
   * What the web version needs (prompt 18 part D, #8): WebGL2, and a desktop rather than a
   * phone or tablet.
   */
  device(): DeviceSupport;
  /** Reloads the page (after a loading error). */
  reload(): void;
  /** The player asked their system for less motion (`prefers-reduced-motion`), read live. */
  reducedMotion(): boolean;
  /** Settings storage (start-screen choices, settings, championship saves). */
  readonly storage: KeyValueStore;
  /**
   * A new AudioContext, or undefined if the browser has no Web Audio. Browsers only let it
   * run after a user gesture, so call it from `onUserGesture` (prompt 18).
   */
  createAudioContext(): AudioContext | undefined;
  /**
   * Calls back on every key press, click or touch, while the browser still counts it as a
   * user gesture (gamepad buttons do not count). Returns an unsubscribe function.
   */
  onUserGesture(callback: () => void): () => void;
  /**
   * Whether sound must wait for a user gesture (a browser's autoplay rule). False in the PC
   * app, where the menu music starts at once (prompt 20).
   */
  readonly audioNeedsGesture: boolean;
  /** The PC app's window and Quit (prompt 20); undefined in a browser. */
  readonly desktop: DesktopWindow | undefined;
}

export interface DeviceSupport {
  readonly webgl2: boolean;
  /** A phone or tablet, by its operating system (see `isPhoneOrTablet`). */
  readonly mobile: boolean;
}

/** True if the browser can make a WebGL2 context. */
function hasWebGL2(): boolean {
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    if (!gl) return false;
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}

/** What the browser says about itself, for `isPhoneOrTablet`. */
export interface DeviceHints {
  /** `navigator.userAgentData.mobile`, where the browser has it. */
  readonly uaMobile?: boolean | undefined;
  readonly userAgent: string;
  readonly maxTouchPoints: number;
}

/**
 * A phone or tablet: the browser says it is mobile, or its user agent names a phone or tablet
 * system (Android, iPhone, iPad, iPod), or an iPad that reports a Mac (touch points on
 * "Macintosh"). Only the operating system decides, never the pointer: a Windows tablet or
 * 2-in-1 (for example a Surface, also in tablet posture or with the keyboard folded back)
 * reports touch as its main pointer but runs the desktop browser with a keyboard, so it counts
 * as a desktop. Phones and tablets can still choose "Play anyway" on the unsupported screen.
 */
export function isPhoneOrTablet(hints: DeviceHints): boolean {
  const ua = hints.userAgent;
  if (hints.uaMobile === true) return true;
  if (/Android|iPhone|iPad|iPod/i.test(ua)) return true;
  if (/Windows NT|CrOS|X11/.test(ua)) return false;
  if (/Macintosh/.test(ua) && hints.maxTouchPoints > 1) return true;
  return /Mobile/i.test(ua);
}

function isMobileDevice(): boolean {
  const nav = navigator as Navigator & { userAgentData?: { mobile?: boolean } };
  return isPhoneOrTablet({
    uaMobile: nav.userAgentData?.mobile,
    userAgent: navigator.userAgent,
    maxTouchPoints: navigator.maxTouchPoints,
  });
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
    documentRoot: document.documentElement,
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
    device: () => ({ webgl2: hasWebGL2(), mobile: isMobileDevice() }),
    reload: () => window.location.reload(),
    reducedMotion: () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    storage: browserStore(),
    createAudioContext: () => {
      const Ctor =
        window.AudioContext ??
        (window as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      return Ctor === undefined ? undefined : new Ctor({ latencyHint: "interactive" });
    },
    onUserGesture: (callback) => {
      // Capture phase: the callback runs before any handler can stop the event.
      const options = { capture: true };
      const types = ["keydown", "pointerdown", "touchend"] as const;
      for (const type of types) window.addEventListener(type, callback, options);
      return () => {
        for (const type of types) window.removeEventListener(type, callback, options);
      };
    },
    audioNeedsGesture: true,
    desktop: undefined,
  };
}
