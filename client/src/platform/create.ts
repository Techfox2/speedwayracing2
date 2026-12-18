/**
 * Picks the platform at runtime (prompt 20 part A): the PC app's desktop platform when its
 * preload script has put the desktop bridge on the window, the browser platform otherwise.
 */
import { createDesktopPlatform } from "./desktop.js";
import { findDesktopBridge } from "./desktop-bridge.js";
import { createBrowserPlatform, type Platform } from "./platform.js";

export function createPlatform(rootSelector: string): Platform {
  const bridge = findDesktopBridge(window);
  return bridge ? createDesktopPlatform(rootSelector, bridge) : createBrowserPlatform(rootSelector);
}
