import { defaultClientConditions, defaultServerConditions } from "vite";
import { defineConfig } from "vitest/config";

// "source" makes workspace packages (e.g. @game/shared) resolve to their TypeScript
// source, so editing shared code hot-reloads without a separate build step.
export default defineConfig({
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
