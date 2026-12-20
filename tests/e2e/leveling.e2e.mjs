// End-to-end checks for leveling (prompt 21), on the e2e build of the client. Run from the
// repo root as part of `pnpm e2e`, or alone after `pnpm --filter @game/client build:e2e`:
//   node tests/e2e/leveling.e2e.mjs [--shots]
// --shots saves the review screenshots at device scale factor 2 to e2e/output/leveling/.
//
// Part A: the start screen shows the player card (level, bar); a profile saved just short of
// level 2 levels up after a quick race driven by the autopilot: the results show the XP
// breakdown (every line, the total, the bar), the level-up banner shows and closes on Enter,
// the profile is saved (stats, XP) and the player card shows level 2. A damaged main save
// falls back to its backup copy.
//
// Part B: at level 12 the garage changes the stock car's paint (Teal), pattern and number
// style and the player's name; the profile keeps them; the start screen's card shows the
// name; in a quick race the player's car wears the Teal paint with its yellow 00 plate, no
// AI car is teal, and the results name the player.
//
// Part C: on a fixed date (Thursday 2026-12-17) the Challenges panel lists that day's and
// week's challenges; a quick race in SRL Stock pays "Finish a race in SRL Stock" on the
// results, the start screen's button counts it, the panel ticks it off and the profile keeps
// it paid.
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
const outDir = join(here, "output", "leveling");
mkdirSync(outDir, { recursive: true });
const SHOTS = process.argv.includes("--shots");
const PORT = 4173;
const URL = `http://localhost:${PORT}/`;
const TIME_SCALE = 4;

function fail(message) {
  throw new Error(message);
}

function passed(message) {
  console.log(`✓ ${message}`);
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

/** A profile just short of level 2 (950 of 1000 XP). */
const NEAR_LEVEL_2 = {
  version: 1,
  xp: 950,
  prestige: 0,
  lifetimeXp: 950,
  stats: {
    races: 3,
    wins: 0,
    podiums: 1,
    laps: 9,
    distance: 20000,
    seconds: 240,
    bySeries: {},
  },
  daily: { day: "", shortRaceXp: 0, firstWinDays: [] },
};

async function newPage(browser, storage = {}, { time } = {}) {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: SHOTS ? 2 : 1,
  });
  // A fixed date (the clock for Date only; the game's timers run on): the day's challenges.
  if (time) await page.clock.setFixedTime(new Date(time));
  const errors = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  page.on("pageerror", (err) => errors.push(String(err)));
  await page.addInitScript((values) => {
    if (sessionStorage.getItem("__seeded")) return;
    sessionStorage.setItem("__seeded", "1");
    for (const [key, value] of Object.entries(values)) localStorage.setItem(key, value);
  }, storage);
  await page.goto(URL);
  await page.waitForFunction(() => window.__gameE2E !== undefined);
  await page.locator('[data-screen="start"]').waitFor({ state: "visible" });
  return { page, errors };
}

async function shot(page, name) {
  if (SHOTS) await page.screenshot({ path: join(outDir, `${name}.png`) });
}

