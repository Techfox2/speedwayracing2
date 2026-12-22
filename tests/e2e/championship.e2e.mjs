// End-to-end check of the championship (prompt 16 part C) on the e2e build of the client:
// a new SRL Stock season is started from the start screen, round 1 is raced to the flag with
// the autopilot, the round result shows the points, the season is saved, the page reloaded
// and the season continued at round 2. A finished season (made with the shared rules) shows
// the final standings. Every championship screen must fit 1280 × 720 and 800 × 600, and there
// must be no console errors. Saves screenshots at deviceScaleFactor 2: the calendar, the round
// result and the final standings. Run from the repo root with `pnpm e2e` (after
// race-flow.e2e.mjs, which builds the client).
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  CALENDARS,
  createSeason,
  recordRound,
  roundPoints,
  roundSetup,
  seasonKey,
  seasonStandings,
  serializeSeason,
} from "../../shared/dist/index.js";
import { openChampionship, openMenu, resultStage, setStepper, skipIntro } from "./menu.mjs";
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
/** Game clock multiplier, so the round runs faster than real time. */
const TIME_SCALE = 4;
const SIZES = [
  { width: 1280, height: 720 },
  { width: 800, height: 600 },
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

/** A finished season of `series`: every round recorded with a fixed, made-up order. */
function finishedSeason(series) {
  let season = createSeason(series, "medium", 1234);
  const rounds = CALENDARS[series].rounds.length;
  for (let r = 0; r < rounds; r++) {
    const setup = roundSetup(season);
    const n = setup.grid.length;
    // Rotate the finishing order each round so the standings are not the grid.
    const results = setup.grid.map((_, slot) => ({
      slot,
      position: ((slot * 5 + r * 3) % n) + 1,
      finished: true,
      bestLap: 30 + ((slot * 7 + r) % n) * 0.1,
      bestLapAt: 60,
    }));
    season = recordRound(season, setup, results);
  }
  return season;
}

const server = startServer();
let browser;
try {
  await waitForServer(URL);
  browser = await chromium.launch({
    args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  });
  const page = await browser.newPage({ viewport: SIZES[0], deviceScaleFactor: 2 });
  const errors = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  page.on("pageerror", (err) => errors.push(String(err)));
  const open = async () => {
    await page.goto(URL);
    await openMenu(page);
  };
  const champ = page.locator('[data-screen="championship"]');
  /** A block of the page fits the window's width; too tall for it, it scrolls with a sign. */
  const checkFit = async (what, block) => {
    for (const size of SIZES) {
      await page.setViewportSize(size);
      await page.waitForTimeout(100);
      const box = await block.boundingBox();
      if (!box) fail(`${what}: not shown`);
      const signed = await block.evaluate(
        (el) =>
          el.scrollHeight <= el.clientHeight + 1 ||
          el.nextElementSibling?.className === "scroll-sign",
      );
      if (!signed || box.x < 0 || box.x + box.width > size.width + 1)
        fail(`${what}: ${JSON.stringify(box)} does not fit ${size.width}×${size.height}`);
    }
    await page.setViewportSize(SIZES[0]);
    await page.waitForTimeout(100);
  };

  // A new SRL Stock season from the main menu (Easy AI).
  await open();
  await page.evaluate(() => localStorage.clear());
  await open();
  await openChampionship(page, "stock");
  await setStepper(page, "difficulty", "easy");
  await page.click('[data-action="start-season"]');
  const status = await champ.locator('[data-field="status"]').textContent();
  if (!/Round 1 of 5/.test(status ?? "")) fail(`new season status: "${status}"`);
  const rounds = await champ.locator('[data-field="calendar"] .round').count();
  if (rounds !== 5) fail(`calendar has ${rounds} rounds`);
  await checkFit("calendar", champ.locator('[data-field="calendar"]'));
  await page.screenshot({ path: join(outDir, "championship-calendar.png") });
  await page.click('[data-action="standings"]');
  const rows = await champ.locator('[data-field="standings"] tbody tr').count();
  if (rows !== 12) fail(`standings have ${rows} rows`);
  await checkFit("standings", champ.locator(".panel"));
  await page.keyboard.press("Escape");
  console.log("championship: SRL Stock season started (Easy), calendar of 5 rounds, 12 drivers");

  // Round 1, the autopilot to the flag.
  await page.evaluate((scale) => {
    window.__gameE2E.setAutopilot(true);
    window.__gameE2E.setTimeScale(scale);
  }, TIME_SCALE);
  await page.click('[data-action="race-round"]');
  await skipIntro(page);
  const raced = await page.evaluate(() => window.__gameE2E.view());
  const first = CALENDARS.stock.rounds[0];
  if (raced.trackId !== first.trackId || raced.laps !== first.laps || raced.cars !== 12)
    fail(`round 1: ${raced.trackId}, ${raced.laps} laps, ${raced.cars} cars`);
  // Fixed overhead camera: the round runs faster without drawing the chase view's venue.
  await page.evaluate(() =>
    window.__gameE2E.setCamera({ position: [0, 400, 0], target: [0, 800, 1] }),
  );
  console.log(`round 1: ${raced.trackId}, ${raced.laps} laps, racing`);
  try {
    await page.locator('[data-screen="results"]').waitFor({ state: "visible", timeout: 900_000 });
  } catch (err) {
    const state = await page.evaluate(() => window.__gameE2E.view());
    fail(`no round result: ${JSON.stringify(state)}\n${err.message}`);
  }
  await page.evaluate(() => window.__gameE2E.setCamera(null));
  const saved = await page.evaluate((key) => localStorage.getItem(key), seasonKey("stock"));
  const season = JSON.parse(saved ?? "null") ?? fail("no saved season after round 1");
  if (season.results.length !== 1) fail(`saved season has ${season.results.length} rounds`);
  const entries = season.results[0].entries;
  if (entries.length !== 12) fail(`round 1 has ${entries.length} entries`);
  const positions = entries.map((e) => e.position).sort((a, b) => a - b);
  if (positions.join() !== "1,2,3,4,5,6,7,8,9,10,11,12") fail(`round 1 positions ${positions}`);
  // The points shown add up to the standings the shared rules give.
  const results = page.locator('[data-screen="results"]');
  await resultStage(page, "points");
  const points = roundPoints(season.results[0], season.fastestLapRule);
  const standings = seasonStandings(season);
  for (const row of standings) {
    if (row.points !== points.get(row.entrant)) fail(`${row.entrant}: ${row.points} points`);
    const shown = await results
      .locator(`[data-field="standings"] tr[data-entrant="${row.entrant}"] .pts`)
      .textContent();
    if (!(shown ?? "").startsWith(String(row.points))) fail(`${row.entrant} shows "${shown}"`);
  }
  const mine = entries.find((e) => e.entrant === "player");
  const roundStatus = await results.locator('[data-field="heading"]').textContent();
  const gained = await results.locator('[data-field="round-points"]').textContent();
  if (!gained?.startsWith(`+${points.get("player")} `)) fail(`the points gained: "${gained}"`);
  await checkFit("round result", results.locator(".pane-points .order-box"));
  await page.screenshot({ path: join(outDir, "championship-round-result.png") });
  console.log(
    `round 1 result: ${roundStatus}; leader ${standings[0].entrant} ${standings[0].points} pts`,
  );
  // The e2e autopilot keeps to the inside lane and does not slow for worn tyres, so over 20
  // laps it may finish last or be classified DNF; either way the round must be recorded and
  // the result must say which.
  if (!mine) fail("no player entry in round 1");
  const expect = mine.finished ? /You finished \d+(st|nd|rd|th)/ : /Did not finish DNF/;
  if (!expect.test(roundStatus ?? ""))
    fail(`round status "${roundStatus}" for ${JSON.stringify(mine)}`);

  // The last stage goes on to the season, with the round done and its winner on the poster.
  await resultStage(page, "last");
  await page.click('[data-screen="results"] [data-action="season"]');
  await champ.waitFor({ state: "visible" });
  const winner = await champ.locator('.round[data-state="done"] [data-field="winner"]').count();
  if (winner !== 1) fail(`${winner} posters show a winner after round 1`);

  // Reload: the season is still there and continues at round 2.
  await page.evaluate(() => {
    window.__gameE2E.setAutopilot(false);
    window.__gameE2E.setTimeScale(1);
  });
  await open();
  await openChampionship(page, "stock");
  const resumed = await champ.locator('[data-field="status"]').textContent();
  if (!/Round 2 of 5/.test(resumed ?? "")) fail(`after a reload: "${resumed}"`);
  const done = await champ.locator('[data-field="calendar"] .round[data-state="done"]').count();
  if (done !== 1) fail(`after a reload: ${done} rounds done`);
  await page.click('[data-action="race-round"]');
  await skipIntro(page);
  const second = await page.evaluate(() => window.__gameE2E.view());
  const next = CALENDARS.stock.rounds[1];
  if (second.trackId !== next.trackId || second.laps !== next.laps)
    fail(`round 2: ${second.trackId}, ${second.laps} laps`);
  console.log(`after a reload: continued at round 2 (${second.trackId}, ${second.laps} laps)`);

  // Starting over asks first; keeping the season keeps it.
  await open();
  await openChampionship(page, "stock");
  await page.click('[data-action="new-season"]');
  const ask = await champ.locator('[data-field="confirm"]').textContent();
  if (!/1 of 5 rounds raced/.test(ask ?? "")) fail(`new-season confirmation: "${ask}"`);
  await page.click('[data-action="keep"]');
  const kept = await champ.locator('[data-field="status"]').textContent();
  if (!/Round 2 of 5/.test(kept ?? "")) fail(`after keeping: "${kept}"`);
  console.log("new season: asks first; keeping it kept round 2");

  // A finished SRL Open season: the final standings.
  const final = finishedSeason("open");
  await page.evaluate(
    ([key, value]) => localStorage.setItem(key, value),
    [seasonKey("open"), serializeSeason(final)],
  );
  await open();
  await openChampionship(page, "open");
  await page.click('[data-action="final"]');
  const heading = await champ.locator('[data-field="heading"]').textContent();
  const champion = seasonStandings(final)[0];
  if (!heading?.includes("Champion") && !heading?.includes("champion"))
    fail(`final heading: "${heading}"`);
  const summary = await champ.locator('[data-field="season-summary"]').textContent();
  if (!summary) fail("no season summary");
  await checkFit("final standings", champ.locator(".panel"));
  await page.screenshot({ path: join(outDir, "championship-final.png") });
  console.log(`final standings: "${heading}" (${champion.entrant}, ${champion.points} pts)`);

  if (errors.length > 0) fail(`console errors:\n${errors.join("\n")}`);
  console.log("e2e championship: OK (no console errors)");
} catch (err) {
  console.error(`e2e championship FAILED: ${err.message}`);
  process.exitCode = 1;
} finally {
  await browser?.close();
  server.stop();
}
