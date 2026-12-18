// Builds the PC app's code into desktop/dist (prompt 20 part A):
//   dist/main.js      the main process (ES module), with the game's name and version inlined
//   dist/preload.cjs  the preload script (CommonJS: sandboxed preloads cannot be modules)
//   dist/icon.png     the window icon (assets/export/icons/app)
//   dist/renderer/    the client's production build (client/dist), without the pre-compressed
//                     .gz / .br copies the web server needs and the app does not
// `--main-only` builds main.js and preload.cjs alone (pnpm desktop:dev serves the client from
// Vite's dev server instead). Run `pnpm --filter @game/client build` first (the root `pnpm build` builds the client before
// the desktop package). Both bundles are self-contained, so the packaged app needs no
// node_modules. Vite (already the client's bundler) does the bundling: no new dependency.
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const here = dirname(fileURLToPath(import.meta.url));
const desktop = join(here, "..");
const root = join(desktop, "..");
const out = join(desktop, "dist");
const clientBuild = join(root, "client", "dist");

const mainOnly = process.argv.includes("--main-only");
if (!mainOnly && !existsSync(join(clientBuild, "index.html"))) {
  console.error("client/dist is missing: run `pnpm --filter @game/client build` first.");
  process.exit(1);
}

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

/** One self-contained Node bundle for Electron (only `electron` and Node's own modules stay out). */
async function bundle(entry, fileName, format) {
  await build({
    configFile: false,
    root: desktop,
    logLevel: "warn",
    resolve: { conditions: ["source"] },
    build: {
      ssr: entry,
      outDir: out,
      emptyOutDir: false,
      target: "node22",
      minify: false,
      sourcemap: false,
      rolldownOptions: {
        external: ["electron", /^node:/],
        output: { format, entryFileNames: fileName, codeSplitting: false },
      },
    },
    ssr: { noExternal: true, target: "node" },
  });
}

await bundle(join(desktop, "src", "main.ts"), "main.js", "es");
await bundle(join(desktop, "src", "preload.ts"), "preload.cjs", "cjs");
cpSync(join(root, "assets", "export", "icons", "app", "icon-256.png"), join(out, "icon.png"));
if (mainOnly) {
  console.log("desktop/dist: main.js, preload.cjs, icon.png");
} else {
  cpSync(clientBuild, join(out, "renderer"), {
    recursive: true,
    filter: (src) => !/\.(gz|br)$/.test(src),
  });
  console.log("desktop/dist: main.js, preload.cjs, icon.png, renderer/ (client build)");
}
