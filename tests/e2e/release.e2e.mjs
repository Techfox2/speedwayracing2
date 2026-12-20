// End-to-end checks for the first web release (prompt 18), on the e2e build of the client
// (`vite build --mode e2e`). Run from the repo root as part of `pnpm e2e`, or alone after
// `pnpm --filter @game/client build:e2e`:
//   node tests/e2e/release.e2e.mjs [--shots]
// --shots saves the review screenshots at device scale factor 2 to e2e/output/release/.
//
// Part A: the title screen shows the game's name (GAME_NAME, read from the one constant in
// shared/src/game-info.ts) as the wordmark and the page title; the favicons are served.
// Part B: no audio before the first key press; then the menu music; race sounds in a race,
// silenced when paused; M mutes (the AudioContext suspends) and unmutes; a hidden tab
// suspends it. Prints the audio's CPU cost (an offline render of a busy race mix).
// Part C: how to play, settings and about open and close with the keyboard and with a
// (faked) gamepad, and fit 1280 × 720 and 800 × 600 windows; the first-race hints show once
// (remembered) and not when switched off; Retire in a championship round records a DNF; the
// graphics chosen in Settings hold into a race.
// Part D: without WebGL2 and on a phone the unsupported-device screen shows; running slowly
// on High suggests Low; the deploy script's dry run works (it connects to nothing).
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
let chromium;
let devices;
try {
  ({ chromium, devices } = require("playwright"));
} catch {
  console.error("Playwright is not installed on this machine; see tests/README.md.");
  process.exit(1);
}

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const outDir = join(here, "output", "release");
mkdirSync(outDir, { recursive: true });
const SHOTS = process.argv.includes("--shots");
const PORT = 4173;
const URL = `http://localhost:${PORT}/`;

/** The game's name, read from its one constant (CLAUDE.md's name rule). */
const GAME_NAME = /GAME_NAME = "([^"]+)"/.exec(
  readFileSync(join(root, "shared/src/game-info.ts"), "utf8"),
)?.[1];

function fail(message) {
  throw new Error(message);
}

/** Smallest text on the menus, px (the start screen's minimum, hud-slant.e2e.mjs). */
const MIN_TEXT_PX = 14;

/**
 * A fake standard-mapping gamepad, installed before the game's scripts:
 * `await window.__pad.press(button)` holds a button for 3 animation frames, then lets go for
 * 3 more, so the game's per-frame poll sees both the press and the release however slow the
 * frames are (a fixed time can fall between two frames on a loaded machine).
 */
