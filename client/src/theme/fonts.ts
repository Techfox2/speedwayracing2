/**
 * Loads the openly licensed font files committed in assets/export/fonts/ (SIL OFL, see
 * assets/CREDITS.md) with the FontFace API. Local files only: no font CDNs. Vite copies the
 * files into the build with hashed names.
 */
import atkinsonBold from "../../../assets/export/fonts/atkinsonhyperlegible/AtkinsonHyperlegible-Bold.ttf?url";
import atkinsonRegular from "../../../assets/export/fonts/atkinsonhyperlegible/AtkinsonHyperlegible-Regular.ttf?url";
import barlowBold from "../../../assets/export/fonts/barlow/Barlow-Bold.ttf?url";
import barlowMedium from "../../../assets/export/fonts/barlow/Barlow-Medium.ttf?url";
import russoOne from "../../../assets/export/fonts/russoone/RussoOne-Regular.ttf?url";
import sairaBlack from "../../../assets/export/fonts/sairacondensed/SairaCondensed-Black.ttf?url";
import { FONT_PAIRINGS, type FontPairingId } from "./tokens.js";

interface Face {
  readonly family: string;
  readonly url: string;
  readonly weight: string;
}

const FACES: readonly Face[] = [
  { family: "Russo One", url: russoOne, weight: "400" },
  { family: "Barlow", url: barlowMedium, weight: "400 500" },
  { family: "Barlow", url: barlowBold, weight: "600 800" },
  { family: "Saira Condensed", url: sairaBlack, weight: "700 900" },
  { family: "Atkinson Hyperlegible", url: atkinsonRegular, weight: "400 500" },
  { family: "Atkinson Hyperlegible", url: atkinsonBold, weight: "600 800" },
];

const loaded = new Set<string>();

/**
 * Loads the faces of the given pairings and adds them to the document. A face that fails to
 * load is skipped (the system fallback font takes over), so the game still starts.
 */
export async function loadFonts(pairings: readonly FontPairingId[]): Promise<void> {
  if (typeof document === "undefined" || typeof FontFace === "undefined") return;
  const families = new Set(
    pairings.flatMap((id) => [FONT_PAIRINGS[id].display, FONT_PAIRINGS[id].text]),
  );
  await Promise.all(
    FACES.filter((f) => families.has(f.family) && !loaded.has(f.url)).map(async (f) => {
      try {
        const face = new FontFace(f.family, `url(${f.url})`, { weight: f.weight });
        await face.load();
        document.fonts.add(face);
        loaded.add(f.url);
      } catch {
        // Fall back to the system font.
      }
    }),
  );
}
