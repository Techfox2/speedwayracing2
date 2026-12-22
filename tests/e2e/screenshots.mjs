// Fixed-camera screenshots of the cars, track and venue, plus the start screen, the race
// HUD in a turn and the results, for comparing art passes.
// Needs an e2e build of the client first (it uses the test hooks in client/src/e2e/):
//   pnpm --filter @game/client build:e2e
//   node tests/e2e/screenshots.mjs [--track <id>] [--quality low|high] [--out <folder>]
//                                  [--series stock|open]
//                                  [--root <repo>] [--no-results]
// Pictures go to tests/e2e/output/shots/<track>/<quality>/ by default (git-ignored). The
// cameras are placed from the track's own size, so every track gets the same set of views.
// Uses the Playwright library already installed on the machine (ADR 0006).
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require("playwright"));
} catch {
  console.error("Playwright is not installed on this machine; see tests/README.md.");
  process.exit(1);
}

const here = dirname(fileURLToPath(import.meta.url));
const { values: args } = parseArgs({
  options: {
    track: { type: "string", default: "proving-oval" },
    series: { type: "string", default: "stock" },
    quality: { type: "string" },
    out: { type: "string" },
    root: { type: "string", default: join(here, "..", "..") },
    "no-results": { type: "boolean", default: false },
  },
});
const root = resolve(args.root);
const outDir = resolve(
  args.out ??
    join(
      here,
      "output",
      "shots",
      args.series === "stock" ? args.track : `${args.series}-${args.track}`,
      args.quality ?? "default",
    ),
);
mkdirSync(outDir, { recursive: true });
const PORT = Number(process.env.E2E_PORT ?? 4173);
const URL = `http://localhost:${PORT}/`;
/** 11 opponents: a full 12-car grid. */
const OPPONENTS = 11;
/** The chase shot is taken this far through turn 1 (share of the turn). */
const TURN_SHOT_FROM = 0.3;
const TURN_SHOT_TO = 0.6;

/** Cameras around the player's car, from its world position and heading. */
function relativeCameras(p) {
  const fwd = [Math.cos(p.heading), 0, -Math.sin(p.heading)];
  const left = [-Math.sin(p.heading), 0, -Math.cos(p.heading)];
  const at = (f, l, up) => [
    p.x + fwd[0] * f + left[0] * l,
    p.y + up,
    p.z + fwd[2] * f + left[2] * l,
  ];
  return {
    "1-car-front-three-quarter": { position: at(5.2, 3.6, 1.4), target: at(0, 0, 0.55) },
    "2-car-rear-three-quarter": { position: at(-5.2, 3.6, 1.4), target: at(0, 0, 0.6) },
    "3-starting-grid": { position: at(-14, 0, 9), target: at(35, 0, 0) },
  };
}

/** Proving Oval centreline half-length (largest |x|), m: the wide view scales from it. */
const PROVING_EXTENT_X = 350;
const WIDE_MAX_SCALE = 1.6;

/**
 * World-space cameras from the track's size (Three.js coordinates: sim (x, y) is (x, -y)).
 * The front stretch runs along +x from the start line, its outside towards -y (on an oval).
 */
function trackCameras(t) {
  const { x, y } = t.start;
  if (t.road) {
    // Road courses: down the pit straight from above the grid, and the whole circuit from
    // high above one corner of it.
    const r = t.radius;
    return {
      "5-start-finish-grandstands": {
        position: [x - 70, 16, -y],
        target: [x + 60, 4, -y],
      },
      "6-wide-venue": {
        position: [t.centre.x - 0.75 * r, 0.75 * r, -(t.centre.y - 0.95 * r)],
        target: [t.centre.x, 0, -t.centre.y],
      },
    };
  }
  // Scaled with the track, but capped so the camera stays inside the near hills.
  const k = Math.min(t.extentX / PROVING_EXTENT_X, WIDE_MAX_SCALE);
  return {
    "5-start-finish-grandstands": {
      position: [x - 45, 9, -(y + t.halfWidth + 27)],
      target: [x + 15, 5, -(y - t.halfWidth - 15)],
    },
    "6-wide-venue": { position: [-560 * k, 330 * k, 640 * k], target: [0, 0, 0] },
  };
}

