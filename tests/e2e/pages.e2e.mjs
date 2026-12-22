// The page system (prompt 22): the menus work the same way with the keyboard, a gamepad and the
// mouse. One page back per press, the focus remembered, the key bar for the device used last
// only, the wipe between pages short and never in the way of the next key press, cuts instead
// of wipes for a player who asked for less motion, and the size of text and buttons kept.
//
// Run from the repo root as part of `pnpm e2e`, or alone after
// `pnpm --filter @game/client build:e2e`: node tests/e2e/pages.e2e.mjs
import { createRequire } from "node:module";
import { fakeGamepad, PAD, pressPad } from "./gamepad.mjs";
import { onPage, openMenu } from "./menu.mjs";
import { startServer } from "./serve.mjs";

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require("playwright"));
} catch {
  console.error("Playwright is not installed on this machine; see tests/README.md.");
  process.exit(1);
}
const URL = `http://localhost:${process.env.E2E_PORT ?? 4173}/`;
/** The longest a wipe may last, ms (prompt 22). */
const MAX_WIPE_MS = 250;

function fail(message) {
  throw new Error(message);
}
const passed = (what) => console.log(`✓ ${what}`);

/** The page in front, its focused control and the key bar. */
const state = (page) =>
  page.evaluate(() => {
    const front = document.querySelector(".page:not([hidden]):not(.leaving)");
    const bar = document.querySelector('[data-field="keybar"]');
    return {
      page: front?.dataset.screen,
      focus: front?.querySelector("[data-nav].focused")?.dataset.nav,
      device: bar?.dataset.device,
      keys: [...bar.querySelectorAll("kbd")].map((k) => k.textContent).join(" "),
      wiping: front?.classList.contains("entering") ?? false,
    };
  });
async function expect(page, want, what) {
  const have = await state(page);
  for (const [k, v] of Object.entries(want))
    if (have[k] !== v) fail(`${what}: ${k} is "${have[k]}", not "${v}"`);
  return have;
}
/** Two frames: the game reads its input once per frame. */
const frames = (page) =>
  page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
async function key(page, name) {
  await page.keyboard.press(name);
  await frames(page);
}

async function newPage(browser, options = {}) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, ...options });
  const errors = [];
  page.on("pageerror", (err) => errors.push(String(err)));
  await page.addInitScript(fakeGamepad);
  await page.goto(URL);
  await openMenu(page);
  await page.evaluate(() => window.__gameE2E.setDrawing(false));
  return { page, errors };
}

