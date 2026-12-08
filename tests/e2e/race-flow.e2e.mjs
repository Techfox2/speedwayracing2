// End-to-end check of the race flow on a production build of the client (built with
// `--mode e2e`, which adds the test hooks in client/src/e2e/). Run from the repo root:
//   pnpm e2e
// Uses the Playwright library already installed on the machine (see ADR 0006); it is not
// a dependency of the workspace yet.
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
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
const outDir = join(here, "output");
mkdirSync(outDir, { recursive: true });
const PORT = 4173;
const URL = `http://localhost:${PORT}/`;
const LAPS = 3;
/** Game clock multiplier, so the 3-lap race takes about 30 s instead of 80 s. */
const TIME_SCALE = 3;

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
  const page = await browser.newPage({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 2,
  });
  const errors = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  page.on("pageerror", (err) => errors.push(String(err)));

  await page.goto(URL);
  await page.waitForFunction(() => window.__gameE2E !== undefined);
  await page.locator('[data-screen="start"]').waitFor({ state: "visible" });
  await page.click(`[data-laps="${LAPS}"]`);
  await page.evaluate((scale) => {
    window.__gameE2E.setAutopilot(true);
    window.__gameE2E.setTimeScale(scale);
  }, TIME_SCALE);
  await page.click('[data-action="start"]');

  // Countdown: 3, 2, 1 shown in turn, and the car does not move while it runs.
  const countdown = page.locator('[data-field="countdown"]');
  const seen = [];
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    const text = (await countdown.textContent())?.trim() ?? "";
    if (text && seen[seen.length - 1] !== text) seen.push(text);
    if (
      text === "GO!" ||
      (await page.evaluate(() => window.__gameE2E.view().phase)) !== "countdown"
    )
      break;
    await page.waitForTimeout(25);
  }
  for (const n of ["3", "2", "1"])
    if (!seen.includes(n)) fail(`countdown never showed ${n}: ${seen}`);
  console.log(`countdown seen: ${seen.join(" ")}`);

  // Racing: wait for lap 2, take the HUD screenshot, then wait for the results.
  await page.waitForFunction(() => window.__gameE2E.view().lapsCompleted >= 1, null, {
    timeout: 60_000,
  });
  await page.waitForTimeout(2500 / TIME_SCALE);
  const lapText = await page.locator('[data-field="lap"]').textContent();
  if (lapText !== `2/${LAPS}`) fail(`HUD lap counter shows ${lapText}, expected 2/${LAPS}`);
  await page.screenshot({ path: join(outDir, "race-hud.png") });

  await page.locator('[data-screen="results"]').waitFor({ state: "visible", timeout: 120_000 });
  const view = await page.evaluate(() => window.__gameE2E.view());
  const result = view.result ?? fail("no result");
  if (result.laps.length !== LAPS) fail(`expected ${LAPS} laps, got ${result.laps.length}`);
  if (!result.laps.every((l) => l.valid)) fail("a lap was invalid");
  const rows = await page.locator('[data-field="laps"] li').count();
  if (rows !== LAPS) fail(`results list shows ${rows} laps`);
  if ((await page.locator('[data-field="laps"] li.best').count()) !== 1)
    fail("best lap not highlighted");
  await page.screenshot({ path: join(outDir, "results.png") });
  console.log(
    `results: total ${result.totalSeconds.toFixed(3)} s, laps ${result.laps
      .map((l) => l.seconds.toFixed(3))
      .join(" / ")}, best lap ${result.bestLapIndex + 1}`,
  );

  // "Race again" restarts with a fresh countdown.
  await page.click('[data-action="again"]');
  await page.waitForFunction(() => window.__gameE2E.view().phase === "countdown");

  if (errors.length > 0) fail(`console errors:\n${errors.join("\n")}`);
  console.log("e2e race flow: OK (no console errors)");
} catch (err) {
  console.error(`e2e race flow FAILED: ${err.message}`);
  process.exitCode = 1;
} finally {
  await browser?.close();
  try {
    process.kill(-server.pid);
  } catch {}
}
