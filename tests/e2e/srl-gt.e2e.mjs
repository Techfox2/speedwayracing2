// End-to-end check of the SRL GT series (prompt 17) on the e2e build of the client: the make
// row appears only for SRL GT, the make choice survives a reload, an SRL GT race with mixed
// makes runs to the flag on each GT track (the HUD and results show each driver's make), and
// an SRL GT championship round is raced in the chosen make, with the makes' table. Every
// screen must have no console errors. Saves screenshots at deviceScaleFactor 2 of the start
// screen with the make row, a GT race and the GT championship. Run from the repo root with
// `pnpm e2e` (after race-flow.e2e.mjs, which builds the client).
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  CALENDARS,
  GT_MAKE_IDS,
  lapChoices,
  seasonKey,
  TRACK_LIST,
} from "../../shared/dist/index.js";
import {
  newRace,
  onPage,
  openChampionship,
  openMenu,
  resultStage,
  setStepper,
  setUpRace,
  setupValues,
  startRace,
  toTrackPage,
  trackList,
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
/** The make the player races (not the default, so the choice is seen to stick). */
const MAKE = "ilvane";
/** The tracks with SRL GT races and their GT lap choices (shared track data). */
const GT_TRACKS = TRACK_LIST.filter((d) => d.gtLaps !== undefined).map((d) => ({
  id: d.def.id,
  laps: lapChoices(d.def.id, "gt"),
}));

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
  const open = async () => {
    await page.goto(URL);
    await openMenu(page);
  };
  const carPage = page.locator('[data-screen="car"]');

  // The car page: only on the way into an SRL GT race, its four makes with their numbers; the
  // choice survives a reload.
  await open();
  await page.evaluate(() => localStorage.clear());
  await open();
  await toTrackPage(page, { series: "stock" });
  if (await carPage.isVisible()) fail("the car page shows for SRL Stock");
  await page.keyboard.press("Escape");
  await onPage(page, "series");
  await page.click('[data-option="series"] [data-value="gt"]');
  await onPage(page, "car");
  const makes = await carPage
    .locator(".car-plate")
    .evaluateAll((bs) => bs.map((b) => [b.dataset.value, b.textContent ?? ""]));
  if (makes.map(([m]) => m).join(",") !== GT_MAKE_IDS.join(","))
    fail(`make cards: ${makes.map(([m]) => m)}`);
  for (const [m, text] of makes) {
    if (!text.trim()) fail(`make card ${m} has no name`);
  }
  if ((await carPage.locator("img.car-mark").count()) !== GT_MAKE_IDS.length)
    fail("a make has no mark");
  if ((await carPage.locator(".car-plate.focused .car-stat").count()) !== 4)
    fail("the focused make does not show its four bars");
  await page.click(`[data-screen="car"] [data-value="${MAKE}"]`);
  await onPage(page, "track");
  const tracks = await trackList(page);
  const expected = GT_TRACKS.map((t) => t.id);
  if ([...tracks].sort().join(",") !== [...expected].sort().join(","))
    fail(`SRL GT tracks: ${tracks}, expected ${expected}`);
  await page.click('[data-screen="track"] [data-option="track"]');
  await startRace(page);
  await open();
  await newRace(page);
  const series = await page.getAttribute('[data-option="series"] .focused', "data-value");
  await page.keyboard.press("Enter");
  await onPage(page, "car");
  const make = await page.getAttribute('[data-option="make"] .focused', "data-value");
  if (series !== "gt" || make !== MAKE) fail(`after a reload: series "${series}", make "${make}"`);
  console.log(`make choice: SRL GT, ${MAKE} kept after a reload`);
  await page.screenshot({ path: join(outDir, "start-srl-gt.png") });
  // At 800 × 600 the window itself never scrolls.
  await page.setViewportSize({ width: 800, height: 600 });
  await page.waitForTimeout(100);
  const scrolls = await page.evaluate(
    () => document.documentElement.scrollHeight > window.innerHeight + 1,
  );
  if (scrolls) fail("the SRL GT car page scrolls the window at 800 × 600");
  await page.screenshot({ path: join(outDir, "start-srl-gt-800.png") });
  await page.setViewportSize({ width: 1280, height: 720 });

  // An SRL GT race with mixed makes on each GT track, the autopilot to the flag.
  for (const t of GT_TRACKS) {
    await open();
    await setUpRace(page, {
      series: "gt",
      track: t.id,
      opponents: OPPONENTS,
      difficulty: DIFFICULTY,
    });
    const lapValues = await setupValues(page, "laps");
    if (lapValues.join(",") !== t.laps.join(","))
      fail(`${t.id}: GT lap choices ${lapValues}, expected ${t.laps}`);
    await setStepper(page, "laps", "first");
    await page.evaluate((scale) => {
      window.__gameE2E.setAutopilot(true);
      window.__gameE2E.setTimeScale(scale);
    }, TIME_SCALE);
    await startRace(page);
    const badge = await page.getAttribute('[data-field="series"]', "data-series");
    if (badge !== "gt") fail(`${t.id}: HUD series badge "${badge}"`);
    const start = await page.evaluate(() => window.__gameE2E.view());
    const grid = start.makes ?? fail(`${t.id}: no makes in the race`);
    if (grid.length !== OPPONENTS + 1) fail(`${t.id}: ${grid.length} makes for the grid`);
    if (grid[start.playerIndex] !== MAKE)
      fail(`${t.id}: the player races ${grid[start.playerIndex]}, not ${MAKE}`);
    if (new Set(grid).size < 3) fail(`${t.id}: only ${new Set(grid).size} makes on the grid`);
    // The HUD standings show each driver's make mark.
    await page.waitForFunction(
      (n) => document.querySelectorAll('[data-field="standings"] img.make-mark').length === n,
      OPPONENTS + 1,
      { timeout: 60_000 },
    );
    if (t === GT_TRACKS[0]) await page.screenshot({ path: join(outDir, "race-srl-gt.png") });
    await page.evaluate(() =>
      window.__gameE2E.setCamera({ position: [0, 400, 0], target: [0, 800, 1] }),
    );
    console.log(`${t.id}: SRL GT, ${t.laps[0]} laps, makes ${grid.join(" ")}`);
    try {
      await page.locator('[data-screen="results"]').waitFor({ state: "visible", timeout: 300_000 });
    } catch (err) {
      const state = await page.evaluate(() => ({
        ...window.__gameE2E.view(),
        player: window.__gameE2E.player(),
      }));
      fail(`${t.id}: no results after 300 s: ${JSON.stringify(state)}\n${err.message}`);
    }
    await page.evaluate(() => window.__gameE2E.setCamera(null));
    await page.waitForFunction(() => window.__gameE2E.view().phase === "finished", null, {
      timeout: 120_000,
    });
    const v = await page.evaluate(() => window.__gameE2E.view());
    if (v.carClass !== "gt") fail(`${t.id}: raced car class ${v.carClass}`);
    if (v.trackId !== t.id) fail(`raced on ${v.trackId}, expected ${t.id}`);
    if (v.laps !== t.laps[0]) fail(`${t.id}: raced ${v.laps} laps, expected ${t.laps[0]}`);
    const res = v.allResults ?? fail(`${t.id}: no classification`);
    if (res.length !== OPPONENTS + 1) fail(`${t.id}: classification has ${res.length} cars`);
    for (const r of res) {
      if (r.dnf) fail(`${t.id}: car ${r.carId} did not finish`);
      if (!r.laps.every((l) => l.valid)) fail(`${t.id}: car ${r.carId} has an invalid lap`);
    }
    // The results show each driver's make mark, matching the grid's makes.
    const shown = await page
      .locator('[data-screen="results"] tr[data-car]')
      .evaluateAll((rows) =>
        rows.map((r) => [Number(r.dataset.car), r.querySelector("img.make-mark")?.dataset.make]),
      );
    if (shown.length !== OPPONENTS + 1) fail(`${t.id}: ${shown.length} result rows`);
    for (const [car, m] of shown) {
      if (m !== grid[car]) fail(`${t.id}: results show car ${car} as ${m}, it raced ${grid[car]}`);
    }
    const mine = v.result ?? fail(`${t.id}: no player result`);
    await resultStage(page, "order");
    await page.screenshot({ path: join(outDir, `results-gt-${t.id}.png`) });
    console.log(
      `${t.id}: player (${MAKE}) P${mine.position} of ${res.length}, ` +
        `laps ${mine.laps.map((l) => l.seconds.toFixed(2)).join(" / ")}, ` +
        `winner ${v.classification[0].label} (${grid[v.classification[0].carId]}) ${v.classification[0].time}`,
    );
  }

  // An SRL GT championship: the make chosen on the championship screen, the makes' table,
  // round 1 raced in that make.
  const champ = page.locator('[data-screen="championship"]');
  await open();
  await openChampionship(page, "gt");
  // Start season asks for the car first, on the same page as a quick race.
  await setStepper(page, "difficulty", "easy");
  await page.click('[data-action="start-season"]');
  await onPage(page, "car");
  await page.click('[data-screen="car"] [data-value="ostvald"]');
  await onPage(page, "championship");
  const count = CALENDARS.gt.rounds.length;
  const status = await champ.locator('[data-field="status"]').textContent();
  if (!new RegExp(`Round 1 of ${count}`).test(status ?? "")) fail(`GT season status: "${status}"`);
  await page.click('[data-action="standings"]');
  const makeRows = await champ.locator('[data-field="makes"] tbody tr').count();
  if (makeRows !== GT_MAKE_IDS.length) fail(`makes' table has ${makeRows} rows`);
  const marks = await champ.locator('[data-field="standings"] tbody tr img.make-mark').count();
  if (marks !== 12) fail(`standings show ${marks} make marks`);
  for (const size of [
    { width: 1280, height: 720 },
    { width: 800, height: 600 },
  ]) {
    await page.setViewportSize(size);
    await page.waitForTimeout(100);
    const box = await champ.locator(".panel").boundingBox();
    // Too tall for the window, it scrolls (the layout test checks its sign).
    if (!box || box.x < 0 || box.x + box.width > size.width + 1)
      fail(
        `GT championship panel ${JSON.stringify(box)} does not fit ${size.width}×${size.height}`,
      );
  }
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.screenshot({ path: join(outDir, "championship-gt-standings.png") });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(700);
  await page.screenshot({ path: join(outDir, "championship-gt.png") });
  const saved = JSON.parse(
    (await page.evaluate((key) => localStorage.getItem(key), seasonKey("gt"))) ?? "null",
  );
  if (saved?.playerMake !== "ostvald") fail(`saved GT season make: ${saved?.playerMake}`);
  console.log(`GT championship: season started in the Ostvald, ${count} rounds, makes' table`);

  await page.evaluate(() => {
    window.__gameE2E.setAutopilot(true);
    window.__gameE2E.setTimeScale(4);
  });
  await page.click('[data-action="race-round"]');
  await page.waitForFunction(() => window.__gameE2E.view().screen === "race");
  const raced = await page.evaluate(() => window.__gameE2E.view());
  const first = CALENDARS.gt.rounds[0];
  if (raced.trackId !== first.trackId || raced.laps !== first.laps || raced.cars !== 12)
    fail(`GT round 1: ${raced.trackId}, ${raced.laps} laps, ${raced.cars} cars`);
  if (raced.makes?.[raced.playerIndex] !== "ostvald")
    fail(`GT round 1: the player races ${raced.makes?.[raced.playerIndex]}`);
  if (new Set(raced.makes).size !== GT_MAKE_IDS.length) fail("GT round 1: not every make races");
  await page.evaluate(() =>
    window.__gameE2E.setCamera({ position: [0, 400, 0], target: [0, 800, 1] }),
  );
  console.log(`GT round 1: ${raced.trackId}, ${raced.laps} laps, racing`);
  try {
    await page.locator('[data-screen="results"]').waitFor({ state: "visible", timeout: 900_000 });
  } catch (err) {
    const state = await page.evaluate(() => window.__gameE2E.view());
    fail(`no GT round result: ${JSON.stringify(state)}\n${err.message}`);
  }
  await page.evaluate(() => window.__gameE2E.setCamera(null));
  const after = JSON.parse(
    (await page.evaluate((key) => localStorage.getItem(key), seasonKey("gt"))) ?? "null",
  );
  if (after?.results?.length !== 1) fail(`GT season has ${after?.results?.length} rounds`);
  await resultStage(page, "points");
  const roundStatus = await page
    .locator('[data-screen="results"] [data-field="status"]')
    .textContent();
  await page.screenshot({ path: join(outDir, "championship-gt-round.png") });
  console.log(`GT round 1 result: ${roundStatus}`);

  if (errors.length > 0) fail(`console errors:\n${errors.join("\n")}`);
  console.log("e2e SRL GT: OK (no console errors)");
} catch (err) {
  console.error(`e2e SRL GT FAILED: ${err.message}`);
  process.exitCode = 1;
} finally {
  await browser?.close();
  server.stop();
}
