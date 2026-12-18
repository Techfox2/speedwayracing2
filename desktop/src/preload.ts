/**
 * The PC app's preload script (prompt 20 part A). It runs in the sandboxed renderer before the
 * game, and puts the minimal desktop bridge on `window.desktopBridge` through the context
 * bridge: saves, fullscreen, vsync, the display's refresh rate and quit. No Node API, no file
 * access and no raw IPC reach the page: each method sends one fixed message, and the main
 * process checks every one (main.ts).
 */
import { contextBridge, ipcRenderer } from "electron";
import type { DesktopBridge, DesktopOs } from "../../client/src/platform/desktop-bridge.js";
import { CHANNEL } from "./channels.js";

const os: DesktopOs =
  process.platform === "win32" ? "windows" : process.platform === "darwin" ? "macos" : "linux";

const bridge: DesktopBridge = {
  version: 1,
  os,
  loadSaves: () => {
    const saves: unknown = ipcRenderer.sendSync(CHANNEL.loadSaves);
    return saves && typeof saves === "object" ? (saves as Record<string, string>) : {};
  },
  save: (key, value) => ipcRenderer.send(CHANNEL.save, String(key), String(value)),
  isFullscreen: () => ipcRenderer.sendSync(CHANNEL.getFullscreen) === true,
  setFullscreen: (on) => ipcRenderer.send(CHANNEL.setFullscreen, on === true),
  onFullscreenChange: (callback) => {
    // The page gets the new state only, never Electron's event object.
    ipcRenderer.on(CHANNEL.fullscreenChanged, (_event, on: unknown) => callback(on === true));
  },
  vsync: () => {
    const v = ipcRenderer.sendSync(CHANNEL.getVsync) as { now?: unknown; next?: unknown } | null;
    return { now: v?.now !== false, next: v?.next !== false };
  },
  setVsync: (on) => ipcRenderer.send(CHANNEL.setVsync, on === true),
  displayRefreshRate: () => {
    const hz: unknown = ipcRenderer.sendSync(CHANNEL.refreshRate);
    return typeof hz === "number" && Number.isFinite(hz) ? hz : 0;
  },
  quit: () => ipcRenderer.send(CHANNEL.quit),
};

contextBridge.exposeInMainWorld("desktopBridge", bridge);
