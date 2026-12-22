// The web server the browser tests use: the e2e build (client/dist-e2e) on port 4173. A script
// run alone starts its own; under `pnpm e2e` (run-all.mjs) one server is shared by scripts that
// run side by side, and E2E_SERVER tells them so. (With E2E_PORT too, a script tests another
// server you started, e.g. of a second build.)
import { spawn } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const client = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "client");

/** Starts the preview server; `stop()` ends it. A shared server is left alone. */
export function startServer({ dist = "dist-e2e", port = 4173 } = {}) {
  if (process.env.E2E_SERVER && dist === "dist-e2e") return { stop() {} };
  const server = spawn(
    "pnpm",
    [
      ...["exec", "vite", "preview", "--outDir", dist, "--port", String(port), "--strictPort"],
      // Vite allows one preview server per project; a second one is meant when a port is given.
      ...(port === 4173 ? [] : ["--bypass-lock"]),
    ],
    { cwd: client, stdio: "ignore", detached: true },
  );
  return {
    stop() {
      try {
        process.kill(-server.pid);
      } catch {}
    },
  };
}
