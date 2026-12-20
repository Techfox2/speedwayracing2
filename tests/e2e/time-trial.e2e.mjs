// End-to-end checks for the time trial (prompt 21 part D), on the e2e build of the client.
// Run from the repo root as part of `pnpm e2e`, or alone after
// `pnpm --filter @game/client build:e2e`:
//   node tests/e2e/time-trial.e2e.mjs [--shots]
// --shots saves the review screenshots at device scale factor 2 to e2e/output/time-trial/.
//
// On Proving Oval in SRL Stock the autopilot drives a time-trial lap alone (no AI): the lap
// is saved as the personal best with its ghost, the HUD says so, the results show the lap
// and the personal-best XP, and the track card shows the PB. Race again restarts the time
// trial with the ghost loaded; with the player held on the line the translucent ghost drives
// away. A ghost saved with other physics is marked outdated and not drawn.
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
const outDir = join(here, "output", "time-trial");
mkdirSync(outDir, { recursive: true });
const SHOTS = process.argv.includes("--shots");
const PORT = 4173;
const URL = `http://localhost:${PORT}/`;
const TIME_SCALE = 4;
const ID = "proving-oval.stock";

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

async function newPage(browser, storage = {}) {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: SHOTS ? 2 : 1,
  });
  // Wednesday 2026-12-16: the day's challenges include "Set a time-trial personal best".
  await page.clock.setFixedTime(new Date("2026-12-16T12:00:00"));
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

const view = (page) => page.evaluate(() => window.__gameE2E.view());

