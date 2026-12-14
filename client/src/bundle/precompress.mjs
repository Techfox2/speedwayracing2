/**
 * Pre-compressed copies (prompt 18 part D): after a production build every compressible file
 * gets a Brotli (.br) and a gzip (.gz) copy beside it, at the strongest settings, so the web
 * server sends them as they are (deploy/nginx.conf.example). A copy that would not be smaller
 * is not written. Only node:zlib (no new dependency); only `vite build` in production mode
 * (the e2e build skips it).
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { brotliCompressSync, gzipSync, constants as zlib } from "node:zlib";

/** Files worth a copy: text and the 3D models (the PNG icons and fonts barely shrink). */
const COMPRESSIBLE = /\.(html|js|mjs|css|svg|json|glb|wasm|ico|txt|ttf)$/;
/** Smaller files are sent as they are (the headers cost more than they would save). */
const MIN_COMPRESS_BYTES = 1024;

/** @param {string} dir @returns {string[]} */
function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

/** @returns {import("vite").Plugin} */
export function precompress() {
  let outDir = "dist";
  let enabled = false;
  return {
    name: "precompress",
    apply: "build",
    configResolved(config) {
      outDir = config.build.outDir;
      enabled = config.mode === "production";
    },
    closeBundle() {
      if (!enabled) return;
      for (const file of walk(outDir)) {
        if (!COMPRESSIBLE.test(file)) continue;
        const data = readFileSync(file);
        if (data.length < MIN_COMPRESS_BYTES) continue;
        const br = brotliCompressSync(data, {
          params: {
            [zlib.BROTLI_PARAM_QUALITY]: zlib.BROTLI_MAX_QUALITY,
            [zlib.BROTLI_PARAM_SIZE_HINT]: data.length,
          },
        });
        const gz = gzipSync(data, { level: zlib.Z_BEST_COMPRESSION });
        if (br.length < data.length) writeFileSync(`${file}.br`, br);
        if (gz.length < data.length) writeFileSync(`${file}.gz`, gz);
      }
    },
  };
}
