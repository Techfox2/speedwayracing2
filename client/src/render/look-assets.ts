import { applyTheme } from "../theme/css.js";
import { loadFonts } from "../theme/fonts.js";
import {
  DEFAULT_FONTS,
  DEFAULT_LOOK,
  FONT_PAIRINGS,
  type FontPairingId,
  LOOKS,
  type LookId,
} from "../theme/tokens.js";
import { decalAtlasTexture, loadLeagueArt } from "./decals.js";
import type { LookAssets } from "./scene.js";
import { setLook } from "./toon.js";

/**
 * Prepares the chosen look before the 3D scene is built: tone bands and outlines, the CSS
 * custom properties, the fonts (they must be loaded before decals are drawn), the league
 * marks and the decal atlas.
 */

export interface LookChoice {
  readonly look: LookId;
  readonly fonts: FontPairingId;
}

/**
 * Phase 1 of prompt 07 only: `?look=a|b|c&fonts=1|2` applies a style-board variant to the
 * live game so the owner can drive in it. Removed once the owner has chosen.
 */
export function lookFromUrl(search: string): LookChoice {
  const params = new URLSearchParams(search);
  const look = params.get("look");
  const fonts = params.get("fonts");
  return {
    look: look !== null && look in LOOKS ? (look as LookId) : DEFAULT_LOOK,
    fonts: fonts !== null && fonts in FONT_PAIRINGS ? (fonts as FontPairingId) : DEFAULT_FONTS,
  };
}

export async function prepareLook(choice: LookChoice): Promise<LookAssets> {
  setLook(choice.look);
  if (typeof document !== "undefined")
    applyTheme(document.documentElement, choice.look, choice.fonts);
  const [, art] = await Promise.all([loadFonts([choice.fonts]), loadLeagueArt()]);
  return { atlas: decalAtlasTexture(choice.fonts, art), signage: { fonts: choice.fonts, art } };
}
