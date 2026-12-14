import { defaultClientConditions, defaultServerConditions, type Plugin } from "vite";
import { defineConfig } from "vitest/config";
import { GAME_NAME } from "../shared/src/game-info.js";
import { trackEditorSave } from "./src/editor/save-plugin.mjs";

/** Text for HTML: the game's name goes into the page as text, never as markup. */
function escapeHtml(text: string): string {
  return text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
}

/**
 * Writes the game's name (GAME_NAME, the one place it is written) into the page's <title>
 * at build time, so the tab, bookmarks and link previews show it before any script runs.
 */
function gameInfoHtml(): Plugin {
  return {
    name: "game-info-html",
    transformIndexHtml(html) {
      return html.replace("<title></title>", `<title>${escapeHtml(GAME_NAME)}</title>`);
    },
  };
}

// "source" makes workspace packages (e.g. @game/shared) resolve to their TypeScript
// source, so editing shared code hot-reloads without a separate build step.
export default defineConfig({
  // The track editor's Save (dev server only, never in a build).
  plugins: [trackEditorSave(), gameInfoHtml()],
  // The favicons (prompt 18), copied unchanged to the root of the build.
  publicDir: "../assets/export/icons/web",
  resolve: { conditions: ["source", ...defaultClientConditions] },
  ssr: { resolve: { conditions: ["source", ...defaultServerConditions] } },
  build: {
    target: "es2022",
    // Three.js alone is ~550 kB minified (~140 kB gzipped), within the web download budget
    // in docs/technical/platforms.md. Revisit with code splitting when menus arrive.
    chunkSizeWarningLimit: 800,
  },
  // Models are loaded as files (?url) by the game and inlined (?inline) by the model tests.
  assetsInclude: ["**/*.glb"],
  test: { environment: "node" },
});
