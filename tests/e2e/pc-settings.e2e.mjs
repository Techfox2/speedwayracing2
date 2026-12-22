// End-to-end checks for prompt 20 part B on the e2e build of the client (web; the Display tab
// is the PC app's and is checked in desktop.e2e.mjs). Run from the repo root as part of
// `pnpm e2e`, or alone after `pnpm --filter @game/client build:e2e`:
//   node tests/e2e/pc-settings.e2e.mjs [--shots]
// --shots saves the review screenshots at device scale factor 2 to e2e/output/pc-settings/.
//
// - Rebinding: Settings → Controls, steer left rebound from A to J with the keyboard (the
//   screen mid-rebind is a screenshot); the binding is saved; J steers left in a race and A
//   does not; How to play and the start screen show J; Esc still pauses. A swap and a refused
//   key say so; Reset to defaults brings A back. The Controls tab fits 1280 × 720 and 800 × 600.
// - Ultra: chosen in Settings, a race starts and runs on it (screenshot).
// - Vibration: a fake pad with a vibration spy drives into the wall: the spy is called with
//   vibration on, and not at all with it off.
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { startServer } from "./serve.mjs";

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require("playwright"));
} catch {
  console.error("Playwright is not installed on this machine; see tests/README.md.");
  process.exit(1);
}

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, "output", "pc-settings");
mkdirSync(outDir, { recursive: true });
const SHOTS = process.argv.includes("--shots");
const PORT = Number(process.env.E2E_PORT ?? 4173);
const URL = `http://localhost:${PORT}/`;
/** Smallest text on the menus, px (as release.e2e.mjs). */
const MIN_TEXT_PX = 14;

function fail(message) {
  throw new Error(message);
}

const checks = [];
function passed(name) {
  checks.push(name);
  console.log(`ok: ${name}`);
}

async function waitForServer(url, timeoutMs = 30_000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  fail(`preview server did not start at ${url}`);
}

/**
 * A fake standard-mapping gamepad with a vibration spy, installed before the game's scripts.
 * `window.__rumble` counts the effects played (and keeps the last one).
 */
function fakeRumblePad() {
  const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
  window.__rumble = { calls: 0, last: null, resets: 0 };
  const pad = {
    index: 0,
    id: "e2e pad",
    connected: true,
    mapping: "standard",
    axes: [0, 0, 0, 0],
    buttons,
    vibrationActuator: {
      playEffect(type, params) {
        window.__rumble.calls++;
        window.__rumble.last = { type, ...params };
        return Promise.resolve("complete");
      },
      reset() {
        window.__rumble.resets++;
        return Promise.resolve("complete");
      },
    },
  };
  navigator.getGamepads = () => [pad];
  // Hold the right trigger and the right of the D-pad: full throttle, steering right into the
  // outside wall of the oval.
  window.__padDrive = (on) => {
    buttons[7] = { pressed: on, value: on ? 1 : 0 };
    buttons[15] = { pressed: on, value: on ? 1 : 0 };
  };
}

/** In the page: whether the visible menu screen fits the window whole (as release.e2e.mjs). */
function measureMenu([selector, minText]) {
  const out = [];
  const screen = document.querySelector(selector);
  const panel = screen?.querySelector(".panel");
  if (!screen || !panel || screen.hidden) return [`${selector} not shown`];
  const p = panel.getBoundingClientRect();
  // A page may scroll since prompt 22, with a sign that there is more.
  const scrolls = screen.scrollHeight > screen.clientHeight + 1;
  if (scrolls && screen.nextElementSibling?.className !== "scroll-sign")
    out.push(`scrolls without a sign (${screen.scrollHeight} in ${screen.clientHeight})`);
  if (p.left < 0 || p.right > innerWidth || (!scrolls && (p.top < 0 || p.bottom > innerHeight)))
    out.push(
      `panel leaves the window (${p.left.toFixed(0)},${p.top.toFixed(0)}–${p.right.toFixed(0)},${p.bottom.toFixed(0)})`,
    );
  for (const el of panel.querySelectorAll("*")) {
    if (el.getClientRects().length === 0) continue;
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    const size = Number.parseFloat(getComputedStyle(el).fontSize);
    if (own && size < minText) out.push(`"${el.textContent.trim().slice(0, 24)}" at ${size} px`);
  }
  return out;
}

async function openGame(browser, { viewport = { width: 1280, height: 720 }, init } = {}) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: SHOTS ? 2 : 1 });
  const page = await context.newPage();
  const errors = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  page.on("pageerror", (err) => errors.push(String(err)));
  if (init) await page.addInitScript(init);
  await page.goto(URL);
  await page.waitForFunction(() => window.__gameE2E !== undefined, null, { timeout: 60_000 });
  await page.locator('[data-screen="start"]').waitFor({ state: "visible", timeout: 60_000 });
  return { context, page, errors };
}

/** Waits `n` animation frames (software rendering: two presses in one frame merge). */
function frames(page, n = 3) {
  return page.evaluate(
    (count) =>
      new Promise((resolve) => {
        let left = count;
        const tick = () => (--left > 0 ? requestAnimationFrame(tick) : resolve());
        requestAnimationFrame(tick);
      }),
    n,
  );
}

