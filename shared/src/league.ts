/**
 * The in-world league the game is framed as (docs/art-and-audio/design-language.md). It is
 * NOT the game's name (that is GAME_NAME, open question #1). This is the ONLY place in code
 * where the league's name and initials appear: signage, liveries, UI and results read them
 * from here, so a rename is one change.
 * TODO(open-question #38): the owner decides whether to keep "SRL" after the name check.
 */
export const LEAGUE = {
  /** Initials, used on badges, signage and decals. */
  short: "SRL",
  /** Full name. */
  name: "Simulated Racing League",
} as const;

export type SeriesId = "stock" | "open" | "gt";

export interface SeriesInfo {
  readonly id: SeriesId;
  /** Short name, e.g. on badges and the HUD. */
  readonly short: string;
  /** Full name, e.g. on the start screen and results. */
  readonly name: string;
  /** One word for the badge under the league initials. */
  readonly badgeWord: string;
}

/**
 * The league's series. Placeholder names proposed in prompt 07 (stock, open) and prompt 17
 * (GT); docs/game-design/cars.md.
 */
export const SERIES: Readonly<Record<SeriesId, SeriesInfo>> = {
  stock: {
    id: "stock",
    short: `${LEAGUE.short} Stock`,
    name: `${LEAGUE.short} Stock Series`,
    badgeWord: "STOCK",
  },
  open: {
    id: "open",
    short: `${LEAGUE.short} Open`,
    name: `${LEAGUE.short} Open-Wheel Series`,
    badgeWord: "OPEN",
  },
  gt: {
    id: "gt",
    short: `${LEAGUE.short} GT`,
    name: `${LEAGUE.short} GT Series`,
    badgeWord: "GT",
  },
};
