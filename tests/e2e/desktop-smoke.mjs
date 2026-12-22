// Smoke test of a packaged PC build (prompt 20 part C): the real package, as a player gets
// it, driven with Playwright's Electron support. It has no test hooks (the regular client
// build), so it checks only what a player sees:
//   node tests/e2e/desktop-smoke.mjs [path to the app's executable or AppImage] [--shots]
// With no path it looks in desktop/release/ for this OS's unpacked app (after
// `pnpm --filter @game/desktop package:linux`, `package:win` or `package:mac`). The CI
// workflow (.github/workflows/pc-build.yml) runs it on each OS's build. On Linux without a
// display it runs itself under xvfb-run; an AppImage is run without FUSE (extract and run).
//
// Checks: the window opens on the start screen with the game's name as its title, the
// desktop bridge is there and the page has no Node; How to play opens; a setting changed in
// Settings is written to the save folder; a quick race starts (the race HUD shows and the
// countdown runs); Esc pauses it; the start screen's Quit ends the app with exit code 0; no
// console errors.
//
// Diagnostics (prompt 21 part E): whatever happens, the first screen's screenshot, the page's
// console, the app's own output and the graphics the app found (GPU feature status, WebGL2
// and its renderer) are written to tests/e2e/output/desktop-smoke/ (the CI workflow uploads
// them), and the screen that showed is named. If the app shows the "WebGL2 needed" screen with
// SwiftShader (software graphics), it is launched once more with the machine's own graphics.
// (GitHub's macOS runner: no WebGL2 with SwiftShader, CI run 50457038921; Metal works.)
// A runner with no WebGL2 at all (no graphics device) can be allowed
// with SMOKE_ALLOW_NO_WEBGL=1: the app-level checks still run (window, title, bridge, no Node,
// a clean quit), the 3D ones are reported as not checked, with a warning. Players get exactly
// the same app either way: only the test's switches differ.

import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  launchApp,
  root,
  SOFTWARE_GL,
  waitForExit,
  waitForMenu,
  withDisplay,
} from "./electron-app.mjs";
import { setUpRace } from "./menu.mjs";

withDisplay();

const SHOTS = process.argv.includes("--shots");
const outDir = join(root, "tests", "e2e", "output", "desktop-smoke");
mkdirSync(outDir, { recursive: true });

const GAME_NAME = /GAME_NAME = "([^"]+)"/.exec(
  readFileSync(join(root, "shared/src/game-info.ts"), "utf8"),
)?.[1];
const fileName = GAME_NAME?.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "");

function fail(message) {
  throw new Error(message);
}
function passed(name) {
  console.log(`ok: ${name}`);
}

/** The packaged app's executable in desktop/release/ for this OS, if there is one. */
function findExecutable() {
  const release = join(root, "desktop", "release");
  if (!existsSync(release)) return undefined;
  const candidates =
    process.platform === "win32"
      ? ["win-unpacked", "win-arm64-unpacked"].map((d) => join(release, d, `${GAME_NAME}.exe`))
      : process.platform === "darwin"
        ? ["mac", "mac-arm64"].map((d) =>
            join(release, d, `${GAME_NAME}.app`, "Contents", "MacOS", GAME_NAME),
          )
        : [
            join(release, "linux-unpacked", fileName.toLowerCase()),
            ...readdirSync(release)
              .filter((f) => f.endsWith(".AppImage"))
              .map((f) => join(release, f)),
          ];
  const arm = process.arch === "arm64";
  const sorted = arm ? [...candidates].reverse() : candidates;
  return sorted.find((p) => existsSync(p));
}

const given = process.argv.slice(2).find((a) => !a.startsWith("--"));
const executable = given ? resolve(given) : findExecutable();
if (!executable || !existsSync(executable)) {
  console.error("No packaged app found: build one (see desktop/README.md) or pass its path.");
  process.exit(1);
}
// An AppImage mounts itself with FUSE, which containers and CI runners often lack.
if (executable.endsWith(".AppImage")) process.env.APPIMAGE_EXTRACT_AND_RUN = "1";
console.log(`smoke test: ${executable}`);

