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
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require("playwright"));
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
