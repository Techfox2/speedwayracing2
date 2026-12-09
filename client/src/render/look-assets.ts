import { applyTheme } from "../theme/css.js";
import { loadFonts } from "../theme/fonts.js";
import { decalAtlasTexture, loadLeagueArt } from "./decals.js";
import type { LookAssets } from "./scene.js";

/**
 * Prepares the look before the 3D scene is built: the CSS custom properties, the fonts (they
 * must be loaded before decals are drawn), the league marks and the decal atlas. The tone
 * bands and outlines come from `TOON` in the theme tokens (render/toon.ts).
 */
export async function prepareLook(): Promise<LookAssets> {
  if (typeof document !== "undefined") applyTheme(document.documentElement);
  const [, art] = await Promise.all([loadFonts(), loadLeagueArt()]);
  return { atlas: decalAtlasTexture(art), signage: { art } };
}
