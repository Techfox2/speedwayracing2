/**
 * The IPC channels between the preload script and the main process (prompt 20 part A). One
 * list, bundled into both, so the names cannot drift apart.
 */
export const CHANNEL = {
  /** Sync: every saved key/value pair. */
  loadSaves: "saves:load",
  /** Async: save one key. */
  save: "saves:set",
  /** Sync: is the window fullscreen? */
  getFullscreen: "window:get-fullscreen",
  /** Async: enter or leave fullscreen. */
  setFullscreen: "window:set-fullscreen",
  /** Main → page: the window entered or left fullscreen. */
  fullscreenChanged: "window:fullscreen-changed",
  /** Sync: vsync now and at the next launch. */
  getVsync: "vsync:get",
  /** Async: vsync at the next launch. */
  setVsync: "vsync:set",
  /** Sync: the refresh rate of the window's display, Hz. */
  refreshRate: "display:refresh-rate",
  /** Async: quit the app. */
  quit: "app:quit",
} as const;

/** Keys the page may save: the game's short neutral keys, never a path. */
export const SAVE_KEY_PATTERN = /^[A-Za-z0-9._-]{1,64}$/;
/** The largest value the page may save, characters (a full season is about 10 kB). */
export const MAX_SAVE_LENGTH = 1_000_000;

/** True if a save request from the page is well formed. */
export function isValidSave(key: unknown, value: unknown): key is string {
  return (
    typeof key === "string" &&
    SAVE_KEY_PATTERN.test(key) &&
    typeof value === "string" &&
    value.length <= MAX_SAVE_LENGTH
  );
}
