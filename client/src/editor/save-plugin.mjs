/**
 * Dev-server endpoint for the track editor's Save (prompt 14 part 3): POST
 * /__track-editor/save with `{ spec }` writes `shared/src/track/specs/<id>.ts` and formats it
 * with Biome. Only on `vite` (serve), never in a build; only ids made of lowercase letters,
 * digits and dashes, so it can write nowhere but that folder.
 */
import { execFile } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isSpecId, specSource } from "./spec-edit.ts";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../../..");
const SPECS = join(root, "shared", "src", "track", "specs");

/** @returns {import("vite").Plugin} */
export function trackEditorSave() {
  return {
    name: "track-editor-save",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use("/__track-editor/save", (req, res) => {
        const reply = (status, body) => {
          res.statusCode = status;
          res.setHeader("content-type", "application/json");
          res.end(JSON.stringify(body));
        };
        if (req.method !== "POST") return reply(405, { error: "POST only" });
        let text = "";
        req.on("data", (chunk) => {
          text += chunk;
          if (text.length > 1_000_000) req.destroy();
        });
        req.on("end", () => {
          let spec;
          try {
            spec = JSON.parse(text).spec;
          } catch {
            return reply(400, { error: "not JSON" });
          }
          const id = typeof spec?.id === "string" ? spec.id : "";
          if (!isSpecId(id)) return reply(400, { error: `bad id "${id}"` });
          const file = join(SPECS, `${id}.ts`);
          writeFileSync(file, specSource(spec));
          const listed = readFileSync(join(SPECS, "index.ts"), "utf8").includes(`./${id}.js`);
          const biome = join(root, "node_modules", ".bin", "biome");
          const path = `shared/src/track/specs/${id}.ts`;
          if (!existsSync(biome)) return reply(200, { path, listed });
          execFile(biome, ["format", "--write", file], { cwd: root }, () =>
            reply(200, { path, listed }),
          );
        });
      });
    },
  };
}
