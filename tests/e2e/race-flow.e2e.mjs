// End-to-end check of the race flow on a production build of the client (built with
// `--mode e2e`, which adds the test hooks in client/src/e2e/). Run from the repo root:
//   pnpm e2e
// Uses the Playwright library already installed on the machine (see ADR 0006); it is not
// a dependency of the workspace yet.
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
const outDir = join(here, "output");
mkdirSync(outDir, { recursive: true });
const PORT = Number(process.env.E2E_PORT ?? 4173);
const URL = `http://localhost:${PORT}/`;
const LAPS = 3;
const OPPONENTS = 7;
const DIFFICULTY = "medium";
/** Game clock multiplier, so the 3-lap race takes about 30 s instead of 80 s. */
const TIME_SCALE = 3;
/**
 * The SRL Stock tracks, in start-screen order, with their lap choices (shared track data):
 * the three ovals and, since prompt 14, the Fernhallow Park road course.
 */
const SRL_TRACKS = [
  { id: "dustvale-bowl", laps: [6, 12, 20] },
  { id: "brinecliff-speedway", laps: [3, 6, 10] },
  { id: "larkmoor-superspeedway", laps: [2, 3, 6] },
  { id: "fernhallow-park", laps: [1, 3, 4] },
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

const server = startServer();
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
  if (await page.locator('[data-screen="loading"]').isVisible())
    fail("loading screen still shown after the models loaded");

  // Graphics quality: both presets build and draw; Low is clearly cheaper than High.
  const statsFor = async (quality) => {
    // The graphics preset is on the settings screen since prompt 18 part C.
    await page.click('[data-screen="start"] [data-action="settings"]');
    await page.click(`[data-screen="settings"] [data-option="quality"] [data-value="${quality}"]`);
    await page.click('[data-screen="settings"] [data-action="close"]');
    await page.waitForFunction(
      (q) => document.querySelector("canvas")?.dataset.quality === q,
      quality,
    );
    await page.waitForTimeout(300);
    return page.evaluate(() => window.__gameE2E.renderStats());
  };
  const low = await statsFor("low");
  const high = await statsFor("high");
  if (!(low.drawCalls > 0 && low.drawCalls < high.drawCalls))
    fail(`Low should draw less than High: ${low.drawCalls} vs ${high.drawCalls} draw calls`);
  if (!(low.triangles < high.triangles))
    fail(`Low should draw fewer triangles than High: ${low.triangles} vs ${high.triangles}`);
  console.log(
    `start screen: Low ${low.drawCalls} draw calls / ${low.triangles} triangles, ` +
      `High ${high.drawCalls} / ${high.triangles}`,
  );
  // The race below checks the flow, not the picture: on Low it keeps its time on a computer
  // without a graphics card.
  await statsFor("low");

  await page.click(`[data-option="laps"] [data-value="${LAPS}"]`);
  await page.click(`[data-option="opponents"] [data-value="${OPPONENTS}"]`);
  await page.click(`[data-option="difficulty"] [data-value="${DIFFICULTY}"]`);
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

  // Racing in the pack: the HUD shows "P x / 8" and the standings list 8 cars.
  await page.waitForTimeout(7000 / TIME_SCALE);
  const cars = OPPONENTS + 1;
  const position = await page.locator('[data-field="position"]').textContent();
  if (!new RegExp(`^P[1-${cars}] / ${cars}$`).test(position ?? ""))
    fail(`HUD position shows "${position}"`);
  const standingRows = await page.locator('[data-field="standings"] li').count();
  if (standingRows !== cars) fail(`standings list ${standingRows} cars, expected ${cars}`);
  if ((await page.locator('[data-field="standings"] li.player').count()) !== 1)
    fail("player not highlighted in the standings");
  await page.screenshot({ path: join(outDir, "race-pack.png") });
  console.log(`mid-race: ${position}, ${standingRows} cars in the standings`);

  // Lap 2: the lap counter moves on. (120 s: with a software renderer the game can run at
  // half speed, and the standing-start lap takes about 30 s of game time.)
  await page.waitForFunction(() => window.__gameE2E.view().lapsCompleted >= 1, null, {
    timeout: 120_000,
  });
  await page.waitForTimeout(1500 / TIME_SCALE);
  const lapText = await page.locator('[data-field="lap"]').textContent();
  if (lapText !== `2/${LAPS}`) fail(`HUD lap counter shows ${lapText}, expected 2/${LAPS}`);

  // Results: wait until every car has taken the flag.
  await page.locator('[data-screen="results"]').waitFor({ state: "visible", timeout: 120_000 });
  await page.waitForFunction(() => window.__gameE2E.view().phase === "finished", null, {
    timeout: 120_000,
  });
  await page.waitForTimeout(200);
  const view = await page.evaluate(() => window.__gameE2E.view());
  const result = view.result ?? fail("no result");
  if (result.laps.length !== LAPS) fail(`expected ${LAPS} laps, got ${result.laps.length}`);
  const all = view.allResults ?? fail("no classification");
  if (all.length !== cars) fail(`classification has ${all.length} cars, expected ${cars}`);
  for (const r of all) {
    if (r.dnf) fail(`car ${r.carId} did not finish`);
    if (!r.laps.every((l) => l.valid)) fail(`car ${r.carId} has an invalid lap`);
  }
  const tableRows = await page.locator('[data-field="classification"] tbody tr').count();
  if (tableRows !== cars) fail(`results table shows ${tableRows} cars, expected ${cars}`);
  if ((await page.locator('[data-field="classification"] tr.player').count()) !== 1)
    fail("player row not highlighted");
  if ((await page.locator('[data-field="laps"] li').count()) !== LAPS)
    fail("player lap list incomplete");
  if ((await page.locator('[data-field="laps"] li.best').count()) !== 1)
    fail("best lap not highlighted");
  await page.screenshot({ path: join(outDir, "results.png") });
  console.log(
    `results: player P${result.position} of ${cars}, total ${result.totalSeconds.toFixed(3)} s, ` +
      `laps ${result.laps.map((l) => l.seconds.toFixed(3)).join(" / ")}; ` +
      `classification: ${view.classification.map((r) => `${r.position}. ${r.label} ${r.time}`).join(", ")}`,
  );
  console.log(
    `browser step time, ${cars} cars: ${view.stepMicroseconds.toFixed(0)} µs (seed ${view.seed})`,
  );

  // "Race again" restarts with a fresh countdown, the same settings and a new seed.
  await page.click('[data-action="again"]');
  await page.waitForFunction(() => window.__gameE2E.view().phase === "countdown");
  const again = await page.evaluate(() => window.__gameE2E.view());
  if (again.cars !== cars) fail(`race again has ${again.cars} cars`);
  if (again.seed === view.seed) fail("race again reused the seed");

  // Step time with 12 cars: back to start, 11 opponents, run for a few seconds.
  await page.goto(URL);
  await page.waitForFunction(() => window.__gameE2E !== undefined);
  await page.click('[data-option="opponents"] [data-value="11"]');
  await page.click(`[data-option="difficulty"] [data-value="${DIFFICULTY}"]`);
  await page.evaluate(() => {
    window.__gameE2E.setAutopilot(true);
  });
  await page.click('[data-action="start"]');
  await page.waitForTimeout(9000);
  const twelve = await page.evaluate(() => window.__gameE2E.view());
  if (twelve.cars !== 12) fail(`expected 12 cars, got ${twelve.cars}`);
  console.log(`browser step time, 12 cars: ${twelve.stepMicroseconds.toFixed(0)} µs`);

  // Track select: the track row has focus first; ← moves to the next SRL Stock track.
  await page.goto(URL);
  await page.waitForFunction(() => window.__gameE2E !== undefined);
  await page.click('[data-option="track"] [data-value="proving-oval"]');
  await page.keyboard.press("ArrowLeft");
  const keyed = await page.getAttribute('[data-option="track"] button.selected', "data-value");
  if (keyed !== SRL_TRACKS[SRL_TRACKS.length - 1].id)
    fail(`← on the track row selected "${keyed}"`);
  // The choice is remembered: after a reload the same track and its lap choices are shown.
  await page.reload();
  await page.waitForFunction(() => window.__gameE2E !== undefined);
  await page.locator('[data-screen="start"]').waitFor({ state: "visible" });
  const kept = await page.getAttribute('[data-option="track"] button.selected', "data-value");
  if (kept !== keyed) fail(`after a reload the track is "${kept}", expected "${keyed}"`);

  // A short race on each SRL Stock track: AI field, the autopilot to the flag, results checked.
  for (const t of SRL_TRACKS) {
    await page.goto(URL);
    await page.waitForFunction(() => window.__gameE2E !== undefined);
    await page.click(`[data-option="track"] [data-value="${t.id}"]`);
    const lapValues = await page
      .locator('[data-option="laps"] button')
      .evaluateAll((bs) => bs.map((b) => Number(b.dataset.value)));
    if (lapValues.join(",") !== t.laps.join(","))
      fail(`${t.id}: lap choices ${lapValues}, expected ${t.laps}`);
    await page.click(`[data-option="laps"] [data-value="${t.laps[0]}"]`);
    await page.click(`[data-option="opponents"] [data-value="${OPPONENTS}"]`);
    await page.click(`[data-option="difficulty"] [data-value="${DIFFICULTY}"]`);
    await page.evaluate((scale) => {
      window.__gameE2E.setAutopilot(true);
      window.__gameE2E.setTimeScale(scale);
    }, TIME_SCALE);
    await page.click('[data-action="start"]');
    // The camera looks at the sky meanwhile so software rendering keeps up with the clock.
    await page.evaluate(() =>
      window.__gameE2E.setCamera({ position: [0, 400, 0], target: [0, 800, 1] }),
    );
    console.log(`${t.id}: racing ${t.laps[0]} laps`);
    try {
      await page.locator('[data-screen="results"]').waitFor({ state: "visible", timeout: 180_000 });
    } catch (err) {
      const state = await page.evaluate(() => ({
        ...window.__gameE2E.view(),
        player: window.__gameE2E.player(),
      }));
      fail(`${t.id}: no results after 180 s: ${JSON.stringify(state)}\n${err.message}`);
    }
    await page.evaluate(() => window.__gameE2E.setCamera(null));
    await page.waitForFunction(() => window.__gameE2E.view().phase === "finished", null, {
      timeout: 120_000,
    });
    const v = await page.evaluate(() => window.__gameE2E.view());
    if (v.trackId !== t.id) fail(`raced on ${v.trackId}, expected ${t.id}`);
    if (v.laps !== t.laps[0]) fail(`${t.id}: raced ${v.laps} laps, expected ${t.laps[0]}`);
    const res = v.allResults ?? fail(`${t.id}: no classification`);
    if (res.length !== cars) fail(`${t.id}: classification has ${res.length} cars`);
    for (const r of res) {
      if (r.dnf) fail(`${t.id}: car ${r.carId} did not finish`);
      if (!r.laps.every((l) => l.valid)) fail(`${t.id}: car ${r.carId} has an invalid lap`);
    }
    const mine = v.result ?? fail(`${t.id}: no player result`);
    if (mine.laps.length !== t.laps[0]) fail(`${t.id}: player ran ${mine.laps.length} laps`);
    if ((await page.locator('[data-field="classification"] tbody tr').count()) !== cars)
      fail(`${t.id}: results table incomplete`);
    await page.screenshot({ path: join(outDir, `results-${t.id}.png`) });
    console.log(
      `${t.id}: ${t.laps[0]} laps, player P${mine.position} of ${cars}, ` +
        `laps ${mine.laps.map((l) => l.seconds.toFixed(2)).join(" / ")}, ` +
        `winner ${v.classification[0].label} ${v.classification[0].time}`,
    );
  }

  if (errors.length > 0) fail(`console errors:\n${errors.join("\n")}`);

  // A missing model shows an error message with a reload button, not a blank screen.
  const broken = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await broken.route(/car_stock_01.*\.glb$/, (route) => route.abort());
  await broken.goto(URL);
  await broken.locator('[data-screen="error"]').waitFor({ state: "visible", timeout: 20_000 });
  const message = (await broken.locator('[data-screen="error"] .reason').textContent()) ?? "";
  if (!/car_stock_01/.test(message)) fail(`error message does not name the model: "${message}"`);
  if ((await broken.locator('[data-screen="error"] button').count()) !== 1)
    fail("error message has no reload button");
  await broken.screenshot({ path: join(outDir, "missing-model.png") });
  await broken.close();
  console.log(`missing model: "${message}"`);
  console.log("e2e race flow: OK (no console errors)");
} catch (err) {
  console.error(`e2e race flow FAILED: ${err.message}`);
  process.exitCode = 1;
} finally {
  await browser?.close();
  server.stop();
}
