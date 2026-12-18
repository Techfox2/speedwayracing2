// `pnpm desktop:dev` (prompt 20 part A): the PC app on the client's Vite dev server, so client
// changes reload in the app as they do in a browser. Starts the dev server on port 5173,
// builds the app's main process and preload, then starts Electron with
// --dev-server=http://localhost:5173/ (honoured only by an unpackaged app). Ctrl+C stops both.
// Extra arguments go to Electron (e.g. --no-sandbox in a container).
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const desktop = join(here, "..");
const root = join(desktop, "..");
const PORT = 5173;
const URL = `http://localhost:${PORT}/`;

const vite = spawn(
  "pnpm",
  ["--filter", "@game/client", "dev", "--port", String(PORT), "--strictPort"],
  {
    cwd: root,
    stdio: "inherit",
  },
);
const stop = () => {
  if (!vite.killed) vite.kill();
};
process.on("SIGINT", stop);
process.on("exit", stop);

const end = Date.now() + 60_000;
for (;;) {
  try {
    if ((await fetch(URL)).ok) break;
  } catch {}
  if (Date.now() > end) {
    console.error(`The dev server did not start at ${URL}`);
    process.exit(1);
  }
  await new Promise((r) => setTimeout(r, 300));
}

const build = spawn(process.execPath, [join(here, "build.mjs"), "--main-only"], {
  stdio: "inherit",
});
const built = await new Promise((resolve) => build.on("exit", resolve));
if (built !== 0) process.exit(1);

const electron = createRequire(join(desktop, "package.json"))("electron");
const app = spawn(electron, [desktop, `--dev-server=${URL}`, ...process.argv.slice(2)], {
  stdio: "inherit",
});
app.on("exit", (code) => {
  stop();
  process.exit(code ?? 0);
});
