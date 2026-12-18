// End-to-end check of the PC app (desktop/, prompt 20 part A) with Playwright's Electron
// support, on the e2e build of the client (served by the app through its own app:// scheme).
// Run from the repo root as part of `pnpm e2e` (it builds the desktop package first), or alone:
//   pnpm --filter @game/client build:e2e && pnpm --filter @game/client build \
//     && pnpm --filter @game/desktop build && node tests/e2e/desktop.e2e.mjs [--shots]
// On Linux without a display it runs itself under xvfb-run. --shots saves the app's start
// screen (with Quit) at device scale factor 2 to e2e/output/desktop/.
//
// Checks: the app reaches the start screen with the desktop bridge, Quit and no device page;
// the menu music starts without a key press; a quick race starts and the car drives; a setting
// changed in the app is written to its save file, kept after Quit (the start screen's button)
// and a relaunch; F11 and Alt+Enter toggle fullscreen, which is remembered; nothing is
// requested from outside the app; no console errors.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { launchApp, root, waitForExit, waitForStart, withDisplay } from "./electron-app.mjs";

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
  await waitForStart(page);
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
  await page.locator('[data-screen="start"] [data-action="quit"]').waitFor({ timeout: 5000 });
  if (await page.locator('[data-screen="unsupported"]').count())
    fail("the unsupported-device page shows in the app");
  passed(`the app reaches the start screen ("${GAME_NAME}", the bridge, Quit, no device page)`);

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
  await page.click('[data-screen="start"] [data-action="settings"]');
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
  await key("Escape");
  await page.locator('[data-screen="settings"]').waitFor({ state: "hidden", timeout: 5000 });

  // A quick race: the autopilot drives for a few seconds.
  await page.click('[data-screen="start"] [data-action="start"]');
  await page.waitForFunction(() => window.__gameE2E.view().screen === "race", null, {
    timeout: 30_000,
  });
  await page.evaluate(() => window.__gameE2E.setAutopilot(true));
  await page.waitForFunction(() => window.__gameE2E.view().phase === "racing", null, {
    timeout: 30_000,
  });
  const lap = await page.evaluate(() => window.__gameE2E.trackSummary().length);
  const s0 = await page.evaluate(() => window.__gameE2E.player().s);
  await page.waitForTimeout(4000);
  const s1 = await page.evaluate(() => window.__gameE2E.player().s);
  const driven = (((s1 - s0) % lap) + lap) % lap;
  if (!(driven > 20)) fail(`the car did not drive in the app (${s0} → ${s1} m)`);
  passed(`a quick race runs in the app (the car drove ${driven.toFixed(0)} m in 4 s)`);

  const saveFile = join(userData, "saves", "settings.v1.json");
  await page.waitForTimeout(300);
  const onDisk = JSON.parse(readFileSync(saveFile, "utf8"));
  if (Math.abs(onDisk.masterVolume - 0.7) > 1e-9)
    fail(`settings file: master volume ${onDisk.masterVolume}, not 0.7`);
  passed("the setting is written to saves/settings.v1.json");
  allErrors.push(...errors);
  // Closing the window ends the app (as the window's ✕ does).
  await app.close();

  // --- Second launch: the setting is kept; fullscreen; Quit ---------------------------------
  ({ app, page, errors, mainLog } = await launch());
  await page.waitForFunction(() => window.__gameE2E !== undefined, null, { timeout: 60_000 });
  await waitForStart(page);
  const kept = await page.evaluate(() => window.__gameE2E.audio().master);
  const keptSettings = await page.evaluate(() =>
    JSON.parse(window.desktopBridge.loadSaves()["settings.v1"]),
  );
  if (Math.abs(keptSettings.masterVolume - 0.7) > 1e-9)
    fail(`after a relaunch the master volume is ${keptSettings.masterVolume}`);
  passed(`the setting is kept after a relaunch (master volume 70%, audio master ${kept})`);

  const fullscreen = () => page.evaluate(() => window.desktopBridge.isFullscreen());
  const waitFullscreen = (on, what) =>
    page
      .waitForFunction((want) => window.desktopBridge.isFullscreen() === want, on, {
        timeout: 10_000,
      })
      .catch(() => fail(`${what}: fullscreen did not turn ${on ? "on" : "off"}`));
  if (await fullscreen()) fail("the first launch started fullscreen");
  const before = await page.evaluate(() => [innerWidth, innerHeight]);
  await page.keyboard.press("F11");
  await waitFullscreen(true, "F11");
  await page.waitForTimeout(500);
  const full = await page.evaluate(() => [innerWidth, innerHeight, screen.width, screen.height]);
  if (full[0] <= before[0] && full[1] <= before[1])
    fail(`fullscreen window is no larger: ${before} → ${full}`);
  // Enter alone (with Alt) must not also confirm a menu choice: still on the start screen.
  await page.keyboard.press("Alt+Enter");
  await waitFullscreen(false, "Alt+Enter");
  if ((await page.evaluate(() => window.__gameE2E.view().screen)) !== "start")
    fail("Alt+Enter also started a race");
  await page.keyboard.press("Alt+Enter");
  await waitFullscreen(true, "Alt+Enter again");
  passed(`F11 and Alt+Enter toggle fullscreen (${before.join("×")} → ${full[0]}×${full[1]})`);

  // Quit from the start screen: the app ends (and remembers fullscreen).
  await page.click('[data-screen="start"] [data-action="quit"]');
  const code = await waitForExit(app);
  passed(`Quit on the start screen ends the app (exit code ${code})`);
  allErrors.push(...errors);
  const windowFile = JSON.parse(readFileSync(join(userData, "window", "window.v1.json"), "utf8"));
  if (windowFile.fullscreen !== true) fail(`window state not saved: ${JSON.stringify(windowFile)}`);

  // --- Third launch: fullscreen remembered; nothing requested from outside ---------------
  ({ app, page, errors, mainLog } = await launch());
  await waitForStart(page);
  await waitFullscreen(true, "relaunch");
  passed("the app relaunches fullscreen, as it was left");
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