/** Drives a quick race with the autopilot (Proving Oval, shortest race) to the results. */
async function quickRace(page) {
  await page.click('[data-option="series"] [data-value="stock"]');
  await page.click('[data-option="track"] [data-value="proving-oval"]');
  await page.click('[data-option="laps"] [data-value="3"]');
  await page.click('[data-option="opponents"] [data-value="5"]');
  await page.evaluate((scale) => {
    window.__gameE2E.setAutopilot(true);
    window.__gameE2E.setTimeScale(scale);
  }, TIME_SCALE);
  await page.click('[data-action="start"]');
  await page.locator('[data-screen="results"]').waitFor({ state: "visible", timeout: 180_000 });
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

  // --- Part A: XP and levels ---------------------------------------------------------
  {
    // A fixed date whose daily challenges this race cannot complete (part C), so the race
    // alone takes the profile to level 2.
    const { page, errors } = await newPage(
      browser,
      { profile: JSON.stringify(NEAR_LEVEL_2) },
      { time: "2026-12-24T12:00:00" },
    );
    const card = page.locator('[data-screen="start"] [data-field="player-card"]');
    if (!(await card.isVisible())) fail("no player card on the start screen");
    if ((await card.locator('[data-field="level"]').textContent()) !== "1")
      fail("the player card should show level 1");
    await shot(page, "start-player-card");
    passed("the start screen shows the player card at level 1");

    await quickRace(page);
    const xp = page.locator('[data-screen="results"] [data-field="xp"]');
    await xp.waitFor({ state: "visible" });
    const lines = await xp.locator(".xp-line").evaluateAll((items) =>
      items.map((li) => ({
        source: li.dataset.source,
        text: li.textContent,
      })),
    );
    if (!lines.some((l) => l.source === "finish"))
      fail(`no finishing XP: ${JSON.stringify(lines)}`);
    const total = await xp.locator('[data-field="xp-total"]').textContent();
    passed(`the results show the XP breakdown: ${lines.map((l) => l.text).join(" · ")} = ${total}`);

    const banner = page.locator('[data-screen="level-up"]');
    await banner.waitFor({ state: "visible", timeout: 5000 });
    if ((await banner.locator(".level-up-number").textContent()) !== "2")
      fail("the level-up banner should show level 2");
    await shot(page, "level-up");
    await page.keyboard.press("Enter");
    await banner.waitFor({ state: "hidden", timeout: 2000 });
    if (!(await page.locator('[data-screen="results"]').isVisible()))
      fail("skipping the banner should leave the results showing");
    await page.waitForTimeout(1200);
    await shot(page, "results-xp");
    passed("the level-up banner shows level 2 and Enter skips it (the results stay)");

    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("profile")));
    if (saved.stats.races !== 4) fail(`the race was not counted: ${saved.stats.races}`);
    if (!(saved.xp > 1000)) fail(`the XP was not saved: ${saved.xp}`);
    if (saved.stats.bySeries.stock.races !== 1) fail("the SRL Stock stats were not counted");
    passed(`the profile is saved: ${saved.xp} XP, ${saved.stats.races} races`);

    await page.click('[data-screen="results"] [data-action="back"]');
    await page.locator('[data-screen="start"]').waitFor({ state: "visible" });
    if ((await card.locator('[data-field="level"]').textContent()) !== "2")
      fail("the player card should show level 2 after the race");
    passed("the player card shows level 2 back on the start screen");
    if (errors.length > 0) fail(`page errors: ${errors.join(" | ")}`);
    await page.close();
  }

  // A damaged save falls back to the backup copy.
  {
    const { page, errors } = await newPage(browser, {
      profile: "{broken",
      "profile.backup": JSON.stringify({ ...NEAR_LEVEL_2, xp: 1500, lifetimeXp: 1500 }),
    });
    const level = await page
      .locator('[data-screen="start"] [data-field="player-card"] [data-field="level"]')
      .textContent();
    if (level !== "2") fail(`a damaged save should fall back to the backup (level 2): ${level}`);
    passed("a damaged main save falls back to its backup copy");
    if (errors.length > 0) fail(`page errors: ${errors.join(" | ")}`);
    await page.close();
  }

  // --- Part B: the garage --------------------------------------------------------------
  {
    // Level 12: 1,000 + 1,150 + … + 2,500 XP.
    let xp = 0;
    for (let level = 1; level < 12; level++) xp += 1000 + 150 * (level - 1);
    const { page, errors } = await newPage(browser, {
      profile: JSON.stringify({ ...NEAR_LEVEL_2, xp, lifetimeXp: xp }),
    });
    await page.click('[data-option="series"] [data-value="stock"]');
    await page.click('[data-screen="start"] [data-action="garage"]');
    const garage = page.locator('[data-screen="garage"]');
    await garage.waitFor({ state: "visible" });
    await page.evaluate(() => window.__gameE2E.holdShowcase(-0.6));
    const value = (row) => garage.locator(`[data-row="${row}"] .garage-value`);
    if ((await value("slot").getAttribute("data-value")) !== "stock")
      fail("the garage should open on the SRL Stock car");
    if ((await value("paint").getAttribute("data-value")) !== "academy")
      fail("the paint should start as Academy yellow");
    await garage.locator('[data-row="paint"] [data-action="next"]').click();
    if ((await value("paint").getAttribute("data-value")) !== "teal") fail("Teal paint not shown");
    await garage.locator('[data-row="pattern"] [data-action="next"]').click();
    await garage.locator('[data-row="number"] [data-action="next"]').click();
    // A locked item can be looked at but is not worn: Periwinkle is level 7, Pink 10, Ink 15.
    for (let i = 0; i < 3; i++)
      await garage.locator('[data-row="paint"] [data-action="next"]').click();
    if ((await value("paint").getAttribute("data-value")) !== "ink") fail("Ink paint not shown");
    if (!(await value("paint").evaluate((n) => n.classList.contains("locked"))))
      fail("Ink (level 15) should show as locked at level 12");
    for (let i = 0; i < 3; i++)
      await garage.locator('[data-row="paint"] [data-action="prev"]').click();
    await garage.locator('[data-field="name-input"]').fill("Kit Rowan");
    await garage.locator('[data-field="name-input"]').press("Enter");
    await page.waitForTimeout(400);
    await shot(page, "garage-custom-paint");
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("profile")));
    const stock = saved.garage?.stock;
    if (stock?.paint !== "teal" || stock?.pattern !== "twin" || stock?.number !== "block")
      fail(`the garage was not saved: ${JSON.stringify(saved.garage)}`);
    if (saved.card?.name !== "Kit Rowan")
      fail(`the name was not saved: ${JSON.stringify(saved.card)}`);
    passed("the garage puts Teal paint, Twin stripes and the Block number on, and saves the name");

    await garage.locator('[data-action="back"]').click();
    await page.locator('[data-screen="start"]').waitFor({ state: "visible" });
    const name = await page
      .locator('[data-screen="start"] [data-field="player-name"]')
      .textContent();
    if (name !== "Kit Rowan") fail(`the player card should show the name: ${name}`);
    passed("the player card shows the new name");

    await page.click('[data-option="track"] [data-value="proving-oval"]');
    await page.click('[data-option="laps"] [data-value="3"]');
    await page.click('[data-option="opponents"] [data-value="11"]');
    await page.click('[data-action="start"]');
    await page.waitForFunction(() => window.__gameE2E.view().screen === "race");
    const looks = await page.evaluate(() => {
      const view = window.__gameE2E.view();
      return window.__gameE2E
        .carLooks()
        .map((look, i) => ({ ...look, player: i === view.playerIndex }));
    });
    const me = looks.find((l) => l.player);
    const TEAL = 0x5cc2b0;
    if (me?.main !== TEAL || !me.plate)
      fail(`the player's car is not teal with its plate: ${JSON.stringify(me)}`);
    const twins = looks.filter((l) => !l.player && (l.main === TEAL || l.plate));
    if (twins.length > 0) fail(`an AI car wears the player's look: ${JSON.stringify(twins)}`);
    await page.waitForTimeout(1500);
    await shot(page, "race-custom-paint");
    passed(
      `in the race the player's car is teal with the 00 plate; no AI car of ${looks.length - 1} is teal`,
    );

    await page.evaluate((scale) => {
      window.__gameE2E.setAutopilot(true);
      window.__gameE2E.setTimeScale(scale);
    }, TIME_SCALE);
    await page.locator('[data-screen="results"]').waitFor({ state: "visible", timeout: 240_000 });
    const label = await page.locator('[data-screen="results"] tr.player td.car').textContent();
    if (!label?.includes("Kit Rowan")) fail(`the results should name the player: ${label}`);
    passed("the results name the player");
    if (errors.length > 0) fail(`page errors: ${errors.join(" | ")}`);
    await page.close();
  }

  // --- Part C: challenges -------------------------------------------------------------
  {
    // Saturday 19 December 2026: the dailies are Finish 3 races, Lead a lap and Finish a race
    // in SRL Stock; the week's are 30 overtakes, 5 clean races and 5 podiums (shared rules).
    const { page, errors } = await newPage(browser, {}, { time: "2026-12-17T12:00:00" });
    const button = page.locator('[data-screen="start"] [data-action="challenges"]');
    if ((await button.textContent()) !== "Challenges 0/6")
      fail(`the Challenges button shows "${await button.textContent()}"`);
    await button.click();
    const panel = page.locator('[data-screen="challenges"]');
    await panel.waitFor({ state: "visible" });
    const ids = await panel
      .locator("[data-challenge]")
      .evaluateAll((items) => items.map((li) => li.dataset.challenge));
    const expected = [
      "d-two-tyre",
      "d-lead-lap",
      "d-stock",
      "w-overtakes-30",
      "w-clean-5",
      "w-tt-pbs-3",
    ];
    if (ids.join() !== expected.join()) fail(`the day's challenges are ${ids.join(", ")}`);
    passed(`the Challenges panel lists today's and this week's: ${ids.join(", ")}`);
    await page.keyboard.press("Escape");
    await panel.waitFor({ state: "hidden" });

    await quickRace(page);
    const xp = page.locator('[data-screen="results"] [data-field="xp"]');
    await xp.waitFor({ state: "visible" });
    const lines = await xp
      .locator(".xp-line")
      .evaluateAll((items) =>
        items.map((li) => ({ source: li.dataset.source, text: li.textContent })),
      );
    const stock = lines.find((l) => l.source === "dailyChallenge" && l.text.includes("SRL Stock"));
    if (!stock) fail(`the results should pay the SRL Stock challenge: ${JSON.stringify(lines)}`);
    passed(`the results pay the challenge: ${stock.text}`);
    await page.waitForTimeout(1200);
    await shot(page, "results-challenge");
    // The level-up banner (a first race at Easy reaches level 2 with the challenge) is skipped.
    const banner = page.locator('[data-screen="level-up"]');
    if (
      await banner.waitFor({ state: "visible", timeout: 5000 }).then(
        () => true,
        () => false,
      )
    ) {
      await page.keyboard.press("Enter");
      await banner.waitFor({ state: "hidden", timeout: 2000 });
    }
    await page.click('[data-screen="results"] [data-action="back"]');
    await page.locator('[data-screen="start"]').waitFor({ state: "visible" });
    const count = await button.textContent();
    if (!/^Challenges [1-6]\/6$/.test(count ?? ""))
      fail(`the button shows "${count}" after the race`);
    await shot(page, "start-challenges");
    await button.click();
    await panel.waitFor({ state: "visible" });
    if (!(await panel.locator('[data-challenge="d-stock"].done').isVisible()))
      fail("the SRL Stock challenge is not ticked off");
    await shot(page, "challenges-panel");
    passed(`back on the start screen: "${count}", SRL Stock ticked off`);
    await page.keyboard.press("Escape");
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("profile")));
    if (!saved.challenges.awarded.includes("daily:2026-12-17:d-stock"))
      fail(`the paid challenge is not saved: ${JSON.stringify(saved.challenges)}`);
    passed("the paid challenge is saved in the profile (never paid again)");
    if (errors.length > 0) fail(`page errors: ${errors.join(" | ")}`);
    await page.close();
  }

  console.log("leveling e2e: all checks passed");
} finally {
  await browser?.close();
  try {
    process.kill(-server.pid);
  } catch {}
}
