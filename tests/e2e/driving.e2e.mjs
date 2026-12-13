// End-to-end check of braking in a slide (prompt 16, part A) on the e2e build of the
// client: the player's car is put into a 40° slide at speed with the brake held. It must
// stop without reversing, the drawn wheels must never turn backwards, and the brake lights
// must be on. Saves a screenshot of the slide at deviceScaleFactor 2. Run from the repo root
// with `pnpm e2e` (after race-flow.e2e.mjs, which builds the client).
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
/** Speed the autopilot reaches before the slide starts, m/s. */
const SLIDE_FROM = 30;
/** The slide: degrees between the nose and the direction of travel. */
const SLIDE_ANGLE = 40;
/** Speed along the nose that counts as driving backwards, m/s (a spin's rotation alone gives a little). */
const BACKWARDS = -2;
/** Seconds the reverse needs the brake held at a stop (shared REVERSE_DELAY). */
const REVERSE_DELAY = 0.25;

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
  await page.locator('[data-screen="start"]').waitFor({ state: "visible", timeout: 60_000 });
  await page.evaluate(() => localStorage.clear());
  await page.click('[data-option="series"] [data-value="stock"]');
  await page.click('[data-option="track"] [data-value="proving-oval"]');
  await page.locator('[data-option="opponents"] button').first().click();
  await page.locator('[data-option="laps"] button').first().click();
  await page.click('[data-action="start"]');
  await page.locator('[data-screen="start"]').waitFor({ state: "hidden" });
  await page.waitForFunction(() => window.__gameE2E.view().phase !== "countdown", null, {
    timeout: 30_000,
  });

  // Up to speed with the autopilot, then a slide with the brake held and the wheel straight.
  await page.evaluate(() => window.__gameE2E.setAutopilot(true));
  await page.waitForFunction((v) => (window.__gameE2E.playerCar()?.speed ?? 0) > v, SLIDE_FROM, {
    timeout: 30_000,
  });
  const start = await page.evaluate(
    ([speed, angle]) => {
      const e2e = window.__gameE2E;
      e2e.setManualInput({ steer: 0, throttle: 0, brake: 1 });
      e2e.slidePlayer(speed, angle);
      return e2e.playerCar();
    },
    [SLIDE_FROM, SLIDE_ANGLE],
  );
  // The world direction of travel at the start: braking must never turn it backwards.
  const startDir = Math.atan2(start.vy, start.vx);

  let shot = false;
  let reversed = false;
  let stoppedAt;
  let lockedSamples = 0;
  let lightsOff = 0;
  let samples = 0;
  const begin = Date.now();
  for (;;) {
    await page.waitForTimeout(40);
    const { car, wheels } = await page.evaluate(() => ({
      car: window.__gameE2E.playerCar(),
      wheels: window.__gameE2E.playerWheels(),
    }));
    const elapsed = (Date.now() - begin) / 1000;
    samples++;
    const along = car.vx * Math.cos(startDir) + car.vy * Math.sin(startDir);
    // Until the car has stopped (after that, holding the brake for REVERSE_DELAY reverses).
    if (stoppedAt === undefined && car.speed < BACKWARDS)
      fail(`the car drives backwards in the slide: ${car.speed.toFixed(2)} m/s along the nose`);
    if (stoppedAt === undefined && along < -0.1)
      fail(`braking turned the car's travel backwards: ${along.toFixed(2)} m/s`);
    if (stoppedAt !== undefined && car.speed < -0.1) reversed = true;
    // Wheels (tread speeds as drawn): never turn backwards while the car rolls forward.
    if (car.speed > 0.5) {
      if (wheels.front < 0 || wheels.rear < 0)
        fail(`a wheel turns backwards while braking in the slide (${JSON.stringify(wheels)})`);
      if (!wheels.braking) lightsOff++;
      if (car.wheelSlip.front < -0.4) lockedSamples++;
    }
    if (!shot && elapsed > 0.3) {
      // Freeze the clock and look at the car from its front quarter.
      shot = true;
      await page.evaluate(() => window.__gameE2E.setTimeScale(0));
      const p = await page.evaluate(() => window.__gameE2E.player());
      const fwd = [Math.cos(p.heading), -Math.sin(p.heading)];
      const left = [-Math.sin(p.heading), -Math.cos(p.heading)];
      const at = (f, l, up) => [
        p.x + fwd[0] * f + left[0] * l,
        p.y + up,
        p.z + fwd[1] * f + left[1] * l,
      ];
      await page.addStyleTag({
        content: ".hud, .race-hud, .debug-hud { display: none !important; }",
      });
      await page.evaluate((c) => window.__gameE2E.setCamera(c), {
        position: at(-4.5, 4.2, 1.6),
        target: at(0.4, 0, 0.5),
      });
      await page.waitForTimeout(600);
      await page.screenshot({ path: join(outDir, "brake-in-slide.png") });
      await page.evaluate(() => {
        window.__gameE2E.setCamera(null);
        window.__gameE2E.setTimeScale(1);
      });
    }
    const moving = Math.hypot(car.speed, car.lateralSpeed) > 0.5;
    if (!moving && stoppedAt === undefined) stoppedAt = elapsed;
    if (stoppedAt === undefined && moving && car.reverseHold >= REVERSE_DELAY)
      fail("reverse engaged while the car was still moving");
    if (stoppedAt !== undefined && elapsed > stoppedAt + 1.5) break;
    if (elapsed > 12) fail("the car did not stop within 12 s of braking in the slide");
  }
  if (!reversed) fail("holding the brake at a stop did not engage reverse");
  if (lightsOff > 1) fail(`brake lights off in ${lightsOff} of ${samples} samples while braking`);
  if (lockedSamples === 0) fail("the front wheels never showed the lock under full brake");
  if (errors.length > 0) fail(`console errors:\n${errors.join("\n")}`);
  console.log(
    `brake in a slide: ${SLIDE_ANGLE}° at ${SLIDE_FROM} m/s, stopped after ${stoppedAt.toFixed(1)} s ` +
      `without reversing; wheels never turned backwards; front lock shown in ${lockedSamples} samples; ` +
      `reverse engaged once the brake was held at the stop`,
  );
  console.log("  brake-in-slide.png");
} finally {
  await browser?.close();
  try {
    process.kill(-server.pid);
  } catch {}
}
