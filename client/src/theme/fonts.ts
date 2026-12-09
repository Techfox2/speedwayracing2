/**
 * Loads the openly licensed font files committed in assets/export/fonts/ (SIL OFL, see
 * assets/CREDITS.md) with the FontFace API. Local files only: no font CDNs. Vite copies the
 * files into the build with hashed names.
 */
import atkinsonBold from "../../../assets/export/fonts/atkinsonhyperlegible/AtkinsonHyperlegible-Bold.ttf?url";
import atkinsonRegular from "../../../assets/export/fonts/atkinsonhyperlegible/AtkinsonHyperlegible-Regular.ttf?url";
import sairaBlack from "../../../assets/export/fonts/sairacondensed/SairaCondensed-Black.ttf?url";
import { FONTS } from "./tokens.js";

interface Face {
  readonly family: string;
  readonly url: string;
  readonly weight: string;
}

const FACES: readonly Face[] = [
  { family: FONTS.display, url: sairaBlack, weight: "700 900" },
  { family: FONTS.text, url: atkinsonRegular, weight: "400 500" },
  { family: FONTS.text, url: atkinsonBold, weight: "600 800" },
];

let loading: Promise<void> | undefined;

/**
 * Loads the game's faces and adds them to the document. A face that fails to load is skipped
 * (the system fallback font takes over), so the game still starts.
 */
export function loadFonts(): Promise<void> {
  if (typeof document === "undefined" || typeof FontFace === "undefined") return Promise.resolve();
  loading ??= Promise.all(
    FACES.map(async (f) => {
      try {
        const face = new FontFace(f.family, `url(${f.url})`, { weight: f.weight });
        await face.load();
        document.fonts.add(face);
      } catch {
        // Fall back to the system font.
      }
    }),
  ).then(() => undefined);
  return loading;
}
