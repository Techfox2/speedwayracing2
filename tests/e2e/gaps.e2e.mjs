// The gap test (prompt 19): on every track, low cameras (0.3–1.5 m up) along and across each
// kerb and track edge, on the kerbs and from the run-off (an oval: the infield) looking back
// at the road, at points all round the lap and at the pit lane's entry and exit. The sky is
// hidden, the background is a colour nothing else uses (magenta), and a closed trough in that
// colour lies under the drivable area, facing inwards, so it shows only through a gap. A view
// fails if any pixel below the horizon shows the colour (see client/src/e2e/gaps.ts).
//
// Tolerance: none within 250 m of the camera. Not counted (reported as exempt, never a
// failure): pixels whose ray leaves the world just below the horizon (it would reach the
// ground beyond the far plane or past the edge of the ground disc), and pixels further away
// than 250 m (a second, fogged frame measures how far: there a gap is a speck far smaller than
// a pixel, below what a player can see). Low preset (no antialiasing, so a gap of any width
// that covers a pixel centre shows the exact colour), 960 × 540, near plane 0.05 m (the
// game's 0.3 m would clip the ground in front of a camera this low).
//
// Run from the repo root with `pnpm e2e` (which builds the client first), or alone after
// `pnpm --filter @game/client build:e2e`:
// `node tests/e2e/gaps.e2e.mjs [--track <id>] [--shots <n>] [--no-fail]`. The worst failing
// views of each track go to tests/e2e/output/gaps/ (git-ignored), with report.json.
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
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
const root = join(here, "..", "..");
const { values: args } = parseArgs({
  options: {
    track: { type: "string" },
    shots: { type: "string", default: "3" },
    "no-fail": { type: "boolean", default: false },
  },
});
const outDir = join(here, "output", "gaps");
mkdirSync(outDir, { recursive: true });
const PORT = 4173;
const URL = `http://localhost:${PORT}/`;
/** Every track, with a series that races on it. */
const TRACKS = [
  ["stock", "dustvale-bowl"],
  ["stock", "brinecliff-speedway"],
  ["stock", "larkmoor-superspeedway"],
  ["stock", "proving-oval"],
  ["stock", "fernhallow-park"],
  ["open", "port-vellamy"],
  ["open", "copperbeck-ridge"],
].filter(([, id]) => args.track === undefined || id === args.track);
/** Views drawn per page call. */
const CHUNK = 25;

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
let failed = 0;
try {
  await waitForServer(URL);
  browser = await chromium.launch({
    args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  });
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  const errors = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  page.on("pageerror", (err) => errors.push(String(err)));
  await page.goto(URL);
  await page.waitForFunction(() => window.__gameE2E !== undefined);
  await page.locator('[data-screen="start"]').waitFor({ state: "visible", timeout: 60_000 });
  await page.evaluate(() => localStorage.clear());
  await page.click('[data-screen="start"] [data-action="settings"]');
  await page.click('[data-screen="settings"] [data-option="quality"] [data-value="low"]');
  await page.click('[data-screen="settings"] [data-action="close"]');
  const report = {};
  const started = Date.now();
  for (const [series, id] of TRACKS) {
    await page.click(`[data-option="series"] [data-value="${series}"]`);
    await page.click(`[data-option="track"] [data-value="${id}"]`);
    await page.waitForFunction((want) => window.__gameE2E.trackSummary().id === want, id);
    const quality = await page.evaluate(() => window.__gameE2E.renderStats().quality);
    if (quality !== "low") throw new Error(`${id}: drawn on ${quality}, expected low`);
    const views = await page.evaluate(() => window.__gameE2E.gapViews());
    // The test colour must not turn up in a normal frame (sky, fog and all).
    const stray = await page.evaluate((v) => window.__gameE2E.colourCheck(v), views[0]);
    if (stray > 0) throw new Error(`${id}: ${stray} pixels already show the test colour`);
    await page.evaluate(() => window.__gameE2E.setGapMode(true));
    const counts = [];
    for (let i = 0; i < views.length; i += CHUNK) {
      counts.push(
        ...(await page.evaluate(([a, b]) => window.__gameE2E.gapProbe(a, b), [i, i + CHUNK])),
      );
    }
    const bad = counts
      .map((c, i) => ({ ...c, index: i, view: views[i] }))
      .filter((c) => c.pixels > 0)
      .sort((a, b) => b.pixels - a.pixels);
    const exempt = counts.reduce((n, c) => n + c.exempt, 0);
    const kinds = {};
    for (const b of bad) kinds[b.view.label] = (kinds[b.view.label] ?? 0) + 1;
    report[id] = {
      views: views.length,
      failed: bad.length,
      pixels: bad.reduce((n, b) => n + b.pixels, 0),
      exemptPixels: exempt,
      byView: kinds,
      worst: bad.slice(0, 10).map((b) => ({
        index: b.index,
        label: b.view.label,
        s: b.view.s,
        pixels: b.pixels,
        box: b.box,
      })),
    };
    console.log(
      `${id}: ${bad.length} of ${views.length} views show the test colour` +
        (bad.length ? ` (${report[id].pixels} pixels)` : "") +
        (exempt ? `; ${exempt} pixels exempt (rays leaving the world or beyond 250 m)` : ""),
    );
    for (const [label, n] of Object.entries(kinds)) console.log(`    ${label}: ${n}`);
    for (const b of bad.slice(0, Number(args.shots))) {
      const url = await page.evaluate((i) => window.__gameE2E.gapShot(i), b.index);
      const file = join(outDir, `${id}-${b.index}.png`);
      writeFileSync(file, Buffer.from(url.split(",")[1], "base64"));
      console.log(`    ${b.view.label} at s = ${b.view.s} m: ${b.pixels} pixels → ${file}`);
    }
    await page.evaluate(() => window.__gameE2E.setGapMode(false));
    failed += bad.length;
  }
  writeFileSync(join(outDir, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  console.log(`gap test: ${Math.round((Date.now() - started) / 1000)} s`);
  if (errors.length > 0) throw new Error(`console errors:\n${errors.join("\n")}`);
  if (failed > 0 && !args["no-fail"]) {
    throw new Error(`${failed} views show the test colour below the horizon (gaps)`);
  }
  console.log(failed > 0 ? "gap test: gaps found (--no-fail)" : "gap test passed");
} finally {
  await browser?.close();
  try {
    process.kill(-server.pid, "SIGTERM");
  } catch {}
}