/** The screens on show (`data-screen`, with the unsupported screen's reason). */
function visibleScreens(page) {
  return page.evaluate(() =>
    [...document.querySelectorAll("[data-screen]")]
      .filter((e) => (e.checkVisibility ? e.checkVisibility() : !e.hidden))
      .map((e) =>
        e.dataset.reason ? `${e.dataset.screen}:${e.dataset.reason}` : e.dataset.screen,
      ),
  );
}

/** What graphics the app has: Chromium's feature status, WebGL2 and its renderer. */
async function graphics(app, page) {
  const gpu = await app
    .evaluate(async ({ app: electronApp }) => ({
      featureStatus: electronApp.getGPUFeatureStatus(),
      info: await electronApp.getGPUInfo("basic").catch((e) => String(e)),
    }))
    .catch((e) => ({ error: String(e) }));
  const webgl2 = await page
    .evaluate(() => {
      const gl = document.createElement("canvas").getContext("webgl2");
      if (!gl) return { available: false };
      const debug = gl.getExtension("WEBGL_debug_renderer_info");
      return {
        available: true,
        renderer: gl.getParameter(debug ? debug.UNMASKED_RENDERER_WEBGL : gl.RENDERER),
      };
    })
    .catch((e) => ({ error: String(e) }));
  return { gpu, webgl2 };
}

/**
 * Launches the app and waits for its first screen (the start screen, or the "WebGL2 needed"
 * screen). Saves the diagnostics of the attempt; returns the app, its page and the screens.
 */
async function launchAttempt(name, gl, userData, report) {
  const launched = await launchApp({
    userData,
    executablePath: executable,
    scale: SHOTS ? 2 : undefined,
    gl,
  });
  const { app: attemptApp, page } = launched;
  const firstScreen = page.locator('[data-screen="title"], [data-screen="unsupported"]').first();
  await firstScreen.waitFor({ state: "visible", timeout: 90_000 }).catch(() => {});
  const screens = await visibleScreens(page).catch((e) => [`(page not readable: ${e})`]);
  const attempt = {
    name,
    switches: gl,
    screens,
    title: await page.title().catch(() => ""),
    graphics: await graphics(attemptApp, page),
    text: (await page.evaluate(() => document.body.textContent ?? "").catch(() => "")).slice(
      0,
      600,
    ),
  };
  report.attempts.push(attempt);
  await page.screenshot({ path: join(outDir, `first-screen-${name}.png`) }).catch(() => {});
  writeFileSync(join(outDir, `console-${name}.log`), launched.consoleLog.join("\n"));
  writeFileSync(join(outDir, `main-${name}.log`), launched.mainLog.join(""));
  writeFileSync(join(outDir, "diagnostics.json"), `${JSON.stringify(report, null, 2)}\n`);
  console.log(
    `${name} graphics: first screen ${screens.join(", ") || "(none)"}; WebGL2 ${JSON.stringify(attempt.graphics.webgl2)}`,
  );
  return { ...launched, screens };
}

/** Checks of the app itself, true on any screen: title, bridge, app:// and no Node. */
async function checkPage(page, needQuit) {
  if ((await page.title()) !== GAME_NAME) fail(`window title "${await page.title()}"`);
  const bridge = await page.evaluate(() => ({
    bridge: typeof window.desktopBridge === "object",
    node: typeof window.require !== "undefined" || typeof window.process !== "undefined",
    url: location.href,
    quit: document.querySelector('[data-screen="menu"] [data-action="quit"]') !== null,
  }));
  if (
    !bridge.bridge ||
    bridge.node ||
    !bridge.url.startsWith("app://game/") ||
    (needQuit && !bridge.quit)
  )
    fail(`the app's page: ${JSON.stringify(bridge)}`);
}