async function chooseOval(page) {
  await page.click('[data-option="series"] [data-value="stock"]');
  await page.click('[data-option="track"] [data-value="proving-oval"]');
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

  {
    const { page, errors } = await newPage(browser);
    await chooseOval(page);
    const mode = page.locator('[data-screen="start"] [data-action="time-trial"]');
    if (!(await mode.isVisible())) fail("no Time trial button beside Quick race");
    const pb = page.locator(
      '[data-option="track"] [data-value="proving-oval"] [data-field="track-pb"]',
    );
    if (await pb.isVisible()) fail("a personal best shows before any time trial");
    await page.evaluate((scale) => {
      window.__gameE2E.setAutopilot(true);
      window.__gameE2E.setTimeScale(scale);
    }, TIME_SCALE);
    await mode.click();
    await page.waitForFunction(() => window.__gameE2E.view().screen === "race");
    let v = await view(page);
    if (v.cars !== 1) fail(`a time trial has ${v.cars} cars, not 1`);
    if (v.timeTrial?.ghost !== "none")
      fail(`the first time trial has a ghost: ${v.timeTrial?.ghost}`);
    if (
      !(await page.locator('[data-field="position"]').first().textContent())?.includes("Time trial")
    )
      fail("the HUD does not say Time trial");
    passed("a time trial starts alone on the track (1 car), with no ghost yet");

    await page.waitForFunction(
      () => (window.__gameE2E.view().timeTrial?.laps.length ?? 0) >= 1,
      null,
      {
        timeout: 180_000,
      },
    );
    v = await view(page);
    const lap = v.timeTrial.laps[0];
    if (!lap.valid) fail("the autopilot's lap was not counted");
    const message = page.locator('[data-field="tt-message"]');
    await message.waitFor({ state: "visible", timeout: 5000 });
    if ((await message.textContent()) !== "New personal best")
      fail(`the HUD says "${await message.textContent()}" after the first lap`);
    const saved = await page.evaluate((id) => {
      const profile = JSON.parse(localStorage.getItem("profile") ?? "{}");
      return { best: profile.timeTrial?.bests?.[id], ghost: localStorage.getItem(`ghost.${id}`) };
    }, ID);
    if (!saved.best || saved.best.steps / 60 !== lap.seconds)
      fail(`the personal best is not saved: ${JSON.stringify(saved.best)}`);
    if (!saved.ghost) fail("the ghost is not saved");
    passed(
      `lap 1 (${lap.seconds.toFixed(3)} s) is saved as the personal best with its ghost (${saved.ghost.length} bytes)`,
    );
    // The ghost now runs with the next lap.
    if ((await view(page)).timeTrial?.ghost !== "shown")
      fail("the new best is not used as the ghost");

    // End the session from the pause menu: the results.
    await page.keyboard.press("Escape");
    await page.locator('[data-screen="pause"] [data-action="endSession"]').click();
    const results = page.locator('[data-screen="results"]');
    await results.waitFor({ state: "visible" });
    const heading = await results.locator('[data-field="heading"]').textContent();
    if (!heading?.startsWith("Time trial")) fail(`the results heading is "${heading}"`);
    const lines = await results
      .locator(".xp-line")
      .evaluateAll((items) =>
        items.map((li) => ({ source: li.dataset.source, text: li.textContent })),
      );
    if (!lines.some((l) => l.source === "personalBest"))
      fail(`no personal-best XP on the results: ${JSON.stringify(lines)}`);
    if (!lines.some((l) => l.source === "dailyChallenge"))
      fail(`the time-trial challenge is not paid: ${JSON.stringify(lines)}`);
    passed(`the results: "${heading}", ${lines.map((l) => l.text).join(" · ")}`);
    await page.waitForTimeout(1200);
    const banner = page.locator('[data-screen="level-up"]');
    if (
      await banner.waitFor({ state: "visible", timeout: 3000 }).then(
        () => true,
        () => false,
      )
    ) {
      await page.keyboard.press("Enter");
      await banner.waitFor({ state: "hidden", timeout: 2000 });
    }
    await shot(page, "results-time-trial");

    // Race again: the time trial restarts with the ghost; the player waits on the line.
    await page.evaluate(() => window.__gameE2E.setAutopilot(false));
    await results.locator('[data-action="again"]').click();
    await page.waitForFunction(() => window.__gameE2E.view().screen === "race");
    v = await view(page);
    if (v.timeTrial?.ghost !== "shown")
      fail(`after a restart the ghost is "${v.timeTrial?.ghost}"`);
    if (Math.abs(v.timeTrial.ghostSeconds - lap.seconds) > 1e-9)
      fail(`the ghost's lap is ${v.timeTrial.ghostSeconds} s, the best ${lap.seconds} s`);
    await page.waitForFunction(() => window.__gameE2E.view().phase === "racing", null, {
      timeout: 60_000,
    });
    await page.evaluate(() => window.__gameE2E.setTimeScale(1));
    await page.waitForFunction(
      () => window.__gameE2E.view().timeTrial?.ghostVisible === true,
      null,
      {
        timeout: 10_000,
      },
    );
    await page.waitForTimeout(1200);
    if (!(await view(page)).timeTrial?.ghostVisible) fail("the ghost is not drawn");
    if (!(await page.locator('[data-field="split"]').isVisible())) fail("no Ghost line on the HUD");
    if (await page.locator('[data-field="penalty"]').isVisible())
      fail("the HUD shows a Penalty line with no penalty");
    await shot(page, "time-trial-ghost");
    passed("after Race again the ghost of the best lap is loaded and drawn, driving away");

    // Back at the start screen: the track card shows the personal best.
    await page.keyboard.press("Escape");
    await page.locator('[data-screen="pause"] [data-action="endSession"]').click();
    await results.waitFor({ state: "visible" });
    await results.locator('[data-action="back"]').click();
    await page.locator('[data-screen="start"]').waitFor({ state: "visible" });
    await pb.waitFor({ state: "visible" });
    const pbText = await pb.textContent();
    if (!pbText?.startsWith("PB ")) fail(`the track card shows "${pbText}"`);
    passed(`the track card shows the personal best: ${pbText}`);
    await shot(page, "start-pb");
    if (errors.length > 0) fail(`page errors: ${errors.join(" | ")}`);
    await page.close();
  }

  // A ghost saved with other physics (its final hash no longer matches): outdated, not drawn.
  {
    const ghost = JSON.parse(
      await (async () => {
        const { page } = await newPage(browser);
        await chooseOval(page);
        await page.evaluate((scale) => {
          window.__gameE2E.setAutopilot(true);
          window.__gameE2E.setTimeScale(scale);
        }, TIME_SCALE);
        await page.click('[data-action="time-trial"]');
        await page.waitForFunction(
          () => (window.__gameE2E.view().timeTrial?.laps.length ?? 0) >= 1,
          null,
          { timeout: 180_000 },
        );
        const text = await page.evaluate((id) => localStorage.getItem(`ghost.${id}`), ID);
        await page.close();
        return text;
      })(),
    );
    const { page, errors } = await newPage(browser, {
      [`ghost.${ID}`]: JSON.stringify({ ...ghost, finalHash: "00000000" }),
    });
    await chooseOval(page);
    await page.click('[data-action="time-trial"]');
    await page.waitForFunction(() => window.__gameE2E.view().screen === "race");
    const v = await view(page);
    if (v.timeTrial?.ghost !== "outdated") fail(`a changed ghost is "${v.timeTrial?.ghost}"`);
    await page.waitForTimeout(500);
    if ((await view(page)).timeTrial?.ghostVisible) fail("an outdated ghost is drawn");
    const split = await page.locator('[data-field="split"]').textContent();
    if (split !== "Outdated") fail(`the HUD's ghost row says "${split}"`);
    passed("a ghost from other physics is marked outdated and not drawn");
    if (errors.length > 0) fail(`page errors: ${errors.join(" | ")}`);
    await page.close();
  }

  console.log("time-trial e2e: all checks passed");
} finally {
  await browser?.close();
  try {
    process.kill(-server.pid);
  } catch {}
}
