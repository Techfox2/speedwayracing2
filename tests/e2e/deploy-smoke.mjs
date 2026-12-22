// Smoke test of a deployed web build (prompt 18 part D): loads the site the way a player does,
// starts a race and checks that nothing is blocked or broken. Run it after `pnpm deploy:web`
// against your own site, or against any local server of `client/dist`:
//   node tests/e2e/deploy-smoke.mjs https://your-domain.example/ [--insecure] [--shot file.png]
// --insecure accepts a self-signed certificate (a local test server only).
//
// Checks: the page title and <meta name="version"> match GAME_NAME and GAME_VERSION; the
// security headers are there (printed; the Content-Security-Policy is required); no request
// fails, no console error, no page error and no Content-Security-Policy violation; WebGL2
// draws the start screen; a key press starts the audio; About shows the version; a quick
// race starts and runs for a few seconds. It uses only what a player sees (the production
// build has no test hooks) and sends nothing anywhere but to the site under test.
import { readFileSync } from "node:fs";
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
const args = process.argv.slice(2);
const URL = args.find((a) => /^https?:\/\//.test(a));
const INSECURE = args.includes("--insecure");
const SHOT = args.includes("--shot") ? args[args.indexOf("--shot") + 1] : undefined;
if (!URL) {
  console.error("usage: node tests/e2e/deploy-smoke.mjs <url> [--insecure] [--shot file.png]");
  process.exit(2);
}

const info = readFileSync(join(root, "shared/src/game-info.ts"), "utf8");
const GAME_NAME = /GAME_NAME = "([^"]+)"/.exec(info)?.[1];
const GAME_VERSION = /GAME_VERSION = "([^"]+)"/.exec(info)?.[1];
const SECURITY_HEADERS = [
  "content-security-policy",
  "strict-transport-security",
  "x-content-type-options",
  "referrer-policy",
  "permissions-policy",
  "cross-origin-opener-policy",
];

/** Records CSP violations and the audio contexts the page makes (before any page script). */
function watch() {
  window.__csp = [];
  document.addEventListener("securitypolicyviolation", (e) =>
    window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`),
  );
  window.__audio = [];
  const Real = window.AudioContext;
  if (Real) {
    window.AudioContext = class extends Real {
      constructor(...a) {
        super(...a);
        window.__audio.push(this);
      }
    };
  }
}

const problems = [];
const browser = await chromium.launch({
  args: [
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--autoplay-policy=user-gesture-required",
  ],
});
try {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    ignoreHTTPSErrors: INSECURE,
  });
  const page = await context.newPage();
  await page.addInitScript(watch);
  page.on("console", (m) => {
    if (m.type() === "error") problems.push(`console: ${m.text()}`);
  });
  page.on("pageerror", (e) => problems.push(`page error: ${e.message}`));
  page.on("requestfailed", (r) =>
    problems.push(`request failed: ${r.url()} ${r.failure()?.errorText}`),
  );
  page.on("response", (r) => {
    if (r.status() >= 400) problems.push(`HTTP ${r.status()}: ${r.url()}`);
  });

  const response = await page.goto(URL, { waitUntil: "load" });
  const headers = response?.headers() ?? {};
  console.log(
    `${URL} → HTTP ${response?.status()} (${headers["content-encoding"] ?? "not compressed"})`,
  );
  for (const h of SECURITY_HEADERS) console.log(`  ${h}: ${headers[h] ?? "(missing)"}`);
  if (!headers["content-security-policy"]) problems.push("no Content-Security-Policy header");

  const title = await page.title();
  const version = await page.locator('meta[name="version"]').getAttribute("content");
  console.log(`title "${title}", version ${version}`);
  if (title !== GAME_NAME) problems.push(`title "${title}", expected "${GAME_NAME}"`);
  if (version !== GAME_VERSION) problems.push(`version ${version}, expected ${GAME_VERSION}`);

  await page.locator('[data-screen="title"]').waitFor({ state: "visible", timeout: 60_000 });
  const webgl2 = await page.evaluate(() => {
    const canvas = document.querySelector("canvas");
    return !!canvas && canvas.getContext("webgl2") !== null;
  });
  if (!webgl2) problems.push("no WebGL2 canvas");

  // The first key press starts the audio (the browser's autoplay rule) and opens the menu.
  await page.keyboard.press("ArrowDown");
  await page.waitForTimeout(500);
  const audio = await page.evaluate(() => window.__audio.map((c) => c.state));
  console.log(`audio contexts after the first key: ${audio.join(", ") || "none"}`);
  if (!audio.includes("running")) problems.push("audio did not start after a key press");

  await page.locator('[data-screen="menu"] [data-action="about"]').click();
  const about = await page.locator('[data-screen="about"]').textContent();
  if (!about?.includes(`Version ${GAME_VERSION}`)) problems.push("About does not show the version");
  await page.locator('[data-screen="about"] [data-action="close"]').click();

  // Race → series → track → setup → Start, as a new player goes.
  await page.locator('[data-screen="menu"] [data-action="race"]').click();
  await page.locator('[data-screen="series"] [data-value="stock"]').click();
  await page.locator('[data-screen="track"] [data-option="track"]').click();
  await page.locator('[data-screen="setup"] [data-action="start"]').click();
  await page.locator('[data-screen="loading"]').waitFor({ state: "hidden", timeout: 60_000 });
  await page.locator('[data-field="lap"]').waitFor({ state: "visible", timeout: 60_000 });
  await page.keyboard.down("ArrowUp");
  await page.waitForTimeout(6000);
  await page.keyboard.up("ArrowUp");
  const lap = await page.locator('[data-field="lap"]').textContent();
  console.log(`racing: lap ${lap}`);
  if (SHOT) await page.screenshot({ path: SHOT });

  const csp = await page.evaluate(() => window.__csp);
  for (const v of csp) problems.push(`CSP violation: ${v}`);
} finally {
  await browser.close();
}

if (problems.length) {
  console.error(`deploy smoke: ${problems.length} problem(s)`);
  for (const p of problems) console.error(`  ${p}`);
  process.exit(1);
}
console.log("deploy smoke: OK");
