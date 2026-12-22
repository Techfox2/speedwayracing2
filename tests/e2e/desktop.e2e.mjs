// End-to-end check of the PC app (desktop/, prompt 20 part A) with Playwright's Electron
// support, on the e2e build of the client (served by the app through its own app:// scheme).
// Run from the repo root as part of `pnpm e2e` (it builds the desktop package first), or alone:
//   pnpm --filter @game/client build:e2e && pnpm --filter @game/client build \
//     && pnpm --filter @game/desktop build && node tests/e2e/desktop.e2e.mjs [--shots]
// On Linux without a display it runs itself under xvfb-run. --shots saves the app's start
// screen (with Quit) and the Display settings at device scale factor 2 to
// e2e/output/desktop/.
//
// Checks: the app reaches the main menu with the desktop bridge, Quit and no device page;
// the menu music starts without a key press; a quick race starts and the car drives; a setting
// changed in the app is written to its save file, kept after Quit (the start screen's button)
// and a relaunch; the Display tab (prompt 20 part B) changes the render scale, the frame-rate
// cap, vsync (from the next launch) and the window mode; F11 and Alt+Enter toggle fullscreen,
// which is remembered; nothing is requested from outside the app; no console errors.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { launchApp, root, waitForExit, waitForMenu, withDisplay } from "./electron-app.mjs";
import { setUpRace } from "./menu.mjs";

withDisplay();

const SHOTS = process.argv.includes("--shots");
const outDir = join(root, "tests", "e2e", "output", "desktop");
mkdirSync(outDir, { recursive: true });
const clientDir = join(root, "client", "dist-e2e");
if (!existsSync(join(clientDir, "index.html"))) {
  console.error("client/dist-e2e is missing: run `pnpm --filter @game/client build:e2e` first.");
  process.exit(1);
}
if (!existsSync(join(root, "desktop", "dist", "main.js"))) {
  console.error("desktop/dist is missing: run `pnpm --filter @game/desktop build` first.");
  process.exit(1);
}

const GAME_NAME = /GAME_NAME = "([^"]+)"/.exec(
  readFileSync(join(root, "shared/src/game-info.ts"), "utf8"),
)?.[1];

function fail(message) {
  throw new Error(message);
}
function passed(name) {
  console.log(`ok: ${name}`);
}

const userData = mkdtempSync(join(tmpdir(), "desktop-e2e-"));
const launch = (opts = {}) =>
  launchApp({ userData, appArgs: [`--client-dir=${clientDir}`], ...opts });