function fakeGamepad() {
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
const PAD = { a: 0, b: 1, down: 13, left: 14, right: 15 };

/**
 * In the page: whether the visible menu screen (or the pause menu) fits the window whole.
 * Returns the problems: scrolling, the panel leaving the window, text under the minimum.
 */
function measureMenu([selector, minText]) {
  const out = [];
  const screen = document.querySelector(selector);
  const panel = screen?.querySelector(".panel");
  if (!screen || !panel || screen.hidden) return [`${selector} not shown`];
  const p = panel.getBoundingClientRect();
  if (screen.scrollHeight > screen.clientHeight + 1)
    out.push(`scrolls (${screen.scrollHeight} in ${screen.clientHeight})`);
  if (p.top < 0 || p.left < 0 || p.bottom > innerHeight || p.right > innerWidth)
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

async function expectVisible(page, selector, visible, what) {
  await page
    .locator(selector)
    .waitFor({ state: visible ? "visible" : "hidden", timeout: 5000 })
    .catch(() => fail(`${what}: expected ${selector} ${visible ? "shown" : "hidden"}`));
}

/** Focuses the start screen's link row (the last row) and its `index`th button. */
async function toLinks(press, down, right, index, left) {
  for (let i = 0; i < 12; i++) await press(down);
  // The link row remembers its focused link: back to the first one, then right.
  for (let i = 0; i < 8; i++) await press(left);
  for (let i = 0; i < index; i++) await press(right);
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

/** A fresh page with console errors collected; `init` runs before the game's scripts. */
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
  return { context, page, errors };
}

async function waitForStart(page) {
  await page.waitForFunction(() => window.__gameE2E !== undefined, null, { timeout: 60_000 });
  await page.locator('[data-screen="start"]').waitFor({ state: "visible", timeout: 60_000 });
}

const checks = [];
function passed(name) {
  checks.push(name);
  console.log(`ok: ${name}`);
}

if (!GAME_NAME) fail("GAME_NAME not found in shared/src/game-info.ts");

const server = spawn("pnpm", ["--filter", "@game/client", "preview:e2e"], {
  cwd: root,
  stdio: "ignore",
  detached: true,
});
let browser;
try {
  await waitForServer(URL);
  browser = await chromium.launch({
    args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  });

  // --- Part A: the name and the title screen ------------------------------------------
  {
    const { context, page, errors } = await openGame(browser);
    const html = await (await fetch(URL)).text();
    if (!html.includes(`<title>${GAME_NAME}</title>`))
      fail(`index.html's <title> is not "${GAME_NAME}" before any script runs`);
    await waitForStart(page);
    if ((await page.title()) !== GAME_NAME) fail(`page title "${await page.title()}"`);
    const logo = await page.evaluate(() => {
      const img = document.querySelector('[data-screen="start"] h1.logo img.wordmark');
      if (!img) return undefined;
      const r = img.getBoundingClientRect();
      return {
        alt: img.alt,
        loaded: img.complete && img.naturalWidth > 0,
        w: r.width,
        h: r.height,
      };
    });
    if (!logo) fail("no wordmark on the start screen");
    if (logo.alt !== GAME_NAME) fail(`wordmark named "${logo.alt}", not "${GAME_NAME}"`);
    if (!logo.loaded || logo.h < 30) fail(`wordmark not drawn: ${JSON.stringify(logo)}`);
    const intro = (await page.locator('[data-screen="start"] .intro').textContent()) ?? "";
    if (!intro.includes(GAME_NAME)) fail(`start-screen framing line "${intro}"`);
    for (const icon of ["favicon.ico", "favicon.svg", "apple-touch-icon.png"]) {
      const res = await fetch(`${URL}${icon}`);
      if (!res.ok) fail(`${icon}: HTTP ${res.status}`);
    }
    if (SHOTS) await page.screenshot({ path: join(outDir, "title.png") });
    if (errors.length) fail(`console errors on the title screen: ${errors.join(" | ")}`);
    passed(`title screen shows "${GAME_NAME}" (wordmark, framing line, page title, favicons)`);
    await context.close();
  }

  // --- Part B: audio -------------------------------------------------------------------
  {
    const { context, page, errors } = await openGame(browser);
    await waitForStart(page);
    const audio = () => page.evaluate(() => window.__gameE2E.audio());
    await page.waitForTimeout(500);
    let a = await audio();
    if (a.context !== "none") fail(`audio started before any input: ${JSON.stringify(a)}`);
    // The first key press (↓ moves the start-screen focus; nothing else happens).
    await page.keyboard.press("ArrowDown");
    await page.waitForFunction(() => window.__gameE2E.audio().context === "running", null, {
      timeout: 10_000,
    });
    a = await audio();
    if (a.mode !== "menu" || !a.music || a.race) fail(`menu audio: ${JSON.stringify(a)}`);
    passed("audio starts only after the first key press (menu music then)");

    await page.keyboard.press("KeyM");
    await page.waitForFunction(() => window.__gameE2E.audio().context === "suspended", null, {
      timeout: 10_000,
    });
    a = await audio();
    if (!a.muted || a.master !== 0) fail(`muted audio: ${JSON.stringify(a)}`);
    const saved = await page.evaluate(() => localStorage.getItem("settings.v1"));
    if (!saved?.includes('"muted":true')) fail(`mute not saved: ${saved}`);
    await page.keyboard.press("KeyM");
    await page.waitForFunction(() => window.__gameE2E.audio().context === "running", null, {
      timeout: 10_000,
    });
    passed("M mutes (context suspended, master gain 0, saved) and unmutes");

    // A quick race: the race sounds and the engine voices (the grid is all close by).
    await page.locator('[data-screen="start"] button.primary').first().click();
    await page.waitForFunction(() => window.__gameE2E.view().screen === "race", null, {
      timeout: 30_000,
    });
    await page.waitForFunction(() => window.__gameE2E.audio().voices > 1, null, {
      timeout: 10_000,
    });
    await page.evaluate(() => window.__gameE2E.setAutopilot(true));
    await page.waitForTimeout(6000);
    a = await audio();
    if (a.mode !== "race" || !a.race || a.music) fail(`race audio: ${JSON.stringify(a)}`);
    console.log(
      `  race audio: ${a.voices} engine voices, ${a.updateMicroseconds.toFixed(0)} µs per frame on the main thread`,
    );
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => window.__gameE2E.audio().mode === "paused", null, {
      timeout: 5000,
    });
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => window.__gameE2E.audio().mode === "race", null, {
      timeout: 5000,
    });
    passed("race sounds in a race (engine voices), silenced while paused");

    // A hidden tab suspends the audio (and pauses the race).
    await page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await page.waitForFunction(() => window.__gameE2E.audio().context === "suspended", null, {
      timeout: 5000,
    });
    passed("a hidden tab suspends the audio");

    // CPU: a 10 s busy race mix rendered offline.
    const bench = await page.evaluate(() => window.__gameE2E.audioBenchmark(10, 12));
    const share = bench.renderMs / 1000 / bench.audioSeconds;
    console.log(
      `  audio CPU: ${bench.audioSeconds} s of a busy race mix (${bench.voices} engine voices) rendered in ${bench.renderMs.toFixed(0)} ms = ${(share * 100).toFixed(1)}% of one core; RaceSounds.update ${bench.updateMicroseconds.toFixed(0)} µs`,
    );
    if (errors.length) fail(`console errors with audio: ${errors.join(" | ")}`);
    await context.close();
  }

  // --- Part C: how to play, settings, about; hints; retire -------------------------------
  // Each menu screen and its start-screen link.
  const MENUS = [
    ["how-to-play", "howToPlay"],
    ["settings", "settings"],
    ["about", "about"],
  ];
  // A link's place in the start screen's link row (the garage and challenges links of
  // prompt 21 come first).
  const linkIndex = (page, link) =>
    page.evaluate(
      (n) =>
        [...document.querySelectorAll('[data-screen="start"] .link-row button')]
          .filter((b) => !b.hidden)
          .findIndex((b) => b.dataset.action === n),
      link,
    );
  {
    // Keyboard: ↓ to the link row, → to the link, Enter opens, Esc closes.
    const { context, page, errors } = await openGame(browser);
    await waitForStart(page);
    const key = (k) => page.keyboard.press(k).then(() => page.waitForTimeout(40));
    for (const [name, link] of MENUS) {
      const index = await linkIndex(page, link);
      await toLinks(key, "ArrowDown", "ArrowRight", index, "ArrowLeft");
      await key("Enter");
      await expectVisible(page, `[data-screen="${name}"]`, true, `keyboard opens ${name}`);
      if (name === "how-to-play") {
        await key("ArrowRight");
        const tab = await page.locator('[data-screen="how-to-play"] .tab.selected').textContent();
        if (tab !== "Driving") fail(`→ turned to "${tab}", not "Driving"`);
      }
      if (name === "settings") {
        await key("ArrowLeft"); // master volume 80% → 70%
        const saved = JSON.parse(
          (await page.evaluate(() => localStorage.getItem("settings.v1"))) ?? "{}",
        );
        if (Math.abs((saved.masterVolume ?? 0) - 0.7) > 1e-9)
          fail(`settings: master volume not saved at 70%: ${JSON.stringify(saved)}`);
      }
      if (name === "about") {
        const text = (await page.locator('[data-screen="about"]').textContent()) ?? "";
        for (const want of ["Version 0.1.0", "Open Font License", "made up", "sends nothing"])
          if (!text.includes(want)) fail(`about screen lacks "${want}"`);
      }
      await key("Escape");
      await expectVisible(page, `[data-screen="${name}"]`, false, `Esc closes ${name}`);
      await expectVisible(page, '[data-screen="start"]', true, `start screen after ${name}`);
    }
    passed("how to play, settings and about open and close with the keyboard");
    if (errors.length) fail(`console errors in the menus: ${errors.join(" | ")}`);
    await context.close();
  }
  {
    // Gamepad: D-pad down to the link row, right to the link, Ⓐ opens, Ⓑ closes.
    const { context, page, errors } = await openGame(browser, { init: fakeGamepad });
    await waitForStart(page);
    const pad = (b) =>
      page.evaluate((x) => window.__pad.press(x), b).then(() => page.waitForTimeout(40));
    for (const [name, link] of MENUS) {
      const index = await linkIndex(page, link);
      await toLinks(pad, PAD.down, PAD.right, index, PAD.left);
      await pad(PAD.a);
      await expectVisible(page, `[data-screen="${name}"]`, true, `gamepad opens ${name}`);
      await pad(PAD.b);
      await expectVisible(page, `[data-screen="${name}"]`, false, `Ⓑ closes ${name}`);
    }
    passed("how to play, settings and about open and close with a gamepad");
    if (errors.length) fail(`console errors with the gamepad: ${errors.join(" | ")}`);
    await context.close();
  }
  for (const viewport of [
    { width: 1280, height: 720 },
    { width: 800, height: 600 },
  ]) {
    // Readable: every menu screen (each how-to-play page) fits the window whole.
    const { context, page } = await openGame(browser, { viewport });
    await waitForStart(page);
    const size = `${viewport.width}×${viewport.height}`;
    for (const [name] of MENUS) {
      await page.click(
        `[data-screen="start"] [data-action="${name === "how-to-play" ? "howToPlay" : name}"]`,
      );
      const pages = name === "how-to-play" ? 4 : 1;
      for (let i = 0; i < pages; i++) {
        if (i > 0) await page.click(`[data-screen="how-to-play"] [data-page="${i}"]`);
        const problems = await page.evaluate(measureMenu, [`[data-screen="${name}"]`, MIN_TEXT_PX]);
        if (problems.length)
          fail(`${name}${pages > 1 ? ` page ${i + 1}` : ""} at ${size}: ${problems.join("; ")}`);
        if (SHOTS && size === "1280×720" && (i === 0 || i === 2))
          await page.screenshot({ path: join(outDir, `${name}${i ? `-${i + 1}` : ""}.png`) });
      }
      await page.click(`[data-screen="${name}"] [data-action="close"]`);
    }
    // The start screen with its new link row still fits (hud-slant.e2e.mjs checks it fully).
    const scrolls = await page.evaluate(() => {
      const s = document.querySelector('[data-screen="start"]');
      return s.scrollHeight > s.clientHeight + 1;
    });
    if (scrolls) fail(`start screen scrolls at ${size}`);
    passed(`menu screens fit ${size} with text at ${MIN_TEXT_PX} px or more`);
    await context.close();
  }
  {
    // First-race hints: "Tap to steer" shows in the first race, once; never again after.
    const { context, page, errors } = await openGame(browser);
    await waitForStart(page);
    await page.click('[data-screen="start"] [data-action="start"]');
    await page.waitForFunction(() => window.__gameE2E.view().screen === "race");
    await page
      .locator('[data-field="first-race-hint"][data-hint="steer"]')
      .waitFor({ state: "visible", timeout: 15_000 })
      .catch(() => fail("no 'Tap to steer' hint in the first race"));
    const hintText = await page.locator('[data-field="first-race-hint"]').textContent();
    if (SHOTS) await page.screenshot({ path: join(outDir, "first-race-hint.png") });
    const seen = await page.evaluate(() => localStorage.getItem("hints.v1"));
    if (!seen?.includes("steer")) fail(`hint not remembered: ${seen}`);
    await page.reload();
    await waitForStart(page);
    await page.click('[data-screen="start"] [data-action="start"]');
    await page.waitForFunction(() => window.__gameE2E.view().screen === "race");
    await page.waitForTimeout(6000);
    if (await page.locator('[data-field="first-race-hint"][data-hint="steer"]').isVisible())
      fail("the 'Tap to steer' hint showed a second time");
    // Switched off: no hint at all (with the remembered hints cleared).
    await page.evaluate(() => {
      localStorage.removeItem("hints.v1");
      const s = JSON.parse(localStorage.getItem("settings.v1") ?? "{}");
      localStorage.setItem("settings.v1", JSON.stringify({ ...s, hints: false }));
    });
    await page.reload();
    await waitForStart(page);
    await page.click('[data-screen="start"] [data-action="start"]');
    await page.waitForFunction(() => window.__gameE2E.view().screen === "race");
    await page.waitForTimeout(6000);
    if (await page.locator('[data-field="first-race-hint"]').isVisible())
      fail("a hint showed with the hints switched off");
    // A quick race's pause menu has no Retire (only a championship round's has).
    await page.keyboard.press("Escape");
    await expectVisible(page, '[data-screen="pause"]', true, "quick race pause menu");
    if (await page.locator('[data-screen="pause"] [data-action="retire"]').isVisible())
      fail("a quick race's pause menu offers Retire");
    await page.keyboard.press("Escape");
    passed(`first-race hint shows once ("${hintText?.trim()}"), remembered, and not when off`);
    if (errors.length) fail(`console errors with the hints: ${errors.join(" | ")}`);
    await context.close();
  }
  {
    // Retire (#61): in a championship round, pause → Retire → Retire: a DNF, round recorded.
    const { context, page, errors } = await openGame(browser);
    await waitForStart(page);
    await page.click('[data-option="series"] [data-value="stock"]');
    await page.click('[data-action="championship"]');
    await page.locator('[data-screen="championship"]').waitFor({ state: "visible" });
    await page.click('[data-action="difficulty-easy"]');
    await page.click('[data-action="start-season"]');
    await page.click('[data-action="race-round"]');
    await page.waitForFunction(() => window.__gameE2E.view().screen === "race");
    await page.evaluate(() => window.__gameE2E.setAutopilot(true));
    await page.waitForTimeout(5000);
    // A quick race has no Retire; a round does.
    await page.keyboard.press("Escape");
    await expectVisible(page, '[data-screen="pause"]', true, "pause menu");
    if (SHOTS) await page.screenshot({ path: join(outDir, "pause-menu.png") });
    const problems = await page.evaluate(measureMenu, ['[data-screen="pause"]', MIN_TEXT_PX]);
    if (problems.length) fail(`pause menu: ${problems.join("; ")}`);
    if (!(await page.locator('[data-screen="pause"] [data-action="retire"]').isVisible()))
      fail("no Retire in the pause menu of a championship round");
    for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expectVisible(page, '[data-field="retire-question"]', true, "retire question");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => window.__gameE2E.view().screen === "championship", null, {
      timeout: 300_000,
    });
    const mine = await page.evaluate(() => {
      const season = JSON.parse(localStorage.getItem("championship.stock.v1") ?? "{}");
      return season.results?.[0]?.entries?.find((e) => e.entrant === "player");
    });
    if (mine?.finished !== false)
      fail(`the retired round is not recorded as a DNF: ${JSON.stringify(mine)}`);
    passed("Retire in a championship round records a DNF and the field races on to the flag");
    if (errors.length) fail(`console errors retiring: ${errors.join(" | ")}`);
    await context.close();
  }

  {
    // The graphics preset chosen in Settings holds into a race and after a reload (the start
    // screen keeps the race choices, but no longer the graphics).
    const { context, page, errors } = await openGame(browser);
    await waitForStart(page);
    await page.click('[data-screen="start"] [data-action="settings"]');
    await page.click('[data-screen="settings"] [data-option="quality"] [data-value="high"]');
    await page.click('[data-screen="settings"] [data-action="close"]');
    await page.click('[data-screen="start"] [data-action="start"]');
    await page.waitForFunction(() => window.__gameE2E.view().screen === "race");
    const inRace = await page.evaluate(() => window.__gameE2E.renderStats().quality);
    if (inRace !== "high") fail(`High chosen in Settings, but the race runs on ${inRace}`);
    await page.reload();
    await waitForStart(page);
    const reloaded = await page.evaluate(() => window.__gameE2E.renderStats().quality);
    if (reloaded !== "high") fail(`High chosen in Settings, but ${reloaded} after a reload`);
    if (errors.length) fail(`console errors with High graphics: ${errors.join(" | ")}`);
    await context.close();
    passed("the graphics chosen in Settings hold into a race and after a reload");
  }

  // --- Part D: unsupported devices, the low-fps suggestion, the deploy dry run ----------
  {
    // No WebGL2: the unsupported screen instead of the game (#8).
    const { context, page, errors } = await openGame(browser, {
      init: () => {
        const real = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
          return type === "webgl2" ? null : real.call(this, type, ...rest);
        };
      },
    });
    const screen = page.locator('[data-screen="unsupported"][data-reason="webgl2"]');
    await screen.waitFor({ state: "visible", timeout: 30_000 });
    const text = (await screen.textContent()) ?? "";
    for (const want of [
      `${GAME_NAME} runs in a desktop browser for now`,
      "an iPhone version is planned",
    ])
      if (!text.includes(want)) fail(`unsupported screen (no WebGL2) lacks "${want}": ${text}`);
    if (await page.locator('[data-screen="start"]').isVisible())
      fail("the start screen shows without WebGL2");
    const problems = await page.evaluate(measureMenu, ['[data-screen="unsupported"]', MIN_TEXT_PX]);
    if (problems.length) fail(`unsupported screen: ${problems.join("; ")}`);
    if (SHOTS) await page.screenshot({ path: join(outDir, "unsupported.png") });
    if (errors.length) fail(`console errors without WebGL2: ${errors.join(" | ")}`);
    await context.close();
    passed("without WebGL2 the unsupported-device screen shows instead of the game");
  }
  {
    // A phone (Playwright's iPhone 13: touch, mobile user agent): the same screen.
    const context = await browser.newContext({ ...devices["iPhone 13"] });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (err) => errors.push(String(err)));
    await page.goto(URL);
    const screen = page.locator('[data-screen="unsupported"][data-reason="mobile"]');
    await screen.waitFor({ state: "visible", timeout: 30_000 });
    const text = (await screen.textContent()) ?? "";
    if (!text.includes("an iPhone version is planned"))
      fail(`unsupported screen (phone) lacks the iPhone note: ${text}`);
    if (SHOTS) await page.screenshot({ path: join(outDir, "unsupported-phone.png") });
    // "Play anyway" (for a tablet with a keyboard or gamepad) goes on to the game.
    await screen.locator('[data-action="play-anyway"]').click();
    await page.locator('[data-screen="start"]').waitFor({ state: "visible", timeout: 60_000 });
    if (errors.length) fail(`page errors on a phone: ${errors.join(" | ")}`);
    await context.close();
    passed("on a phone the unsupported-device screen shows, and Play anyway opens the game");
  }
  {
    // A Windows touch device such as a Surface (touch as its main pointer, Windows user
    // agent, not mobile): the game, not the unsupported screen (playtest 05).
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      hasTouch: true,
      isMobile: false,
      userAgent:
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0",
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (err) => errors.push(String(err)));
    await page.goto(URL);
    await page.locator('[data-screen="start"]').waitFor({ state: "visible", timeout: 60_000 });
    if (await page.locator('[data-screen="unsupported"]').count())
      fail("a Windows touch device got the unsupported-device screen");
    if (errors.length) fail(`page errors on a Windows touch device: ${errors.join(" | ")}`);
    await context.close();
    passed("a Windows touch device (Surface) gets the game");
  }
  {
    // Running slowly on High: after 10 s under 40 fps, the suggestion to try Low shows.
    const { context, page, errors } = await openGame(browser);
    await waitForStart(page);
    await page.click('[data-screen="start"] [data-action="settings"]');
    await page.click('[data-screen="settings"] [data-option="quality"] [data-value="high"]');
    await page.click('[data-screen="settings"] [data-action="close"]');
    await page.click('[data-screen="start"] [data-action="start"]');
    await page.waitForFunction(() => window.__gameE2E.view().screen === "race");
    // Make sure the frame rate is low, whatever this machine manages (software rendering).
    const cdp = await context.newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 6 });
    const notice = page.locator('[data-field="performance-hint"]');
    await notice.waitFor({ state: "visible", timeout: 90_000 });
    const text = (await notice.textContent()) ?? "";
    if (!text.includes("Graphics: Low")) fail(`the low-fps notice does not name Low: ${text}`);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
    if (errors.length) fail(`console errors running slowly: ${errors.join(" | ")}`);
    await context.close();
    passed(`running slowly on High suggests Low ("${text.trim()}")`);
  }
  {
    // The deploy script's dry run: placeholder settings, connects to nothing.
    const env = {
      ...process.env,
      DEPLOY_HOST: "game.example.org",
      DEPLOY_USER: "deploy",
      DEPLOY_PATH: "/var/www/game",
      DEPLOY_PORT: "22",
    };
    const dry = spawnSync("node", ["tools/deploy/deploy-web.mjs", "--dry-run"], {
      cwd: root,
      env,
      encoding: "utf8",
    });
    if (dry.status !== 0) fail(`deploy dry run failed: ${dry.stderr}`);
    for (const want of ["would run: rsync", "/var/www/game/releases/", "mv -Tf"])
      if (!dry.stdout.includes(want)) fail(`deploy dry run output lacks "${want}"`);
    const missing = spawnSync("node", ["tools/deploy/deploy-web.mjs", "--dry-run"], {
      cwd: root,
      env: { ...env, DEPLOY_HOST: "" },
      encoding: "utf8",
    });
    if (missing.status === 0) fail("the deploy script ran without DEPLOY_HOST");
    passed("the deploy dry run prints its plan and refuses missing settings");
  }

  console.log(`release e2e: ${checks.length} checks passed`);
} catch (error) {
  console.error(String(error?.stack ?? error));
  process.exitCode = 1;
} finally {
  await browser?.close();
  try {
    process.kill(-server.pid);
  } catch {}
}
