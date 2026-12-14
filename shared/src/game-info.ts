/**
 * The game's name (final since 2026-12-14, prompt 18). This is the ONLY place in code where
 * the name is written (see the name rule in CLAUDE.md): the page title, the start screen, the
 * about screen and the logo (tools/logo/build-logo.mjs) all read it from here. Package names,
 * storage keys and file names stay neutral (`@game/`).
 */
export const GAME_NAME = "CFT Academy";

/**
 * The game's version (prompt 18): the ONLY place it is written. The about screen shows it,
 * the built page carries it in `<meta name="version">`, and the deploy script names each
 * release after it (tools/deploy/deploy-web.mjs). Bump it for every release, with an entry
 * in roadmap/changelog.md (see docs/technical/release-checklist.md).
 */
export const GAME_VERSION = "0.1.0";