const allErrors = [];
let app;
try {
  // --- First launch: start screen, sound, a race, a setting --------------------------------
  let page;
  let errors;
  let mainLog;
  ({ app, page, errors, mainLog } = await launch({ scale: SHOTS ? 2 : undefined }));
  await page.waitForFunction(() => window.__gameE2E !== undefined, null, { timeout: 60_000 });
  await waitForMenu(page);
  if ((await page.title()) !== GAME_NAME) fail(`window title "${await page.title()}"`);
  const bridge = await page.evaluate(() => ({
    present: typeof window.desktopBridge === "object",
    keys: Object.keys(window.desktopBridge ?? {}).sort(),
    node: typeof window.require !== "undefined" || typeof window.process !== "undefined",
  }));
  if (!bridge.present) fail("no desktop bridge in the app");
  if (bridge.node) fail("the page can reach Node (require or process)");
  const expected = [
    "displayRefreshRate",
    "isFullscreen",
    "loadSaves",
    "onFullscreenChange",
    "os",
    "quit",
    "save",
    "setFullscreen",
    "setVsync",
    "version",
    "vsync",
  ];
  if (JSON.stringify(bridge.keys) !== JSON.stringify(expected))
    fail(`bridge API is not the minimal one: ${bridge.keys.join(", ")}`);
  await page.locator('[data-screen="menu"] [data-action="quit"]').waitFor({ timeout: 5000 });
  if (await page.locator('[data-screen="unsupported"]').count())
    fail("the unsupported-device page shows in the app");
  passed(`the app reaches the main menu ("${GAME_NAME}", the bridge, Quit, no device page)`);

  // Sound with no key press: a desktop app has no autoplay rule.
  await page.waitForFunction(() => window.__gameE2E.audio().context === "running", null, {
    timeout: 10_000,
  });
  passed("the menu music starts without a key press");

  if (SHOTS) {
    await page.waitForTimeout(500);
    await page.screenshot({ path: join(outDir, "start-quit.png") });
  }

  // A setting: master volume 80% → 70% in Settings (keyboard), written to its file.
  await page.click('[data-screen="menu"] [data-action="settings"]');
  await page.locator('[data-screen="settings"]').waitFor({ state: "visible", timeout: 5000 });
  // One key per few frames: the game reads keys once a frame, and software rendering in a
  // container makes frames slow (two presses in one frame count once; back wins over left).
  const frames = (n) =>
    page.evaluate(
      (count) =>
        new Promise((resolve) => {
          let left = count;
          const tick = () => (--left > 0 ? requestAnimationFrame(tick) : resolve());
          requestAnimationFrame(tick);
        }),
      n,
    );
  const key = (k) => page.keyboard.press(k).then(() => frames(3));
  await key("ArrowLeft");

  // The Display tab (prompt 20 part B): the PC app's only.
  await page.click('[data-screen="settings"] [data-tab="display"]');
  const display = (name) => `[data-screen="settings"] [data-option="${name}"]`;
  for (const name of ["window", "renderScale", "frameCap", "vsync"])
    if (!(await page.locator(display(name)).isVisible())) fail(`Display tab lacks ${name}`);
  if (SHOTS) {
    await frames(3);
    await page.screenshot({ path: join(outDir, "display-settings.png") });
  }
  const canvasWidth = () => page.evaluate(() => document.querySelector("canvas")?.width ?? 0);
  const width100 = await canvasWidth();
  await page.click(`${display("renderScale")} [data-value="1.5"]`);
  await frames(3);
  const width150 = await canvasWidth();
  if (Math.abs(width150 / width100 - 1.5) > 0.02)
    fail(`render scale 150%: canvas ${width100} → ${width150} px`);
  await page.click(`${display("frameCap")} [data-value="60"]`);
  await page.click(`${display("vsync")} [data-value="false"]`);
  const note = await page.locator(`${display("vsync")} .setting-note`).textContent();
  if (note !== "after a restart") fail(`vsync note "${note}"`);
  await page.click(`${display("renderScale")} [data-value="1"]`);
  // (The Window row is checked on the third launch: under xvfb, with no window manager, only
  // the first fullscreen of a session resizes the page, and the F11 check below needs it.)
  passed(
    `the Display tab sets the render scale (${width100} → ${width150} px), frame cap and vsync`,
  );
  await key("Escape");
  await page.locator('[data-screen="settings"]').waitFor({ state: "hidden", timeout: 5000 });

  // A quick race: the autopilot drives for a few seconds.
  await setUpRace(page);
  await page.click('[data-screen="setup"] [data-action="start"]');
  await page.waitForFunction(() => window.__gameE2E.view().screen === "race", null, {
    timeout: 30_000,
  });
  await page.evaluate(() => window.__gameE2E.setAutopilot(true));
  await page.waitForFunction(() => window.__gameE2E.view().phase === "racing", null, {
    timeout: 30_000,
  });
  const lap = await page.evaluate(() => window.__gameE2E.trackSummary().length);
  const s0 = await page.evaluate(() => window.__gameE2E.player().s);
  // (Time enough for a computer without a graphics card, where the game runs slowly.)
  await page
    .waitForFunction(
      ([from, length]) => (((window.__gameE2E.player().s - from) % length) + length) % length > 20,
      [s0, lap],
      { timeout: 60_000 },
    )
    .catch(async () => {
      const s1 = await page.evaluate(() => window.__gameE2E.player().s);
      fail(`the car did not drive in the app (${s0} → ${s1} m)`);
    });
  passed("a quick race runs in the app (the car drove more than 20 m)");

  const saveFile = join(userData, "saves", "settings.v1.json");
  await page.waitForTimeout(300);
  const onDisk = JSON.parse(readFileSync(saveFile, "utf8"));
  if (Math.abs(onDisk.masterVolume - 0.7) > 1e-9)
    fail(`settings file: master volume ${onDisk.masterVolume}, not 0.7`);
  if (onDisk.frameCap !== 60) fail(`settings file: frame cap ${onDisk.frameCap}, not 60`);
  passed("the settings are written to saves/settings.v1.json");
  allErrors.push(...errors);
  // Closing the window ends the app (as the window's ✕ does).
  await app.close();

  // --- Second launch: the setting is kept; fullscreen; Quit ---------------------------------
  ({ app, page, errors, mainLog } = await launch());
  await page.waitForFunction(() => window.__gameE2E !== undefined, null, { timeout: 60_000 });
  await waitForMenu(page);
  const kept = await page.evaluate(() => window.__gameE2E.audio().master);
  const keptSettings = await page.evaluate(() =>
    JSON.parse(window.desktopBridge.loadSaves()["settings.v1"]),
  );
  if (Math.abs(keptSettings.masterVolume - 0.7) > 1e-9)
    fail(`after a relaunch the master volume is ${keptSettings.masterVolume}`);
  passed(`the setting is kept after a relaunch (master volume 70%, audio master ${kept})`);
  const vsync = await page.evaluate(() => window.desktopBridge.vsync());
  if (vsync.now !== false || vsync.next !== false)
    fail(`vsync after the relaunch: ${JSON.stringify(vsync)}`);
  // Back on for the next launch.
  await page.evaluate(() => window.desktopBridge.setVsync(true));
  passed("vsync off applies from the next launch");

  const fullscreen = () => page.evaluate(() => window.desktopBridge.isFullscreen());
  const waitFullscreen = (on, what) =>
    page
      .waitForFunction((want) => window.desktopBridge.isFullscreen() === want, on, {
        timeout: 10_000,
      })
      .catch(() => fail(`${what}: fullscreen did not turn ${on ? "on" : "off"}`));
  if (await fullscreen()) fail("the first launch started fullscreen");
  // The largest size the page is given. Under xvfb there is no window manager to keep a window
  // fullscreen: the X server gives the window the screen's size and, a second or so later, takes
  // it back while Electron still reports fullscreen (with vsync on or off alike). So the check is
  // that the page was given the larger size, not that it keeps it; on a desktop it keeps it.
  const before = await page.evaluate(() => {
    const largest = [innerWidth, innerHeight];
    window.__largestSize = largest;
    addEventListener("resize", () => {
      largest[0] = Math.max(largest[0], innerWidth);
      largest[1] = Math.max(largest[1], innerHeight);
    });
    return [innerWidth, innerHeight];
  });
  await page.keyboard.press("F11");
  await waitFullscreen(true, "F11");
  await page
    .waitForFunction(
      ([w, h]) => window.__largestSize[0] > w || window.__largestSize[1] > h,
      before,
      { timeout: 10_000 },
    )
    .catch(() => {});
  const full = await page.evaluate(() => [...window.__largestSize, screen.width, screen.height]);
  if (full[0] <= before[0] && full[1] <= before[1])
    fail(`fullscreen window is no larger: ${before} → ${full}`);
  // Enter alone (with Alt) must not also confirm a menu choice: still on the main menu.
  await page.keyboard.press("Alt+Enter");
  await waitFullscreen(false, "Alt+Enter");
  if ((await page.evaluate(() => window.__gameE2E.view().screen)) !== "menu")
    fail("Alt+Enter also started a race");
  await page.keyboard.press("Alt+Enter");
  await waitFullscreen(true, "Alt+Enter again");
  passed(`F11 and Alt+Enter toggle fullscreen (${before.join("×")} → ${full[0]}×${full[1]})`);

  // Quit from the main menu: the app ends (and remembers fullscreen).
  await page.click('[data-screen="menu"] [data-action="quit"]');
  const code = await waitForExit(app);
  passed(`Quit on the main menu ends the app (exit code ${code})`);
  allErrors.push(...errors);
  const windowFile = JSON.parse(readFileSync(join(userData, "window", "window.v1.json"), "utf8"));
  if (windowFile.fullscreen !== true) fail(`window state not saved: ${JSON.stringify(windowFile)}`);

  // --- Third launch: fullscreen remembered; nothing requested from outside ---------------
  ({ app, page, errors, mainLog } = await launch());
  await waitForMenu(page);
  await waitFullscreen(true, "relaunch");
  passed("the app relaunches fullscreen, as it was left");
  // Display → Window shows fullscreen and switches the window both ways.
  await page.click('[data-screen="menu"] [data-action="settings"]');
  await page.click('[data-screen="settings"] [data-tab="display"]');
  const windowRow = '[data-screen="settings"] [data-option="window"]';
  const shown = await page.locator(`${windowRow} .selected`).textContent();
  if (shown !== "Fullscreen") fail(`Display → Window shows "${shown}" in fullscreen`);
  await page.click(`${windowRow} [data-value="false"]`);
  await waitFullscreen(false, "Display → Window → Windowed");
  await page.click(`${windowRow} [data-value="true"]`);
  await waitFullscreen(true, "Display → Window → Fullscreen");
  await page.keyboard.press("Escape");
  passed("Display → Window shows the window's mode and switches it both ways");
  // No request ever leaves the app: a fetch to the internet is refused.
  const outside = await page.evaluate(() =>
    fetch("https://example.com/").then(
      () => "loaded",
      () => "blocked",
    ),
  );
  if (outside !== "blocked") fail("a request to the internet was not blocked");
  // Navigating away is refused.
  await page.evaluate(() => {
    window.location.href = "https://example.com/";
  });
  await page.waitForTimeout(500);
  if (!page.url().startsWith("app://game/")) fail(`the window navigated to ${page.url()}`);
  passed("requests and navigation to the internet are blocked");
  // The blocked fetch logs a CSP error in the console on purpose; everything before was clean.
  await app.close();
  app = undefined;
  if (allErrors.length) fail(`console errors in the app: ${allErrors.join(" | ")}`);
  passed("no console errors");
  void mainLog;
} finally {
  if (app) await app.close().catch(() => {});
  rmSync(userData, { recursive: true, force: true });
}
