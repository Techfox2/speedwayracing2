// Frame time in the chase camera with a full 12-car grid, on Low and on High, for comparing
// art passes on the same machine (a number from software rendering says little about a real
// GPU: see docs/technical/platforms.md). 1280×720 at pixel ratio 1.
// Needs an e2e build of the client first (it uses the test hooks in client/src/e2e/):
//   pnpm --filter @game/client build:e2e
//   node tests/e2e/frame-time.mjs [--track <id>|all] [--seconds 8] [--root <repo>]
//                                 [--series stock|open]
// With --track all (the default) it times every track, the Proving Oval first.
// Uses the Playwright library already installed on the machine (ADR 0006).
import { spawn } from "node:child_process";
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
    track: { type: "string", default: "all" },
    series: { type: "string", default: "stock" },
    seconds: { type: "string", default: "8" },
    root: { type: "string", default: join(here, "..", "..") },
  },
});
const root = resolve(args.root);
const PORT = Number(process.env.E2E_PORT ?? 4173);
const URL = `http://localhost:${PORT}/`;
const OPPONENTS = 11;
const WARM_UP_MS = 4000;
const TRACKS =
  args.track === "all"
    ? ["proving-oval", "dustvale-bowl", "brinecliff-speedway", "larkmoor-superspeedway"].filter(
        // SRL Open has no races on the Dustvale Bowl.
        (t) => args.series !== "open" || t !== "dustvale-bowl",
      )
    : [args.track];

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
  for (const [trackId, quality] of TRACKS.flatMap((t) => [
    [t, "low"],
    [t, "high"],
  ])) {
    const page = await browser.newPage({
      viewport: { width: 1280, height: 720 },
      deviceScaleFactor: 1,
    });
    page.on("pageerror", (err) => console.error(String(err)));
    await page.goto(URL);
    await page.waitForFunction(() => window.__gameE2E !== undefined);
    await page.locator('[data-screen="start"]').waitFor({ state: "visible", timeout: 60_000 });
    await page.click(`[data-option="series"] [data-value="${args.series}"]`);
    await page.click(`[data-option="track"] [data-value="${trackId}"]`);
    await page.click(`[data-option="opponents"] [data-value="${OPPONENTS}"]`);
    // The graphics preset is on the settings screen since prompt 18 part C.
    await page.click('[data-screen="start"] [data-action="settings"]');
    await page.click(`[data-screen="settings"] [data-option="quality"] [data-value="${quality}"]`);
    await page.click('[data-screen="settings"] [data-action="close"]');
    await page.click('[data-action="start"]');
    await page.locator('[data-screen="start"]').waitFor({ state: "hidden" });
    await page.evaluate(() => {
      window.__gameE2E.setCamera(null);
      window.__gameE2E.setAutopilot(true);
    });
    await page.waitForTimeout(WARM_UP_MS);
    const ms = Number(args.seconds) * 1000;
    const frames = await page.evaluate(
      (duration) =>
        new Promise((done) => {
          const times = [];
          const start = performance.now();
          let last = start;
          const tick = (now) => {
            times.push(now - last);
            last = now;
            if (now - start < duration) requestAnimationFrame(tick);
            else done(times.slice(1));
          };
          requestAnimationFrame(tick);
        }),
      ms,
    );
    const stats = await page.evaluate(() => window.__gameE2E.renderStats?.() ?? null);
    frames.sort((a, b) => a - b);
    const mean = frames.reduce((a, b) => a + b, 0) / Math.max(1, frames.length);
    const p95 = frames[Math.floor(frames.length * 0.95)] ?? 0;
    const info = stats ? `, ${stats.drawCalls} draw calls, ${stats.triangles} triangles` : "";
    console.log(
      `${trackId} ${quality}: ${mean.toFixed(1)} ms mean, ${p95.toFixed(1)} ms p95, ` +
        `${(1000 / mean).toFixed(1)} fps over ${frames.length} frames${info}`,
    );
    await page.close();
  }
} finally {
  await browser?.close();
  try {
    process.kill(-server.pid, "SIGTERM");
  } catch {}
}
