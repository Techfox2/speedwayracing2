import { defaultClientConditions, defaultServerConditions, type Plugin } from "vite";
import { defineConfig } from "vitest/config";
import { GAME_NAME, GAME_VERSION } from "../shared/src/game-info.js";
import { precompress } from "./src/bundle/precompress.mjs";
import { trackEditorSave } from "./src/editor/save-plugin.mjs";

/** Text for HTML: the game's name goes into the page as text, never as markup. */
function escapeHtml(text: string): string {
  return text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
}

/**
 * Writes the game's name (GAME_NAME, the one place it is written) into the page's <title>
 * at build time, so the tab, bookmarks and link previews show it before any script runs, and
 * its version (GAME_VERSION, prompt 18 part D) into <meta name="version">.
 */
function gameInfoHtml(): Plugin {
  return {
    name: "game-info-html",
    transformIndexHtml(html) {
      return html
        .replace("<title></title>", `<title>${escapeHtml(GAME_NAME)}</title>`)
        .replace(
          '<meta name="version" content="" />',
          `<meta name="version" content="${escapeHtml(GAME_VERSION)}" />`,
        );
    },
  };
}

// "source" makes workspace packages (e.g. @game/shared) resolve to their TypeScript
// source, so editing shared code hot-reloads without a separate build step.
export default defineConfig({
  // The track editor's Save (dev server only, never in a build), the page's name and version,
  // and the pre-compressed copies (production builds only).
  plugins: [trackEditorSave(), gameInfoHtml(), precompress()],
  // Relative paths (prompt 18 part D): the build runs from any folder of a web server, and
  // later from inside the PC wrapper.
  base: "./",
  // The favicons (prompt 18), copied unchanged to the root of the build.
  publicDir: "../assets/export/icons/web",
  resolve: { conditions: ["source", ...defaultClientConditions] },
  ssr: { resolve: { conditions: ["source", ...defaultServerConditions] } },
  build: {
    target: "es2022",
    // Three.js alone is ~550 kB minified (~140 kB gzipped), within the web download budget
    // in docs/technical/platforms.md.
    chunkSizeWarningLimit: 800,
    rolldownOptions: {
      output: {
        // Three.js in a chunk of its own (prompt 18 part D): it changes far less often than the
        // game, so a returning player's browser keeps it across releases (hashed names).
        codeSplitting: { groups: [{ name: "three", test: /node_modules[\\/]three[\\/]/ }] },
      },
    },
  },
  // Models are loaded as files (?url) by the game and inlined (?inline) by the model tests.
  assetsInclude: ["**/*.glb"],
  test: { environment: "node" },
});
