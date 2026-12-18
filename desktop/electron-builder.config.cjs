// Packaging the PC app with electron-builder (prompt 20 part C; ADR 0012). Run through the
// package scripts in desktop/package.json after `pnpm --filter @game/client build` and
// `pnpm --filter @game/desktop build`, which put the app in desktop/dist/:
//   pnpm --filter @game/desktop package:linux   AppImage (x64)
//   pnpm --filter @game/desktop package:win     NSIS installer and portable .exe (x64, arm64)
//   pnpm --filter @game/desktop package:mac     dmg (x64, arm64; on a Mac only)
// The packages land in desktop/release/ (git-ignored). Nothing is signed (see
// docs/technical/release-checklist.md, "PC build"): Windows SmartScreen and macOS Gatekeeper
// warn before the first start.
//
// The game's name and version are read from their one place in code, shared/src/game-info.ts
// (CLAUDE.md's name rule): the product name, the window and shortcut names, the file names.
const { readFileSync } = require("node:fs");
const { join } = require("node:path");

const root = join(__dirname, "..");
const info = readFileSync(join(root, "shared", "src", "game-info.ts"), "utf8");
const GAME_NAME = /export const GAME_NAME = "([^"]+)"/.exec(info)?.[1];
const GAME_VERSION = /export const GAME_VERSION = "(\d+\.\d+\.\d+)"/.exec(info)?.[1];
if (!GAME_NAME || !GAME_VERSION) throw new Error("GAME_NAME or GAME_VERSION not found");
/** The name in file names: letters and digits, words joined by "-". */
const fileName = GAME_NAME.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "");
/** Reverse-DNS id for Windows and macOS. TODO(open-question #69): a domain of our own once the name is checked. */
const appId = `org.game.${fileName.toLowerCase().replace(/-/g, "")}`;
const icons = join(root, "assets", "export", "icons", "app");

/** @type {import("electron-builder").Configuration} */
module.exports = {
  appId,
  productName: GAME_NAME,
  // The version comes from GAME_VERSION, not desktop/package.json's own.
  // desktopName ties the running window to the Linux menu entry (its WM_CLASS).
  extraMetadata: {
    name: fileName.toLowerCase(),
    version: GAME_VERSION,
    author: GAME_NAME,
    desktopName: `${fileName.toLowerCase()}.desktop`,
  },
  buildVersion: GAME_VERSION,
  copyright: `© ${new Date().getUTCFullYear()} ${GAME_NAME}`,
  directories: { output: "release", buildResources: "build-resources" },
  // Only the built app: main.js, preload.cjs, the icon and the client build (dist/renderer).
  // The desktop package has no runtime dependencies (everything is bundled by Vite).
  files: ["dist/**/*", "package.json", "!dist/**/*.map"],
  asar: true,
  // No auto-update and nothing published anywhere (ADR 0012: updates are a new download).
  publish: null,
  electronLanguages: ["en-US"],
  // Electron's fuses: switches baked into the binary. Off: running the app as plain Node
  // (ELECTRON_RUN_AS_NODE), NODE_OPTIONS, loading the app from outside its asar. The inspector
  // switches stay on: Playwright needs them to drive the packaged app in the smoke test
  // (turning them off for store builds is in ideas/inbox.md).
  electronFuses: {
    runAsNode: false,
    enableCookieEncryption: true,
    enableNodeOptionsEnvironmentVariable: false,
    enableNodeCliInspectArguments: true,
    onlyLoadAppFromAsar: true,
    grantFileProtocolExtraPrivileges: false,
  },
  win: {
    icon: join(icons, "icon.ico"),
    target: [
      { target: "nsis", arch: ["x64", "arm64"] },
      { target: "portable", arch: ["x64", "arm64"] },
    ],
    // Unsigned for now (#20/#69): see the release checklist.
    signAndEditExecutable: true,
  },
  nsis: {
    oneClick: false,
    perMachine: false,
    allowToChangeInstallationDirectory: true,
    createDesktopShortcut: true,
    createStartMenuShortcut: true,
    shortcutName: GAME_NAME,
    // Uninstalling keeps the player's saves (they live in the user's AppData, not here).
    deleteAppDataOnUninstall: false,
    // One installer per architecture (x64, arm64) instead of one with both inside: half the
    // download, and the player picks the file that matches their PC.
    buildUniversalInstaller: false,
    artifactName: `${fileName}-\${version}-windows-\${arch}-setup.\${ext}`,
  },
  portable: {
    artifactName: `${fileName}-\${version}-windows-\${arch}-portable.\${ext}`,
  },
  mac: {
    icon: join(icons, "icon-1024.png"),
    category: "public.app-category.racing-games",
    target: [{ target: "dmg", arch: ["x64", "arm64"] }],
    // Not signed with a developer certificate and not notarised for now (see the release
    // checklist). "-" signs ad hoc, which an Apple-silicon Mac needs to start the app at all.
    identity: "-",
    hardenedRuntime: false,
  },
  dmg: {
    artifactName: `${fileName}-\${version}-macos-\${arch}.\${ext}`,
  },
  linux: {
    icon: join(icons, "icon-1024.png"),
    category: "Game",
    target: [{ target: "AppImage", arch: ["x64"] }],
    syncDesktopName: true,
    synopsis: "An arcade oval and road racing game",
    artifactName: `${fileName}-\${version}-linux-\${arch}.\${ext}`,
  },
};
