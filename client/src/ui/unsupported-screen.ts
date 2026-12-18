/**
 * The unsupported-device screen (prompt 18 part D, open question #8 decided): shown instead
 * of the game when the browser has no WebGL2 or the device is a phone or tablet. The web
 * version is for desktop browsers for now; an iPhone version is planned.
 */
import { el } from "./dom.js";
import { gameLogo } from "./logo.js";

export type UnsupportedReason = "webgl2" | "mobile";

/** The message for a reason (the e2e test reads it). */
export function unsupportedMessage(
  name: string,
  reason: UnsupportedReason,
): { readonly title: string; readonly text: string } {
  return reason === "mobile"
    ? {
        title: "Desktop browsers only",
        text: `${name} runs in a desktop browser for now; an iPhone version is planned. If this device has a keyboard or a gamepad, you can play anyway.`,
      }
    : {
        title: "WebGL2 needed",
        text: `${name} runs in a desktop browser for now; an iPhone version is planned. This browser has no WebGL2 (3D graphics): try the latest Chrome, Edge, Firefox or Safari, and check that hardware acceleration is on.`,
      };
}

/**
 * Shows the screen. For a phone or tablet (`mobile`), `onPlayAnyway` adds a "Play anyway"
 * button (a tablet with a keyboard, or a gamepad, can play); pressing any key does the same,
 * since a key press means there is a keyboard. The screen removes itself before calling it.
 */
export function showUnsupported(
  container: HTMLElement,
  name: string,
  reason: UnsupportedReason,
  onPlayAnyway?: () => void,
): void {
  const root = el("div", "screen unsupported-screen");
  root.dataset.screen = "unsupported";
  root.dataset.reason = reason;
  const panel = el("div", "panel");
  const message = unsupportedMessage(name, reason);
  panel.append(
    gameLogo(name),
    el("h2", "subtitle unsupported-title", message.title),
    el("p", "unsupported-text", message.text),
  );
  if (reason === "mobile" && onPlayAnyway) {
    const play = el("button", "primary focused", "Play anyway");
    play.type = "button";
    play.dataset.action = "play-anyway";
    let done = false;
    const go = () => {
      if (done) return;
      done = true;
      window.removeEventListener("keydown", go);
      root.remove();
      onPlayAnyway();
    };
    play.addEventListener("click", go);
    window.addEventListener("keydown", go);
    panel.append(play);
  }
  root.append(panel);
  container.append(root);
}