/** A short race on the proving oval: one opponent, the fewest laps. */
async function quickRace(page) {
  await page.click('[data-option="series"] [data-value="stock"]');
  await page.click('[data-option="track"] [data-value="proving-oval"]');
  await page.locator('[data-option="opponents"] button').first().click();
  await page.locator('[data-option="laps"] button').first().click();
  await page.click('[data-action="start"]');
  await page.locator('[data-screen="start"]').waitFor({ state: "hidden" });
  await page.waitForFunction(() => window.__gameE2E.view().phase === "racing", null, {
    timeout: 60_000,
  });
}

const savedSettings = (page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem("settings.v1") ?? "{}"));

const server = startServer();
let browser;
try {
  await waitForServer(URL);
  browser = await chromium.launch({
    args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  });

  // --- Rebinding ---------------------------------------------------------------------
  {
    const { context, page, errors } = await openGame(browser);
    const key = async (k) => {
      await page.keyboard.press(k);
      await frames(page);
    };
    await page.click('[data-screen="start"] [data-action="settings"]');
    await page.locator('[data-screen="settings"]').waitFor({ state: "visible" });
    // ↑ from the first row reaches the tabs; → switches to Controls (General, Controls on
    // the web).
    await key("ArrowUp");
    await key("ArrowRight");
    const tab = await page.locator('[data-screen="settings"] .tab.selected').textContent();
    if (tab !== "Controls") fail(`→ on the tab bar showed "${tab}", not "Controls"`);
    // Vibration, Throttle, Brake, Steer left.
    for (let i = 0; i < 4; i++) await key("ArrowDown");
    await key("Enter");
    const listening = '[data-binding="steerLeft"] .binding-key.listening';
    await page.locator(listening).waitFor({ state: "visible", timeout: 5000 });
    const prompt = await page.locator('[data-screen="settings"] .setting-status').textContent();
    if (!prompt?.includes("Steer left")) fail(`rebind prompt "${prompt}"`);
    if (SHOTS) await page.screenshot({ path: join(outDir, "controls-rebind.png") });
    await key("KeyJ");
    const cell = await page.locator('[data-binding="steerLeft"] [data-cell="0"]').textContent();
    if (cell !== "J") fail(`steer left's key shows "${cell}" after the rebind, not "J"`);
    let saved = await savedSettings(page);
    if (saved.bindings?.keys?.steerLeft?.[0] !== "KeyJ")
      fail(`rebind not saved: ${JSON.stringify(saved.bindings?.keys)}`);
    passed("Controls: steer left rebound to J with the keyboard, shown and saved");

    // A key another action has: swapped, and the line says so. Brake (row 3): W → swap.
    await key("ArrowUp");
    await key("Enter");
    await key("KeyW");
    let status = await page.locator('[data-screen="settings"] .setting-status').textContent();
    if (!status?.includes("swapped")) fail(`swap message "${status}"`);
    saved = await savedSettings(page);
    if (saved.bindings.keys.throttle[0] !== "KeyS" || saved.bindings.keys.brake[0] !== "KeyW")
      fail(`swap not saved: ${JSON.stringify(saved.bindings.keys)}`);
    // Swap back, then try F11 (kept for fullscreen): refused.
    await key("Enter");
    await key("KeyS");
    await key("Enter");
    await key("F11");
    status = await page.locator('[data-screen="settings"] .setting-status').textContent();
    if (!status?.includes("kept for")) fail(`refusal message "${status}"`);
    // Esc while waiting cancels the rebind and leaves the screen open.
    await key("Enter");
    await key("Escape");
    if (!(await page.locator('[data-screen="settings"]').isVisible()))
      fail("Esc during a rebind closed the settings screen");
    saved = await savedSettings(page);
    if (saved.bindings.keys.brake[0] !== "KeyS" || saved.bindings.keys.steerLeft[0] !== "KeyJ")
      fail(`bindings after swap back and cancel: ${JSON.stringify(saved.bindings.keys)}`);
    passed("a taken key swaps (and says so); F11 is refused; Esc cancels a rebind");

    // The Controls tab fits both windows.
    for (const viewport of [
      { width: 1280, height: 720 },
      { width: 800, height: 600 },
    ]) {
      await page.setViewportSize(viewport);
      await frames(page);
      const problems = await page.evaluate(measureMenu, ['[data-screen="settings"]', MIN_TEXT_PX]);
      if (problems.length)
        fail(`Controls tab at ${viewport.width}×${viewport.height}: ${problems.join("; ")}`);
    }
    await page.setViewportSize({ width: 1280, height: 720 });
    passed("the Controls tab fits 1280 × 720 and 800 × 600 (text 14 px or more)");

    await key("Escape");
    await page.locator('[data-screen="settings"]').waitFor({ state: "hidden" });
    const hint = await page.locator('[data-screen="start"] .hint').textContent();
    if (!hint?.includes("W J S D or arrows")) fail(`start-screen hint "${hint}"`);
    await page.click('[data-screen="start"] [data-action="howToPlay"]');
    const steerRow = await page
      .locator('[data-screen="how-to-play"] .controls-table tbody tr')
      .first()
      .textContent();
    if (!steerRow?.includes("J / D")) fail(`How to play's steering row "${steerRow}"`);
    await key("Escape");
    passed("How to play and the start screen show the player's own keys");

    // Drive with it: J steers left, A does nothing.
    await quickRace(page);
    const steerWith = async (code) => {
      await page.keyboard.down(code);
      await frames(page, 4);
      const steer = await page.evaluate(() => window.__gameE2E.view().steer);
      await page.keyboard.up(code);
      await frames(page, 4);
      return steer;
    };
    const j = await steerWith("KeyJ");
    const a = await steerWith("KeyA");
    if (!(j < 0)) fail(`J did not steer left in the race (steer ${j})`);
    if (a !== 0) fail(`A still steers after the rebind (steer ${a})`);
    // Esc always pauses.
    await key("Escape");
    await page.locator('[data-screen="pause"]').waitFor({ state: "visible", timeout: 5000 });
    passed(`J steers left in a race (steer ${j.toFixed(2)}), A no longer does; Esc pauses`);

    // Reset to defaults from the pause menu's settings.
    await page.click('[data-screen="pause"] [data-action="settings"]');
    await page.click('[data-screen="settings"] [data-tab="controls"]');
    await page.click('[data-screen="settings"] [data-action="reset-controls"]');
    saved = await savedSettings(page);
    if (saved.bindings.keys.steerLeft[0] !== "KeyA") fail("Reset to defaults did not bring A back");
    passed("Reset to defaults brings the default keys back");
    if (errors.length) fail(`console errors while rebinding: ${errors.join(" | ")}`);
    await context.close();
  }

  // --- Ultra ---------------------------------------------------------------------------
  {
    const { context, page, errors } = await openGame(browser);
    await page.click('[data-screen="start"] [data-action="settings"]');
    await page.click('[data-screen="settings"] [data-option="quality"] [data-value="ultra"]');
    await page.click('[data-screen="settings"] [data-action="close"]');
    await quickRace(page);
    await page.evaluate(() => window.__gameE2E.setAutopilot(true));
    await page.waitForFunction(() => (window.__gameE2E.playerCar()?.speed ?? 0) > 20, null, {
      timeout: 60_000,
    });
    const stats = await page.evaluate(() => window.__gameE2E.renderStats());
    if (stats.quality !== "ultra") fail(`race renders on "${stats.quality}", not Ultra`);
    const canvas = await page.evaluate(() => {
      const c = document.querySelector("canvas");
      return { w: c?.width ?? 0, css: c?.clientWidth ?? 0, quality: c?.dataset.quality };
    });
    // Ultra draws at 1.25 × the resolution (its supersampling).
    if (canvas.quality !== "ultra" || canvas.w < canvas.css * 1.2)
      fail(`Ultra canvas ${JSON.stringify(canvas)}`);
    if (SHOTS) await page.screenshot({ path: join(outDir, "ultra-race.png") });
    if (errors.length) fail(`console errors on Ultra: ${errors.join(" | ")}`);
    passed(`an Ultra race starts and runs (canvas ${canvas.w} px for ${canvas.css} CSS px)`);
    await context.close();
  }

  // --- Vibration -----------------------------------------------------------------------
  for (const enabled of [true, false]) {
    const { context, page, errors } = await openGame(browser, { init: fakeRumblePad });
    if (!enabled) {
      await page.click('[data-screen="start"] [data-action="settings"]');
      await page.click('[data-screen="settings"] [data-tab="controls"]');
      await page.click('[data-screen="settings"] [data-option="vibration"] [data-value="false"]');
      await page.click('[data-screen="settings"] [data-action="close"]');
      if ((await savedSettings(page)).vibration !== false) fail("vibration off not saved");
    }
    await quickRace(page);
    await page.evaluate(() => {
      window.__rumble.calls = 0;
      window.__padDrive(true);
    });
    // Full throttle and full right lock on the oval: into the outside wall.
    await page.waitForFunction(() => window.__gameE2E.playerCar()?.wallContact === true, null, {
      timeout: 60_000,
    });
    await frames(page, 6);
    const rumble = await page.evaluate(() => window.__rumble);
    if (enabled && rumble.calls === 0) fail("no vibration on a wall hit with vibration on");
    if (enabled && rumble.last?.type !== "dual-rumble")
      fail(`effect ${JSON.stringify(rumble.last)}`);
    if (!enabled && rumble.calls !== 0)
      fail(`${rumble.calls} vibration effects with vibration off`);
    if (errors.length) fail(`console errors (vibration ${enabled}): ${errors.join(" | ")}`);
    passed(
      enabled
        ? `a wall hit vibrates the pad (${rumble.calls} effects, strong ${rumble.last.strongMagnitude})`
        : "with vibration off, a wall hit plays no effect",
    );
    await context.close();
  }

  console.log(`\n${checks.length} checks passed`);
} catch (error) {
  console.error(`FAILED: ${error instanceof Error ? error.message : error}`);
  process.exitCode = 1;
} finally {
  await browser?.close();
  server.stop();
}