async function waitForServer(url, timeoutMs = 30_000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    try {
      if ((await fetch(url)).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`preview server did not start at ${url}`);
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
  page.on("pageerror", (err) => console.error(String(err)));
  await page.goto(URL);
  await page.waitForFunction(() => window.__gameE2E !== undefined);
  await page.locator('[data-screen="start"]').waitFor({ state: "visible", timeout: 60_000 });
  await page.click(`[data-option="series"] [data-value="${args.series}"]`);
  await page.click(`[data-option="track"] [data-value="${args.track}"]`);
  await page.click(`[data-option="opponents"] [data-value="${OPPONENTS}"]`);
  // The shortest race the track offers.
  await page.locator('[data-option="laps"] button').first().click();
  if (args.quality) {
    // The graphics preset is on the settings screen since prompt 18 part C.
    await page.click('[data-screen="start"] [data-action="settings"]');
    await page.click(
      `[data-screen="settings"] [data-option="quality"] [data-value="${args.quality}"]`,
    );
    await page.click('[data-screen="settings"] [data-action="close"]');
  }
  await page.waitForTimeout(800);
  await page.screenshot({ path: join(outDir, "0-start-screen.png") });
  console.log("  0-start-screen.png");
  // Freeze the clock so the cars stay on the grid during the countdown.
  await page.evaluate(() => window.__gameE2E.setTimeScale(0));
  await page.click('[data-action="start"]');
  await page.locator('[data-screen="start"]').waitFor({ state: "hidden" });
  await page.waitForTimeout(500);
  // Hide the HUD so only the 3D scene is in the pictures.
  const hideHud = await page.addStyleTag({
    content: ".hud, .race-hud, .debug-hud { display: none !important; }",
  });

  // Renderer numbers per view (draw calls, triangles, texture memory), if the build has them.
  const stats = {};
  const recordStats = async (name) => {
    stats[name] = await page.evaluate(() => window.__gameE2E.renderStats?.() ?? null);
    const st = stats[name];
    const info = st
      ? ` ${st.drawCalls} draw calls, ${st.triangles} triangles, ` +
        `${(st.textureBytes / 2 ** 20).toFixed(1)} MB textures`
      : "";
    console.log(`  ${name}.png${info}`);
  };
  const shoot = async (name, camera) => {
    await page.evaluate((c) => window.__gameE2E.setCamera(c), camera);
    await page.waitForTimeout(700);
    await page.screenshot({ path: join(outDir, `${name}.png`) });
    await recordStats(name);
  };
  const player = await page.evaluate(() => window.__gameE2E.player());
  for (const [name, camera] of Object.entries(relativeCameras(player))) await shoot(name, camera);
  const summary = await page.evaluate(() => window.__gameE2E.trackSummary());
  if (summary.id !== args.track) throw new Error(`on ${summary.id}, expected ${args.track}`);
  for (const [name, camera] of Object.entries(trackCameras(summary))) await shoot(name, camera);
  const turn1 = summary.turns[0];
  const shotFrom = turn1.s0 + TURN_SHOT_FROM * (turn1.s1 - turn1.s0);
  const shotTo = turn1.s0 + TURN_SHOT_TO * (turn1.s1 - turn1.s0);

  // Chase view in turn 1: drive with the autopilot until the player is in the turn.
  await page.evaluate(() => {
    window.__gameE2E.setCamera(null);
    window.__gameE2E.setAutopilot(true);
    window.__gameE2E.setTimeScale(2);
  });
  await page.waitForFunction(
    ([from, to]) => {
      const s = window.__gameE2E.player().s;
      if (s > from && s < to) {
        window.__gameE2E.setTimeScale(0);
        return true;
      }
      return false;
    },
    [shotFrom, shotTo],
    { timeout: 120_000, polling: 16 },
  );
  await page.waitForTimeout(1200);
  await page.screenshot({ path: join(outDir, "4-chase-view-turn.png") });
  await recordStats("4-chase-view-turn");
  // The same moment with the race HUD.
  await hideHud.evaluate((node) => node.remove());
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(outDir, "7-race-hud-turn.png") });
  console.log("  7-race-hud-turn.png");

  if (!args["no-results"]) {
    // Results: drive on until the player finishes; the camera looks at the sky meanwhile so
    // software rendering keeps up.
    await page.evaluate(() => {
      window.__gameE2E.setCamera({ position: [0, 400, 0], target: [0, 800, 1] });
      window.__gameE2E.setTimeScale(4);
    });
    await page.locator('[data-screen="results"]').waitFor({ state: "visible", timeout: 300_000 });
    await page.evaluate(() => window.__gameE2E.setCamera(null));
    await page.waitForTimeout(1500);
    await page.screenshot({ path: join(outDir, "8-results.png") });
    console.log("  8-results.png");
  }
  writeFileSync(join(outDir, "stats.json"), `${JSON.stringify(stats, null, 2)}\n`);
  console.log(`Screenshots in ${outDir}`);
} finally {
  await browser?.close();
  try {
    process.kill(-server.pid, "SIGTERM");
  } catch {}
}