async function run(browser) {
  const { page, errors } = await newPage(browser);

  // Keyboard: in to the track page and out again, one page per press.
  await expect(page, { page: "menu", focus: "race", device: "keyboard" }, "the main menu");
  await key(page, "Enter");
  await onPage(page, "series");
  await key(page, "ArrowRight");
  await expect(page, { focus: "open" }, "→ on the series page");
  await key(page, "Enter");
  await onPage(page, "track");
  await key(page, "Escape");
  await onPage(page, "series");
  await expect(page, { focus: "open" }, "Esc from the track page");
  await key(page, "Escape");
  await onPage(page, "menu");
  await expect(page, { focus: "race" }, "Esc from the series page");
  passed("the keyboard goes in and back out one page per press, and each page keeps its focus");

  for (const step of ["ArrowDown", "ArrowDown", "ArrowDown"]) await key(page, step);
  await expect(page, { focus: "garage" }, "↓ ↓ ↓ on the main menu");
  await key(page, "ArrowUp");
  await expect(page, { focus: "timeTrial" }, "↑ on the main menu");
  for (let i = 0; i < 3; i++) await key(page, "ArrowDown");
  const first = await state(page);
  await key(page, "ArrowUp");
  await expect(page, { focus: "challenges" }, `↑ from the small link "${first.focus}"`);
  passed("the arrows go to the nearest control, and back the way they came");

  // Gamepad and mouse: the key bar follows the device used last, and shows only its keys.
  const keyboard = await state(page);
  if (!/Esc|Enter/.test(keyboard.keys)) fail(`keyboard prompts: "${keyboard.keys}"`);
  await pressPad(page, PAD.up);
  const pad = await expect(page, { focus: "garage", device: "gamepad" }, "D-pad up");
  if (!pad.keys.includes("Ⓐ") || /Enter|Esc|Click/.test(pad.keys))
    fail(`gamepad prompts: "${pad.keys}"`);
  await pressPad(page, PAD.a);
  await onPage(page, "garage");
  await pressPad(page, PAD.b);
  await onPage(page, "menu");
  await page.hover('[data-screen="menu"] [data-action="championship"]');
  await frames(page);
  const mouse = await expect(page, { focus: "championship", device: "mouse" }, "the mouse over");
  if (!mouse.keys.includes("Click") || /Enter|Esc|Ⓐ/.test(mouse.keys))
    fail(`mouse prompts: "${mouse.keys}"`);
  await page.click('[data-screen="menu"] [data-action="championship"]');
  await onPage(page, "series");
  await page.click('[data-field="keybar"] [data-action="back"]');
  await onPage(page, "menu");
  await expect(page, { focus: "championship" }, "a click on Back");
  passed("gamepad and mouse do the same, and the key bar shows the keys of the last device only");

  // The wipe: short, and the next key press works during it.
  const wipe = await page.evaluate(async () => {
    const press = (code) => {
      for (const type of ["keydown", "keyup"])
        window.dispatchEvent(new KeyboardEvent(type, { code, key: code, bubbles: true }));
    };
    const frame = () => new Promise((r) => requestAnimationFrame(r));
    const front = () => document.querySelector(".page:not([hidden]):not(.leaving)");
    press("Enter");
    for (let i = 0; i < 10 && front().dataset.screen === "menu"; i++) await frame();
    const entering = front();
    const seconds = Number.parseFloat(getComputedStyle(entering).animationDuration);
    const during = entering.classList.contains("entering");
    press("Escape");
    for (let i = 0; i < 10 && front().dataset.screen !== "menu"; i++) await frame();
    return {
      opened: entering.dataset.screen,
      ms: seconds * 1000,
      during,
      now: front().dataset.screen,
    };
  });
  if (!wipe.during || !(wipe.ms > 0)) fail(`no wipe into the next page: ${JSON.stringify(wipe)}`);
  if (wipe.ms > MAX_WIPE_MS) fail(`the wipe lasts ${wipe.ms} ms`);
  if (wipe.opened !== "series" || wipe.now !== "menu")
    fail(`Esc during the wipe: ${JSON.stringify(wipe)}`);
  passed(`a page wipes in within ${wipe.ms} ms and takes Esc before that is over`);

  // Text and buttons: kept over a reload, and everything grows with it.
  const title = () =>
    page.evaluate(() =>
      Number.parseFloat(
        getComputedStyle(document.querySelector('[data-screen="menu"] .item')).fontSize,
      ),
    );
  const normal = await title();
  await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem("settings.v1") ?? "{}");
    localStorage.setItem("settings.v1", JSON.stringify({ ...saved, uiScale: 1.3 }));
  });
  await page.reload();
  await openMenu(page);
  const large = await title();
  if (Math.abs(large / normal - 1.3) > 0.02) fail(`130% turns ${normal} px into ${large} px`);
  passed(`text and buttons at 130% are kept (${normal.toFixed(0)} → ${large.toFixed(0)} px)`);
  if (errors.length > 0) fail(`page errors: ${errors.join(" | ")}`);
  await page.close();

  // Less motion: pages cut.
  const calm = await newPage(browser, { reducedMotion: "reduce" });
  await calm.page.keyboard.press("Enter");
  await onPage(calm.page, "series");
  const cut = await calm.page.evaluate(() => ({
    wiping: document.querySelector(".page.entering, .page.leaving") !== null,
    moving: document
      .getAnimations()
      .filter((a) => a.effect.getComputedTiming().duration > 20)
      .map((a) => a.effect?.target?.className ?? "?"),
  }));
  if (cut.wiping || cut.moving.length > 0)
    fail(`less motion wanted, still moving: ${JSON.stringify(cut)}`);
  passed("with reduced motion the pages cut and nothing runs on");
  await calm.page.close();
}

const server = startServer();
let browser;
try {
  for (let i = 0; i < 100 && !(await fetch(URL).catch(() => undefined)); i++)
    await new Promise((r) => setTimeout(r, 200));
  browser = await chromium.launch({
    args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  });
  await run(browser);
  console.log("e2e pages: OK");
} catch (err) {
  console.error(`e2e pages FAILED: ${err.stack ?? err}`);
  process.exitCode = 1;
} finally {
  await browser?.close();
  server.stop();
}
