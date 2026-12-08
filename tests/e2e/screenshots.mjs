// Fixed-camera screenshots of the cars, track and venue, for comparing art passes.
// Needs an e2e build of the client first (it uses the test hooks in client/src/e2e/):
//   pnpm --filter @game/client build:e2e
//   node tests/e2e/screenshots.mjs [--quality low|high] [--out <folder>] [--root <repo>]
// Pictures go to tests/e2e/output/shots/<quality>/ by default (git-ignored).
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
    quality: { type: "string" },
    out: { type: "string" },
    root: { type: "string", default: join(here, "..", "..") },
  },
});
const root = resolve(args.root);
const outDir = resolve(args.out ?? join(here, "output", "shots", args.quality ?? "default"));
mkdirSync(outDir, { recursive: true });
const PORT = 4173;
const URL = `http://localhost:${PORT}/`;
/** 11 opponents: a full 12-car grid. */
const OPPONENTS = 11;
/** The chase shot is taken when the player is this far along the lap, m (inside turn 1). */
const TURN_SHOT_FROM = 430;
const TURN_SHOT_TO = 560;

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

/** Fixed world-space cameras (Three.js coordinates: sim (x, y) is (x, -y)). */
const FIXED_CAMERAS = {
  "5-start-finish-grandstands": { position: [-45, 9, 118], target: [15, 5, 178] },
  "6-wide-venue": { position: [-560, 330, 640], target: [0, 0, 0] },
};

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
  await page.click(`[data-option="opponents"] [data-value="${OPPONENTS}"]`);
  if (args.quality) await page.click(`[data-option="quality"] [data-value="${args.quality}"]`);
  // Freeze the clock so the cars stay on the grid during the countdown.
  await page.evaluate(() => window.__gameE2E.setTimeScale(0));
  await page.click('[data-action="start"]');
  await page.locator('[data-screen="start"]').waitFor({ state: "hidden" });
  await page.waitForTimeout(500);
  // Hide the HUD so only the 3D scene is in the pictures.
  await page.addStyleTag({ content: ".hud, .race-hud, .debug-hud { display: none !important; }" });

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
  for (const [name, camera] of Object.entries(FIXED_CAMERAS)) await shoot(name, camera);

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
    [TURN_SHOT_FROM, TURN_SHOT_TO],
    { timeout: 120_000, polling: 16 },
  );
  await page.waitForTimeout(1200);
  await page.screenshot({ path: join(outDir, "4-chase-view-turn.png") });
  await recordStats("4-chase-view-turn");
  writeFileSync(join(outDir, "stats.json"), `${JSON.stringify(stats, null, 2)}\n`);
  console.log(`Screenshots in ${outDir}`);
} finally {
  await browser?.close();
  try {
    process.kill(-server.pid, "SIGTERM");
  } catch {}
}