const report = {
  executable,
  platform: `${process.platform}-${process.arch}`,
  ci: Boolean(process.env.CI),
  attempts: [],
};
const userData = mkdtempSync(join(tmpdir(), "desktop-smoke-"));
let app;
try {
  let page;
  let errors;
  let screens;
  ({ app, page, errors, screens } = await launchAttempt(
    "swiftshader",
    SOFTWARE_GL,
    userData,
    report,
  ));
  if (!screens.includes("start") && screens.includes("unsupported:webgl2")) {
    // No WebGL2 with SwiftShader: try the machine's own graphics (Metal on a Mac).
    await app.close().catch(() => {});
    ({ app, page, errors, screens } = await launchAttempt("system", [], userData, report));
  }
  if (!screens.includes("start")) {
    if (screens.includes("unsupported:webgl2") && process.env.SMOKE_ALLOW_NO_WEBGL === "1") {
      // The runner has no WebGL2 at all: check the app itself, and say that 3D was not tested.
      await checkPage(page, false);
      passed(
        `the packaged app opens ("${GAME_NAME}", app://, bridge) on its "WebGL2 needed" screen`,
      );
      await app.close();
      app = undefined;
      const unexpected = errors.filter((e) => !/webgl|gpu|context/i.test(e));
      if (unexpected.length) fail(`console errors: ${unexpected.join(" | ")}`);
      console.log(
        "::warning title=Desktop smoke test::No WebGL2 on this runner (see the smoke-test " +
          "artifact): the start screen, a race and Quit were not tested here. Test on a real machine.",
      );
      console.log("NOT CHECKED: start screen, settings, a race, Quit (no WebGL2 on this machine)");
      rmSync(userData, { recursive: true, force: true });
      process.exit(0);
    }
    fail(
      `the start screen did not show within 90 s; on screen: ${screens.join(", ") || "nothing"} ` +
        `(diagnostics in ${outDir})`,
    );
  }
  await waitForMenu(page, 1000);
  await checkPage(page, true);
  passed(`the packaged app opens on the start screen ("${GAME_NAME}", app://, bridge, Quit)`);
  if (SHOTS) {
    await page.waitForTimeout(500);
    await page.screenshot({ path: join(outDir, "start.png") });
  }

  const frames = (n) =>
    page.evaluate(
      (count) =>
        new Promise((done) => {
          let left = count;
          const tick = () => (--left > 0 ? requestAnimationFrame(tick) : done());
          requestAnimationFrame(tick);
        }),
      n,
    );
  const key = (k) => page.keyboard.press(k).then(() => frames(3));

  await page.click('[data-screen="menu"] [data-action="howToPlay"]');
  await page.locator('[data-screen="how-to-play"]').waitFor({ state: "visible", timeout: 5000 });
  await key("Escape");
  await page.click('[data-screen="menu"] [data-action="settings"]');
  await page.locator('[data-screen="settings"]').waitFor({ state: "visible", timeout: 5000 });
  await key("ArrowLeft"); // master volume 80% → 70%
  await key("Escape");
  const saveFile = join(userData, "saves", "settings.v1.json");
  for (let i = 0; i < 20 && !existsSync(saveFile); i++) await page.waitForTimeout(100);
  const saved = JSON.parse(readFileSync(saveFile, "utf8"));
  if (Math.abs(saved.masterVolume - 0.7) > 1e-9) fail(`saved settings ${JSON.stringify(saved)}`);
  passed("How to play and Settings open; a setting is saved to the save folder");

  await setUpRace(page);
  await page.click('[data-screen="setup"] [data-action="start"]');
  await page.locator('[data-screen="intro"]').waitFor({ state: "hidden", timeout: 30_000 });
  await page.locator(".race-hud").first().waitFor({ state: "visible", timeout: 30_000 });
  await page.waitForTimeout(2000);
  await key("Escape");
  await page.locator('[data-screen="pause"]').waitFor({ state: "visible", timeout: 10_000 });
  passed("a quick race starts and Esc pauses it");
  // Back to the title (a reload is how a quick race is left) and Quit.
  await page.reload();
  await waitForMenu(page, 60_000);
  await page.click('[data-screen="menu"] [data-action="quit"]');
  const code = await waitForExit(app);
  if (code !== 0) fail(`Quit ended the app with code ${code}`);
  passed("Quit ends the app (exit code 0)");
  app = undefined;
  if (errors.length) fail(`console errors: ${errors.join(" | ")}`);
  passed("no console errors");
} finally {
  if (app) await app.close().catch(() => {});
  rmSync(userData, { recursive: true, force: true });
}
