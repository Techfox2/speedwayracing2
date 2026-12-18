// Smoke test of a packaged PC build (prompt 20 part C): the real package, as a player gets
// it, driven with Playwright's Electron support. It has no test hooks (the regular client
// build), so it checks only what a player sees:
//   node tests/e2e/desktop-smoke.mjs [path to the app's executable or AppImage] [--shots]
// With no path it looks in desktop/release/ for this OS's unpacked app (after
// `pnpm --filter @game/desktop package:linux`, `package:win` or `package:mac`). The CI
// workflow (.github/workflows/pc-build.yml) runs it on each OS's build. On Linux without a
// display it runs itself under xvfb-run; an AppImage is run without FUSE (extract and run).
//
// Checks: the window opens on the start screen with the game's name as its title, the
// desktop bridge is there and the page has no Node; How to play opens; a setting changed in
// Settings is written to the save folder; a quick race starts (the race HUD shows and the
// countdown runs); Esc pauses it; the start screen's Quit ends the app with exit code 0; no
// console errors.
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { launchApp, root, waitForExit, waitForStart, withDisplay } from "./electron-app.mjs";

withDisplay();

const SHOTS = process.argv.includes("--shots");
const outDir = join(root, "tests", "e2e", "output", "desktop-smoke");
mkdirSync(outDir, { recursive: true });

const GAME_NAME = /GAME_NAME = "([^"]+)"/.exec(
  readFileSync(join(root, "shared/src/game-info.ts"), "utf8"),
)?.[1];
const fileName = GAME_NAME?.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "");

function fail(message) {
  throw new Error(message);
}
function passed(name) {
  console.log(`ok: ${name}`);
}

/** The packaged app's executable in desktop/release/ for this OS, if there is one. */
function findExecutable() {
  const release = join(root, "desktop", "release");
  if (!existsSync(release)) return undefined;
  const candidates =
    process.platform === "win32"
      ? ["win-unpacked", "win-arm64-unpacked"].map((d) => join(release, d, `${GAME_NAME}.exe`))
      : process.platform === "darwin"
        ? ["mac", "mac-arm64"].map((d) =>
            join(release, d, `${GAME_NAME}.app`, "Contents", "MacOS", GAME_NAME),
          )
        : [
            join(release, "linux-unpacked", fileName.toLowerCase()),
            ...readdirSync(release)
              .filter((f) => f.endsWith(".AppImage"))
              .map((f) => join(release, f)),
          ];
  const arm = process.arch === "arm64";
  const sorted = arm ? [...candidates].reverse() : candidates;
  return sorted.find((p) => existsSync(p));
}

const given = process.argv.slice(2).find((a) => !a.startsWith("--"));
const executable = given ? resolve(given) : findExecutable();
if (!executable || !existsSync(executable)) {
  console.error("No packaged app found: build one (see desktop/README.md) or pass its path.");
  process.exit(1);
}
// An AppImage mounts itself with FUSE, which containers and CI runners often lack.
if (executable.endsWith(".AppImage")) process.env.APPIMAGE_EXTRACT_AND_RUN = "1";
console.log(`smoke test: ${executable}`);

const userData = mkdtempSync(join(tmpdir(), "desktop-smoke-"));
let app;
try {
  let page;
  let errors;
  ({ app, page, errors } = await launchApp({
    userData,
    executablePath: executable,
    scale: SHOTS ? 2 : undefined,
  }));
  await waitForStart(page, 90_000);
  if ((await page.title()) !== GAME_NAME) fail(`window title "${await page.title()}"`);
  const bridge = await page.evaluate(() => ({
    bridge: typeof window.desktopBridge === "object",
    node: typeof window.require !== "undefined" || typeof window.process !== "undefined",
    url: location.href,
    quit: document.querySelector('[data-screen="start"] [data-action="quit"]') !== null,
  }));
  if (!bridge.bridge || bridge.node || !bridge.url.startsWith("app://game/") || !bridge.quit)
    fail(`the app's page: ${JSON.stringify(bridge)}`);
  passed(`the packaged app opens on the start screen ("${GAME_NAME}", app://, bridge, Quit)`);
  if (SHOTS) {
    await page.waitForTimeout(500);
    await page.screenshot({ path: join(outDir, "start.png") });
  }

  const frames = (n) =>
    page.evaluate(
      (count) =>
        new Promise((done) => {
          let left = count;
          const tick = () => (--left > 0 ? requestAnimationFrame(tick) : done());
          requestAnimationFrame(tick);
        }),
      n,
    );
  const key = (k) => page.keyboard.press(k).then(() => frames(3));

  await page.click('[data-screen="start"] [data-action="howToPlay"]');
  await page.locator('[data-screen="how-to-play"]').waitFor({ state: "visible", timeout: 5000 });
  await key("Escape");
  await page.click('[data-screen="start"] [data-action="settings"]');
  await page.locator('[data-screen="settings"]').waitFor({ state: "visible", timeout: 5000 });
  await key("ArrowLeft"); // master volume 80% → 70%
  await key("Escape");
  const saveFile = join(userData, "saves", "settings.v1.json");
  for (let i = 0; i < 20 && !existsSync(saveFile); i++) await page.waitForTimeout(100);
  const saved = JSON.parse(readFileSync(saveFile, "utf8"));
  if (Math.abs(saved.masterVolume - 0.7) > 1e-9) fail(`saved settings ${JSON.stringify(saved)}`);
  passed("How to play and Settings open; a setting is saved to the save folder");

  await page.click('[data-screen="start"] [data-action="start"]');
  await page.locator('[data-screen="start"]').waitFor({ state: "hidden", timeout: 10_000 });
  await page.locator(".race-hud").first().waitFor({ state: "visible", timeout: 30_000 });
  await page.waitForTimeout(2000);
  await key("Escape");
  await page.locator('[data-screen="pause"]').waitFor({ state: "visible", timeout: 10_000 });
  passed("a quick race starts and Esc pauses it");
  // Back to the start screen (a reload is how a quick race is left) and Quit.
  await page.reload();
  await waitForStart(page, 60_000);
  await page.click('[data-screen="start"] [data-action="quit"]');
  const code = await waitForExit(app);
  if (code !== 0) fail(`Quit ended the app with code ${code}`);
  passed("Quit ends the app (exit code 0)");
  app = undefined;
  if (errors.length) fail(`console errors: ${errors.join(" | ")}`);
  passed("no console errors");
} finally {
  if (app) await app.close().catch(() => {});
  rmSync(userData, { recursive: true, force: true });
}
