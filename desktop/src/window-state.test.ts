import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FileStore } from "./storage.js";
import {
  DEFAULT_WINDOW_STATE,
  fitToDisplays,
  parseWindowState,
  WindowStateStore,
} from "./window-state.js";

const SCREEN = { x: 0, y: 0, width: 1920, height: 1040 };

describe("parseWindowState", () => {
  it("uses the defaults for nothing, junk or wrong types", () => {
    expect(parseWindowState(undefined)).toEqual(DEFAULT_WINDOW_STATE);
    expect(parseWindowState("{oops")).toEqual(DEFAULT_WINDOW_STATE);
    expect(parseWindowState('{"fullscreen":"yes","bounds":{"x":"1"}}')).toEqual(
      DEFAULT_WINDOW_STATE,
    );
  });

  it("keeps valid values one by one", () => {
    const s = parseWindowState(
      '{"fullscreen":true,"vsync":false,"bounds":{"x":10,"y":20,"width":1000,"height":700}}',
    );
    expect(s).toEqual({
      bounds: { x: 10, y: 20, width: 1000, height: 700 },
      maximized: false,
      fullscreen: true,
      vsync: false,
    });
  });
});

describe("fitToDisplays", () => {
  it("keeps a window that is on a display", () => {
    const b = { x: 100, y: 100, width: 1280, height: 720 };
    expect(fitToDisplays(b, [SCREEN])).toEqual(b);
  });

  it("drops a window left on a monitor that is gone", () => {
    expect(fitToDisplays({ x: 2500, y: 100, width: 1280, height: 720 }, [SCREEN])).toBeUndefined();
  });

  it("shrinks and moves a window to fit the display, never below 800 × 600", () => {
    expect(fitToDisplays({ x: 1000, y: -5, width: 3000, height: 2000 }, [SCREEN])).toEqual({
      x: 0,
      y: 0,
      width: 1920,
      height: 1040,
    });
    expect(fitToDisplays({ x: 0, y: 0, width: 300, height: 200 }, [SCREEN])).toEqual({
      x: 0,
      y: 0,
      width: 800,
      height: 600,
    });
  });
});

describe("WindowStateStore", () => {
  it("remembers the window across launches, and survives a damaged file", () => {
    const dir = mkdtempSync(join(tmpdir(), "window-test-"));
    try {
      new WindowStateStore(new FileStore(dir)).update({ fullscreen: true, vsync: false });
      const again = new WindowStateStore(new FileStore(dir)).current;
      expect(again.fullscreen).toBe(true);
      expect(again.vsync).toBe(false);
      writeFileSync(join(dir, "window.v1.json"), "{");
      writeFileSync(join(dir, "window.v1.json.bak"), "nonsense");
      expect(new WindowStateStore(new FileStore(dir)).current).toEqual(DEFAULT_WINDOW_STATE);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
