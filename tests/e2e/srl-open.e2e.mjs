// End-to-end check of the SRL Open series (prompt 10) on the e2e build of the client: the
// series choice shows only its tracks and survives a reload, and an open-wheel race on each
// of its tracks runs to the flag with every lap valid and no console errors. Run from the
// repo root with `pnpm e2e` (after race-flow.e2e.mjs, which shares the build).
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  chooseTrack,
  newRace,
  onPage,
  openMenu,
  resultStage,
  setStepper,
  setUpRace,
  setupValues,
  startRace,
  toTrackPage,
  trackList,
  trackShown,
} from "./menu.mjs";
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
const OPPONENTS = 7;
const DIFFICULTY = "medium";
/** Game clock multiplier, so the races run faster than real time. */
const TIME_SCALE = 3;
/** The tracks with SRL Open races and their open-wheel lap choices (shared track data). */
const OPEN_TRACKS = [
  { id: "brinecliff-speedway", laps: [3, 6, 11] },
  { id: "larkmoor-superspeedway", laps: [2, 4, 6] },
  // Prompt 14: the road course and the street circuit.
  { id: "fernhallow-park", laps: [1, 3, 5] },
  { id: "port-vellamy", laps: [1, 3, 5] },
  // Prompt 17 part D: SRL GT's hill road course also hosts SRL Open.
  { id: "copperbeck-ridge", laps: [1, 3, 5] },
  { id: "proving-oval", laps: [4, 9, 15] },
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
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  page.on("pageerror", (err) => errors.push(String(err)));
  const open = async () => {
    await page.goto(URL);
    await openMenu(page);
  };

  // Series choice: SRL Open shows only its tracks, and the choice survives a reload.
  await open();
  await page.evaluate(() => localStorage.clear());
  await open();
  await toTrackPage(page, { series: "open" });
  const tracks = await trackList(page);
  const expected = OPEN_TRACKS.map((t) => t.id);
  if ([...tracks].sort().join(",") !== [...expected].sort().join(","))
    fail(`SRL Open tracks: ${tracks}, expected ${expected}`);
  const label = (await page.locator('[data-screen="track"] .page-heading').textContent()) ?? "";
  if (!/Open/.test(label)) fail(`the track page does not name the series: "${label}"`);
  await chooseTrack(page, "larkmoor-superspeedway");
  await page.click('[data-screen="track"] [data-option="track"]');
  await startRace(page);
  await open();
  await newRace(page);
  const series = await page.getAttribute('[data-option="series"] .focused', "data-value");
  await page.keyboard.press("Enter");
  await onPage(page, "track");
  const track = await trackShown(page);
  if (series !== "open" || track !== "larkmoor-superspeedway")
    fail(`after a reload: series "${series}", track "${track}"`);
  console.log("series choice: SRL Open kept after a reload");
  await page.screenshot({ path: join(outDir, "start-srl-open.png") });

  // An SRL Open race on each of its tracks, the autopilot to the flag.
  for (const t of OPEN_TRACKS) {
    await open();
    await setUpRace(page, {
      series: "open",
      track: t.id,
      opponents: OPPONENTS,
      difficulty: DIFFICULTY,
    });
    const lapValues = await setupValues(page, "laps");
    if (lapValues.join(",") !== t.laps.join(","))
      fail(`${t.id}: open lap choices ${lapValues}, expected ${t.laps}`);
    await setStepper(page, "laps", "first");
    await page.evaluate((scale) => {
      window.__gameE2E.setAutopilot(true);
      window.__gameE2E.setTimeScale(scale);
    }, TIME_SCALE);
    await startRace(page);
    const badge = await page.getAttribute('[data-field="series"]', "data-series");
    if (badge !== "open") fail(`${t.id}: HUD series badge "${badge}"`);
    await page.evaluate(() =>
      window.__gameE2E.setCamera({ position: [0, 400, 0], target: [0, 800, 1] }),
    );
    console.log(`${t.id}: SRL Open, racing ${t.laps[0]} laps`);
    try {
      await page.locator('[data-screen="results"]').waitFor({ state: "visible", timeout: 240_000 });
    } catch (err) {
      const state = await page.evaluate(() => ({
        ...window.__gameE2E.view(),
        player: window.__gameE2E.player(),
      }));
      fail(`${t.id}: no results after 240 s: ${JSON.stringify(state)}\n${err.message}`);
    }
    await page.evaluate(() => window.__gameE2E.setCamera(null));
    await page.waitForFunction(() => window.__gameE2E.view().phase === "finished", null, {
      timeout: 120_000,
    });
    const v = await page.evaluate(() => window.__gameE2E.view());
    if (v.carClass !== "open") fail(`${t.id}: raced car class ${v.carClass}`);
    if (v.trackId !== t.id) fail(`raced on ${v.trackId}, expected ${t.id}`);
    if (v.laps !== t.laps[0]) fail(`${t.id}: raced ${v.laps} laps, expected ${t.laps[0]}`);
    const res = v.allResults ?? fail(`${t.id}: no classification`);
    if (res.length !== OPPONENTS + 1) fail(`${t.id}: classification has ${res.length} cars`);
    for (const r of res) {
      if (r.dnf) fail(`${t.id}: car ${r.carId} did not finish`);
      if (!r.laps.every((l) => l.valid)) fail(`${t.id}: car ${r.carId} has an invalid lap`);
    }
    const mine = v.result ?? fail(`${t.id}: no player result`);
    const resultBadge = await page.getAttribute(
      '[data-screen="results"] [data-field="series"]',
      "data-series",
    );
    if (resultBadge !== "open") fail(`${t.id}: results series badge "${resultBadge}"`);
    await resultStage(page, "order");
    await page.screenshot({ path: join(outDir, `results-open-${t.id}.png`) });
    console.log(
      `${t.id}: ${t.laps[0]} laps, player P${mine.position} of ${res.length}, ` +
        `laps ${mine.laps.map((l) => l.seconds.toFixed(2)).join(" / ")}, ` +
        `winner ${v.classification[0].label} ${v.classification[0].time}`,
    );
  }

  if (errors.length > 0) fail(`console errors:\n${errors.join("\n")}`);
  console.log("e2e SRL Open: OK (no console errors)");
} catch (err) {
  console.error(`e2e SRL Open FAILED: ${err.message}`);
  process.exitCode = 1;
} finally {
  await browser?.close();
  server.stop();
}
