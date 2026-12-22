// `pnpm e2e`: builds the e2e client once, then runs every browser test against one server, two
// scripts side by side (more would starve the software renderer and make the timed races fail),
// then the layout test, which fills the machine with its own parallel pages, and the PC app's.
// Prints a script's output when it ends. `pnpm e2e <text>..` runs only the scripts whose name
// contains one of the texts.
import { spawn } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { startServer } from "./serve.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const LANES = 2;
const only = process.argv.slice(2);
const wanted = (name) => only.length === 0 || only.some((t) => name.includes(t));

/** The slowest first, so the two lanes end together. */
const SIDE_BY_SIDE = [
  "srl-gt",
  "gaps",
  "championship",
  "release",
  "hud-slant",
  "srl-open",
  "pit-stops",
  "time-trial",
  "race-flow",
  "driving",
  "leveling",
  "pc-settings",
  "contrast",
  "pages",
].filter(wanted);

function run(command, args, env = {}) {
  return new Promise((done) => {
    const started = Date.now();
    let output = "";
    const child = spawn(command, args, { cwd: root, env: { ...process.env, ...env } });
    child.stdout.on("data", (d) => {
      output += d;
    });
    child.stderr.on("data", (d) => {
      output += d;
    });
    child.on("close", (code) => done({ code, output, seconds: (Date.now() - started) / 1000 }));
  });
}

const failed = [];
async function script(name, env) {
  const r = await run("node", [join("tests", "e2e", `${name}.e2e.mjs`)], env);
  console.log(`\n=== ${name}: ${r.code === 0 ? "OK" : "FAILED"} in ${r.seconds.toFixed(0)} s`);
  console.log(r.output.trimEnd());
  if (r.code !== 0) failed.push(name);
}
async function build(...args) {
  const r = await run("pnpm", args);
  if (r.code !== 0) {
    console.error(r.output);
    process.exit(1);
  }
}

await build("--filter", "@game/shared", "build");
await build("--filter", "@game/client", "build:e2e");
const server = startServer();
try {
  for (let i = 0; i < 100; i++) {
    if (await fetch("http://localhost:4173/").catch(() => undefined)) break;
    await new Promise((r) => setTimeout(r, 200));
  }
  const env = { E2E_SERVER: "1" };
  const queue = [...SIDE_BY_SIDE];
  const lane = async () => {
    for (let name = queue.shift(); name; name = queue.shift()) await script(name, env);
  };
  await Promise.all(Array.from({ length: LANES }, lane));
  if (wanted("layout")) await script("layout", env);
} finally {
  server.stop();
}
if (wanted("desktop")) {
  await build("--filter", "@game/client", "build");
  await build("--filter", "@game/desktop", "build");
  await script("desktop", {});
}
console.log(failed.length ? `\ne2e FAILED: ${failed.join(", ")}` : "\ne2e: OK");
process.exitCode = failed.length ? 1 : 0;
