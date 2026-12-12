// End-to-end check of pit stops (prompt 15) on the e2e build of the client: the tyre-wear
// choice survives a reload, and a High-wear race on Proving Oval and on Fernhallow Park
// runs to the flag with the autopilot making one pit stop (limiter, service timer, results
// stop count), every lap valid and no console errors. Run from the repo root with
// `pnpm e2e` (after race-flow.e2e.mjs, which shares the build).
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
const OPPONENTS = 5;
/** Game clock multiplier, so the races run faster than real time. */
const TIME_SCALE = 3;
/** High wear multiplies tyre wear by this (shared TYRE_WEAR_CHOICES). */
const HIGH_WEAR = 3;
/** The races: stock cars, the autopilot boxes on `pitLap` for `service`. */
const RACES = [
  { id: "proving-oval", pitLap: 2, service: "four" },
  { id: "fernhallow-park", pitLap: 2, service: "four" },
];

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
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  page.on("pageerror", (err) => errors.push(String(err)));
  const open = async () => {
    await page.goto(URL);
    await page.waitForFunction(() => window.__gameE2E !== undefined);
    await page.locator('[data-screen="start"]').waitFor({ state: "visible" });
  };

  // Tyre-wear choice: High is kept after a reload (open question #49, answered).
  await open();
  await page.evaluate(() => localStorage.clear());
  await open();
  const first = await page.getAttribute('[data-option="tyreWear"] button.selected', "data-value");
  if (first !== "normal") fail(`default tyre wear "${first}", expected "normal"`);
  await page.click('[data-option="tyreWear"] [data-value="high"]');
  await page.reload();
  await page.waitForFunction(() => window.__gameE2E !== undefined);
  await page.locator('[data-screen="start"]').waitFor({ state: "visible" });
  const kept = await page.getAttribute('[data-option="tyreWear"] button.selected', "data-value");
  if (kept !== "high") fail(`after a reload: tyre wear "${kept}", expected "high"`);
  console.log("tyre-wear choice: High kept after a reload");
  await page.screenshot({ path: join(outDir, "start-tyre-wear.png") });

  for (const r of RACES) {
    await open();
    await page.click('[data-option="series"] [data-value="stock"]');
    await page.click(`[data-option="track"] [data-value="${r.id}"]`);
    const lapValues = await page
      .locator('[data-option="laps"] button')
      .evaluateAll((bs) => bs.map((b) => Number(b.dataset.value)));
    const laps = lapValues.find((n) => n > r.pitLap) ?? fail(`${r.id}: no lap choice > pit lap`);
    await page.click(`[data-option="laps"] [data-value="${laps}"]`);
    await page.click(`[data-option="opponents"] [data-value="${OPPONENTS}"]`);
    await page.click('[data-option="difficulty"] [data-value="medium"]');
    await page.click('[data-option="tyreWear"] [data-value="high"]');
    await page.evaluate(
      ([scale, lap, service]) => {
        window.__gameE2E.setAutopilot(true);
        window.__gameE2E.setAutopilotPitStop(lap, service);
        window.__gameE2E.setTimeScale(scale);
      },
      [TIME_SCALE, r.pitLap, r.service],
    );
    await page.click('[data-action="start"]');
    console.log(`${r.id}: High wear, ${laps} laps, autopilot boxes on lap ${r.pitLap}`);

    // The stop: the HUD shows the pit panel with the limiter and then the service timer.
    try {
      await page.waitForFunction(() => window.__gameE2E.view().pit?.limiter === true, null, {
        timeout: 240_000,
      });
    } catch (err) {
      const state = await page.evaluate(() => ({
        ...window.__gameE2E.view(),
        player: window.__gameE2E.player(),
      }));
      fail(`${r.id}: limiter never on: ${JSON.stringify(state)}\n${err.message}`);
    }
    await page.waitForFunction(() => (window.__gameE2E.view().pit?.serviceLeft ?? 0) > 0, null, {
      timeout: 60_000,
    });
    await page.evaluate(() => window.__gameE2E.setTimeScale(0));
    const inBox = await page.evaluate(() => window.__gameE2E.view());
    if (inBox.tyreWear !== HIGH_WEAR) fail(`${r.id}: tyre wear ${inBox.tyreWear}×`);
    if (!(await page.locator('[data-field="pit-timer"]').isVisible()))
      fail(`${r.id}: the stop timer is not shown during the service`);
    await page.screenshot({ path: join(outDir, `pit-box-${r.id}.png`) });
    console.log(
      `${r.id}: in the box, ${inBox.pit.service} tyres, ` +
        `${inBox.pit.serviceLeft.toFixed(1)} of ${inBox.pit.serviceTotal.toFixed(1)} s left`,
    );
    await page.evaluate((scale) => {
      window.__gameE2E.setTimeScale(scale);
      window.__gameE2E.setCamera({ position: [0, 400, 0], target: [0, 800, 1] });
    }, TIME_SCALE);

    try {
      await page.locator('[data-screen="results"]').waitFor({ state: "visible", timeout: 240_000 });
    } catch (err) {
      const state = await page.evaluate(() => ({
        ...window.__gameE2E.view(),
        player: window.__gameE2E.player(),
      }));
      fail(`${r.id}: no results after 240 s: ${JSON.stringify(state)}\n${err.message}`);
    }
    await page.evaluate(() => window.__gameE2E.setCamera(null));
    await page.waitForFunction(() => window.__gameE2E.view().phase === "finished", null, {
      timeout: 120_000,
    });
    const v = await page.evaluate(() => window.__gameE2E.view());
    if (v.trackId !== r.id) fail(`raced on ${v.trackId}, expected ${r.id}`);
    const res = v.allResults ?? fail(`${r.id}: no classification`);
    for (const c of res) {
      if (c.dnf) fail(`${r.id}: car ${c.carId} did not finish`);
      if (!c.laps.every((l) => l.valid)) fail(`${r.id}: car ${c.carId} has an invalid lap`);
    }
    const mine = v.result ?? fail(`${r.id}: no player result`);
    if (mine.pitStops !== 1) fail(`${r.id}: the player made ${mine.pitStops} pit stops`);
    await page.screenshot({ path: join(outDir, `results-pit-${r.id}.png`) });
    console.log(
      `${r.id}: player P${mine.position} of ${res.length}, 1 stop, ` +
        `laps ${mine.laps.map((l) => l.seconds.toFixed(2)).join(" / ")}, ` +
        `AI stops ${res
          .filter((c) => c.carId !== mine.carId)
          .map((c) => c.pitStops)
          .join(",")}`,
    );
    await page.evaluate(() => window.__gameE2E.setAutopilotPitStop(null));
  }

  if (errors.length > 0) fail(`console errors:\n${errors.join("\n")}`);
  console.log("e2e pit stops: OK (no console errors)");
} catch (err) {
  console.error(`e2e pit stops FAILED: ${err.message}`);
  process.exitCode = 1;
} finally {
  await browser?.close();
  try {
    process.kill(-server.pid);
  } catch {}
}
