/**
 * The PC app's bridge (prompt 20 part A): the few things the desktop platform needs from the
 * Electron main process, and nothing else. The app's preload script (desktop/src/preload.ts)
 * puts an object of this shape on `window.desktopBridge`; in a browser there is none, and the
 * client uses the browser platform. Every call goes over Electron's IPC to the main process,
 * which checks it; the page itself never gets Node or file access.
 */
export type DesktopOs = "windows" | "macos" | "linux";

export interface DesktopBridge {
  /** The bridge's version, so a client and an app of different ages can tell. */
  readonly version: 1;
  readonly os: DesktopOs;
  /** Every saved key/value pair (the same keys as the web storage), read once at start. */
  loadSaves(): Record<string, string>;
  /** Saves one key (written to its file safely by the main process; fire and forget). */
  save(key: string, value: string): void;
  isFullscreen(): boolean;
  setFullscreen(on: boolean): void;
  /** Calls back whenever the window enters or leaves fullscreen (F11, Alt+Enter, the OS). */
  onFullscreenChange(callback: (on: boolean) => void): void;
  /** Vsync as the app was started with, and as it will be at the next launch. */
  vsync(): { readonly now: boolean; readonly next: boolean };
  /** Vsync for the next launch (Chromium reads it at start). */
  setVsync(on: boolean): void;
  /** Refresh rate of the display the window is on, Hz (0 if unknown). */
  displayRefreshRate(): number;
  /** Closes the app (the start screen's Quit). */
  quit(): void;
}

/** The bridge, if this page runs inside the PC app. */
export function findDesktopBridge(win: object): DesktopBridge | undefined {
  const bridge = (win as { desktopBridge?: DesktopBridge }).desktopBridge;
  return bridge !== undefined && bridge.version === 1 ? bridge : undefined;
}
