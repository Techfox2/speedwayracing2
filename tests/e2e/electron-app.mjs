// Launching the PC app (desktop/, prompt 20) with Playwright's Electron support, for
// desktop.e2e.mjs and desktop-smoke.mjs. Not a test itself.
//
// Electron needs a display. On Linux without one (a container, CI), `withDisplay()` re-runs the
// calling script under xvfb-run (a virtual display) and exits with its code.
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));
export const root = join(here, "..", "..");

/** Playwright's Electron launcher (the Playwright library installed on the machine, ADR 0006). */
export function playwrightElectron() {
  try {
    return require("playwright")._electron;
  } catch {
    console.error("Playwright is not installed on this machine; see tests/README.md.");
    process.exit(1);
  }
}

/** Re-runs this script under a virtual display when Linux has none; returns otherwise. */
export function withDisplay() {
  if (process.platform !== "linux" || process.env.DISPLAY || process.env.WAYLAND_DISPLAY) return;
  if (process.env.E2E_UNDER_XVFB) {
    console.error("No display even under xvfb-run.");
    process.exit(1);
  }
  const run = spawnSync(
    "xvfb-run",
    ["-a", "-s", "-screen 0 2560x1600x24", process.execPath, ...process.argv.slice(1)],
    { stdio: "inherit", env: { ...process.env, E2E_UNDER_XVFB: "1" } },
  );
  if (run.error) {
    console.error(
      `Electron needs a display: install xvfb (xvfb-run) or run on a desktop. ${run.error.message}`,
    );
    process.exit(1);
  }
  process.exit(run.status ?? 1);
}

/** The Electron runtime of the desktop package (downloaded on first use). */
export function electronBinary() {
  return createRequire(join(root, "desktop", "package.json"))("electron");
}

/**
 * Chromium switches for a machine without a GPU (a container or a CI runner): software WebGL2
 * through SwiftShader, as the browser e2e tests use. On a PC with a GPU the app needs none.
 */
export const SOFTWARE_GL = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"];
/** Containers run as root, where Chromium's sandbox cannot start. */
export const CONTAINER = process.getuid?.() === 0 ? ["--no-sandbox"] : [];

/**
 * Launches the app with its own user-data folder. `appArgs` go after the app (e.g.
 * --client-dir); `executablePath` launches a packaged app instead of `electron desktop/`.
 * `gl` are the graphics switches (SOFTWARE_GL by default; [] for the machine's own GPU).
 * Collects console errors and page errors of the window in `errors`, and every console line
 * in `consoleLog` (for the smoke test's diagnostics).
 */
export async function launchApp({
  userData,
  appArgs = [],
  executablePath,
  scale,
  gl = SOFTWARE_GL,
} = {}) {
  const electron = playwrightElectron();
  const switches = [
    ...CONTAINER,
    ...gl,
    ...(scale ? [`--force-device-scale-factor=${scale}`] : []),
    `--game-user-data=${userData}`,
    ...appArgs,
  ];
  const app = await electron.launch({
    executablePath: executablePath ?? electronBinary(),
    args: executablePath ? switches : [join(root, "desktop"), ...switches],
    env: { ...process.env, ELECTRON_ENABLE_LOGGING: "0" },
  });
  const errors = [];
  const consoleLog = [];
  const mainLog = [];
  app.process().stdout?.on("data", (d) => mainLog.push(String(d)));
  app.process().stderr?.on("data", (d) => mainLog.push(String(d)));
  const page = await app.firstWindow();
  page.on("console", (msg) => {
    consoleLog.push(`[${msg.type()}] ${msg.text()}`);
    if (msg.type() === "error") errors.push(msg.text());
  });
  page.on("pageerror", (err) => {
    consoleLog.push(`[pageerror] ${String(err)}`);
    errors.push(String(err));
  });
  return { app, page, errors, consoleLog, mainLog };
}

/** Waits for the title and goes on to the main menu. */
export async function waitForMenu(page, timeout = 60_000) {
  const title = page.locator('[data-screen="title"]');
  await title.waitFor({ state: "visible", timeout });
  await page.keyboard.press("Enter");
  await title.waitFor({ state: "hidden", timeout });
  await page.locator('[data-screen="menu"]').waitFor({ state: "visible", timeout });
}

/** Resolves when the app's process has ended (or rejects after `timeout`). */
export function waitForExit(app, timeout = 15_000) {
  const proc = app.process();
  if (proc.exitCode !== null) return Promise.resolve(proc.exitCode);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("the app did not quit")), timeout);
    proc.once("exit", (code) => {
      clearTimeout(timer);
      resolve(code);
    });
  });
}
