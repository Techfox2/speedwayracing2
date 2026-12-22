// A made-up gamepad for the e2e suites: `page.addInitScript(fakeGamepad)`, then `pressPad`.

/**
 * A fake standard-mapping gamepad, installed before the game's scripts:
 * `await window.__pad.press(button)` holds a button for 3 animation frames, then lets go for
 * 3 more, so the game's per-frame poll sees both the press and the release however slow the
 * frames are (a fixed time can fall between two frames on a loaded machine).
 */
export function fakeGamepad() {
  const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
  const pad = {
    index: 0,
    id: "e2e pad",
    connected: true,
    mapping: "standard",
    axes: [0, 0, 0, 0],
    buttons,
  };
  navigator.getGamepads = () => [pad];
  window.__pad = {
    press(button) {
      const frames = (n) =>
        new Promise((resolve) => {
          const tick = () => (--n > 0 ? requestAnimationFrame(tick) : resolve());
          requestAnimationFrame(tick);
        });
      buttons[button] = { pressed: true, value: 1 };
      return frames(3).then(() => {
        buttons[button] = { pressed: false, value: 0 };
        return frames(3);
      });
    },
  };
}
/** Buttons of the standard mapping. */
export const PAD = { a: 0, b: 1, up: 12, down: 13, left: 14, right: 15 };

export const pressPad = (page, button) => page.evaluate((b) => window.__pad.press(b), button);
