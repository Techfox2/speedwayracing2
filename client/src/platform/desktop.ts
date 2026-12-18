/**
 * The desktop platform (prompt 20 part A): the browser platform with the PC app's differences,
 * chosen at runtime when the app's preload script has put its bridge on the window
 * (./desktop-bridge.ts). This folder is the only place in the client that knows about the PC
 * app; the game only sees `Platform`.
 *
 * - Saves are files: the app reads every saved key once at start, and each change is written
 *   to its own JSON file by the main process (the same keys and formats as the web storage).
 * - Sound may start at once (a desktop app has no autoplay rule).
 * - The device check never shows the "desktop browser only" page: the PC app runs on a PC
 *   (a PC without WebGL2 still gets that message instead of a blank window).
 * - F11 and Alt+Enter toggle fullscreen (`fullscreenKeys`); fullscreen, vsync, the display's
 *   refresh rate and Quit come from the main process.
 */
import type { DesktopBridge } from "./desktop-bridge.js";
import {
  createBrowserPlatform,
  type DesktopWindow,
  type KeyValueStore,
  memoryStore,
  type Platform,
} from "./platform.js";

/**
 * Storage backed by the app's save files: reads come from the snapshot loaded at start (the
 * game reads its settings synchronously), writes update the snapshot and go to the main
 * process, which writes the file safely. If the bridge fails, the values last the session.
 */
export function bridgeStore(bridge: Pick<DesktopBridge, "loadSaves" | "save">): KeyValueStore {
  const values = memoryStore();
  try {
    for (const [key, value] of Object.entries(bridge.loadSaves())) {
      if (typeof value === "string") values.set(key, value);
    }
  } catch {
    // Start with defaults.
  }
  return {
    get: (key) => values.get(key),
    set: (key, value) => {
      values.set(key, value);
      try {
        bridge.save(key, value);
      } catch {
        // Kept in memory for this session.
      }
    },
  };
}

export function desktopWindow(bridge: DesktopBridge): DesktopWindow {
  return {
    os: bridge.os,
    quit: () => bridge.quit(),
    isFullscreen: () => bridge.isFullscreen(),
    setFullscreen: (on) => bridge.setFullscreen(on),
    onFullscreenChange: (callback) => bridge.onFullscreenChange(callback),
    vsync: () => bridge.vsync(),
    setVsync: (on) => bridge.setVsync(on),
    displayRefreshRate: () => bridge.displayRefreshRate(),
  };
}

/** True for the keys that toggle fullscreen in the PC app: F11, and Alt+Enter. */
export function isFullscreenKey(event: {
  readonly code: string;
  readonly altKey: boolean;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
}): boolean {
  if (event.ctrlKey || event.metaKey) return false;
  return (event.code === "F11" && !event.altKey) || (event.code === "Enter" && event.altKey);
}

/**
 * F11 and Alt+Enter toggle fullscreen. Read before anything else on the page (capture phase on
 * the window) and stopped there, so Enter never also confirms a menu choice and the game's own
 * key handling never sees them (they cannot be bound to a game action either).
 */
export function fullscreenKeys(target: EventTarget, toggle: () => void): () => void {
  const onKey = (event: Event) => {
    const key = event as KeyboardEvent;
    if (!isFullscreenKey(key)) return;
    key.preventDefault();
    key.stopImmediatePropagation();
    if (!key.repeat) toggle();
  };
  target.addEventListener("keydown", onKey, { capture: true });
  return () => target.removeEventListener("keydown", onKey, { capture: true });
}

export function createDesktopPlatform(rootSelector: string, bridge: DesktopBridge): Platform {
  const browser = createBrowserPlatform(rootSelector);
  fullscreenKeys(window, () => bridge.setFullscreen(!bridge.isFullscreen()));
  return {
    ...browser,
    storage: bridgeStore(bridge),
    device: () => ({ ...browser.device(), mobile: false }),
    audioNeedsGesture: false,
    desktop: desktopWindow(bridge),
  };
}
