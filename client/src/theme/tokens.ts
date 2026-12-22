/**
 * Design tokens: the ONE place where the game's colours, fonts, sizes, outline widths, tone
 * bands, radii and motion timings are defined (docs/art-and-audio/design-language.md). The
 * CSS reads them as custom properties (./css.ts); the Three.js materials, outlines, liveries
 * and decals import them from here. A test fails on raw colour literals anywhere else in
 * client/src (theme.test.ts).
 */
import { type Hex, mix } from "./colour.js";

// --- The owner's palette (decided, prompt 07) --------------------------------------------

export const SWATCH = {
  ink: 0x272931,
  deepRed: 0x671109,
  yellow: 0xfcf551,
  teal: 0x5cc2b0,
  cyan: 0x75e8f1,
  periwinkle: 0x9082f7,
  pink: 0xd35faa,
  purple: 0xba32c6,
  warmGrey: 0xcfc5c1,
} as const satisfies Record<string, Hex>;

export type SwatchName = keyof typeof SWATCH;

/** Pure white: only the end point of tints, and the fill of masks tinted per car. */
const WHITE: Hex = 0xffffff;
export const TINT_WHITE: Hex = WHITE;

/**
 * Derived colours. Rule: a **tint** mixes a swatch with white, a **shade** mixes it with ink,
 * a **blend** mixes two swatches; all in sRGB, by the given amount. Nothing else is allowed.
 */
export const tint = (c: Hex, amount: number): Hex => mix(c, WHITE, amount);
export const shade = (c: Hex, amount: number): Hex => mix(c, SWATCH.ink, amount);
export const blend = (a: Hex, b: Hex, amount: number): Hex => mix(a, b, amount);

// --- UI roles ----------------------------------------------------------------------------

export const UI = {
  /** Panels, outlines, hard shadows. */
  panel: SWATCH.ink,
  /** A raised block on a panel (focused row, table stripe): ink lifted 10% towards warm grey. */
  panelRaised: blend(SWATCH.ink, SWATCH.warmGrey, 0.1),
  /** Lines between rows on a panel. */
  rule: blend(SWATCH.ink, SWATCH.warmGrey, 0.22),
  /** Body text on ink. */
  text: tint(SWATCH.warmGrey, 0.5),
  /** Labels and hints on ink (still ≥ 7:1). */
  textMuted: SWATCH.warmGrey,
  /** Text on light blocks (yellow, teal, warm grey). */
  textOnLight: SWATCH.ink,
  /** Main accent: primary buttons, focus ring, the player's row, countdown. */
  accent: SWATCH.yellow,
  /** Second accent: draft meter, secondary highlights. */
  accent2: SWATCH.cyan,
  /** Gain / best (always with ▲ or ★). */
  gain: SWATCH.teal,
  /** Loss / warning block (always with ▼ or ⚠); text on it is `textOnDark`. */
  loss: SWATCH.deepRed,
  /** Text on ink or deep-red blocks. */
  textOnDark: tint(SWATCH.warmGrey, 0.5),
  /** Secondary buttons. */
  secondary: SWATCH.periwinkle,
  /** The screen dim behind menus. */
  scrim: SWATCH.ink,
} as const satisfies Record<string, Hex>;

/** The dev track editor's top-down plan (prompt 14): marks drawn over the track colours. */
export const EDITOR_PLAN = {
  selected: SWATCH.yellow,
  racingLine: SWATCH.cyan,
  startLine: WHITE,
  gate: SWATCH.periwinkle,
  label: SWATCH.ink,
  labelMuted: blend(SWATCH.ink, SWATCH.warmGrey, 0.22),
  handleLength: SWATCH.yellow,
  handleRadius: SWATCH.pink,
  handleAngle: SWATCH.teal,
  handleOutline: SWATCH.ink,
  /** The pit lane (prompt 15): lane, pit wall, boxes, pit-in and pit-out lines. */
  pitLane: shade(SWATCH.warmGrey, 0.55),
  pitWall: WHITE,
  pitBox: SWATCH.yellow,
  pitIn: SWATCH.pink,
  pitOut: SWATCH.teal,
} as const satisfies Record<string, Hex>;

// --- Environment (natural colours tuned to sit with the palette) -------------------------

export const ENV = {
  /** Sky bands from the top down (flat bands, hard edges) and the haze at the horizon. */
  skyTop: blend(SWATCH.cyan, shade(SWATCH.teal, 0.25), 0.6),
  skyMid: tint(blend(SWATCH.cyan, SWATCH.teal, 0.35), 0.28),
  skyLow: tint(blend(SWATCH.cyan, SWATCH.warmGrey, 0.5), 0.45),
  haze: tint(blend(SWATCH.cyan, SWATCH.warmGrey, 0.65), 0.5),
  /** Asphalt: warm dark grey, clearly lighter than ink so car outlines read on it. */
  asphalt: shade(SWATCH.warmGrey, 0.72),
  /** The darker racing groove low in the turns. */
  groove: shade(SWATCH.warmGrey, 0.8),
  pitRoad: shade(SWATCH.warmGrey, 0.66),
  /** Painted lines on the track. */
  paint: tint(SWATCH.warmGrey, 0.7),
  /** Concrete: apron, wall back, paddock. */
  concrete: shade(SWATCH.warmGrey, 0.12),
  concreteDark: shade(SWATCH.warmGrey, 0.35),
  concreteLight: tint(SWATCH.warmGrey, 0.35),
  apron: shade(SWATCH.warmGrey, 0.28),
  parking: shade(SWATCH.warmGrey, 0.6),
  gravel: blend(SWATCH.warmGrey, 0xb8a27a, 0.45),
  /** Road-course kerbs: deep red lifted towards pink so it reads at speed, and paint white. */
  kerbRed: tint(blend(SWATCH.deepRed, SWATCH.pink, 0.35), 0.1),
  kerbWhite: tint(SWATCH.warmGrey, 0.7),
  /** Road-course paved run-off: a lighter, flatter grey than the asphalt. */
  runoffPaved: shade(SWATCH.warmGrey, 0.5),
  /** Grass: a warm green nudged towards teal; infield lighter, dry patches yellower. */
  grass: blend(0x6fae55, SWATCH.teal, 0.2),
  grassLight: tint(blend(0x6fae55, SWATCH.teal, 0.15), 0.12),
  grassDry: blend(0x9aa356, SWATCH.yellow, 0.12),
  hills: blend(0x6f9a63, SWATCH.teal, 0.25),
  hillsFar: tint(blend(SWATCH.teal, SWATCH.periwinkle, 0.3), 0.35),
  leaves: blend(0x3f7f3a, SWATCH.teal, 0.2),
  leavesLight: blend(0x5e9a45, SWATCH.yellow, 0.1),
  trunk: blend(0x6b4a2f, SWATCH.deepRed, 0.15),
  /** Skin tones of spectators (natural range, not palette). */
  skin: [0xf1c7a5, 0xd9a37f, 0xa9714b, 0x7a4a2d, 0xe8b894] as readonly Hex[],
} as const;

// --- Venue environments (prompt 08) -----------------------------------------------------

/**
 * The natural colours that change from venue to venue (track data: `venue.environment`).
 * Daytime only. Everything else (asphalt, concrete, paint, buildings) stays the same, so
 * every venue reads as one game. "parkland" is the Proving Oval's look (the ENV values).
 */
export interface EnvironmentColours {
  /** Outfield ground: base, lighter and drier patches. */
  readonly ground: Hex;
  readonly groundLight: Hex;
  readonly groundDry: Hex;
  /** Infield inside the apron, and the bank behind the wall. */
  readonly infield: Hex;
  readonly bank: Hex;
  readonly hills: Hex;
  readonly hillsFar: Hex;
  readonly leaves: Hex;
  readonly leavesLight: Hex;
  readonly bush: Hex;
  readonly bushLight: Hex;
  readonly trunk: Hex;
  readonly rock: Hex;
  readonly rockDark: Hex;
  readonly cactus: Hex;
  readonly cactusDark: Hex;
  readonly palmTrunk: Hex;
  readonly palmTrunkDark: Hex;
  readonly palmLeaves: Hex;
  /** Sky bands and horizon haze (fog). */
  readonly skyTop: Hex;
  readonly skyMid: Hex;
  readonly skyLow: Hex;
  readonly haze: Hex;
  /** Coastal venues: sea and beach. */
  readonly water: Hex;
  readonly waterLight: Hex;
  readonly sand: Hex;
}

const SAND = blend(0xd8c08e, SWATCH.yellow, 0.12);
const PARKLAND: EnvironmentColours = {
  ground: ENV.grass,
  groundLight: ENV.grassLight,
  groundDry: ENV.grassDry,
  infield: ENV.grassLight,
  bank: ENV.grass,
  hills: ENV.hills,
  hillsFar: ENV.hillsFar,
  leaves: ENV.leaves,
  leavesLight: ENV.leavesLight,
  bush: blend(ENV.leaves, ENV.leavesLight, 0.4),
  bushLight: ENV.leavesLight,
  trunk: ENV.trunk,
  rock: shade(SWATCH.warmGrey, 0.3),
  rockDark: shade(SWATCH.warmGrey, 0.45),
  cactus: blend(0x5b8f4e, SWATCH.teal, 0.2),
  cactusDark: blend(0x41703a, SWATCH.teal, 0.2),
  palmTrunk: blend(0x9c7b55, SWATCH.warmGrey, 0.2),
  palmTrunkDark: blend(0x6e5236, SWATCH.deepRed, 0.15),
  palmLeaves: blend(0x4e9a48, SWATCH.teal, 0.2),
  skyTop: ENV.skyTop,
  skyMid: ENV.skyMid,
  skyLow: ENV.skyLow,
  haze: ENV.haze,
  water: blend(SWATCH.teal, SWATCH.periwinkle, 0.25),
  waterLight: tint(blend(SWATCH.cyan, SWATCH.teal, 0.4), 0.2),
  sand: SAND,
};

export const ENVIRONMENTS: Readonly<Record<VenueEnvironmentName, EnvironmentColours>> = {
  parkland: PARKLAND,
  /** Dry scrub and red rock under a pale, warm sky. */
  desert: {
    ...PARKLAND,
    ground: blend(0xc9a46b, SWATCH.yellow, 0.1),
    groundLight: tint(blend(0xd4b27a, SWATCH.yellow, 0.12), 0.15),
    groundDry: blend(0xb98a5a, SWATCH.deepRed, 0.18),
    infield: blend(0xbfae72, SWATCH.yellow, 0.1),
    bank: blend(0xc19a62, SWATCH.yellow, 0.08),
    hills: blend(0xb7714a, SWATCH.deepRed, 0.25),
    hillsFar: tint(blend(0xc58a6a, SWATCH.purple, 0.15), 0.35),
    leaves: blend(0x7f8f4a, SWATCH.yellow, 0.1),
    leavesLight: blend(0x9fa65a, SWATCH.yellow, 0.15),
    bush: blend(0x8a8c55, SWATCH.warmGrey, 0.2),
    bushLight: blend(0xa6a066, SWATCH.yellow, 0.12),
    rock: blend(0xb8785a, SWATCH.deepRed, 0.2),
    rockDark: blend(0x8f5a44, SWATCH.deepRed, 0.3),
    skyTop: blend(SWATCH.cyan, SWATCH.periwinkle, 0.35),
    skyMid: tint(blend(SWATCH.cyan, SWATCH.warmGrey, 0.4), 0.3),
    skyLow: tint(blend(SWATCH.warmGrey, SWATCH.yellow, 0.2), 0.35),
    haze: tint(blend(SWATCH.warmGrey, SWATCH.yellow, 0.15), 0.45),
    sand: blend(0xd9b47e, SWATCH.yellow, 0.1),
  },
  /** Lush grass and palms by the sea, a bright sky. */
  coastal: {
    ...PARKLAND,
    ground: blend(0x62b05a, SWATCH.teal, 0.3),
    groundLight: tint(blend(0x6cbc63, SWATCH.teal, 0.25), 0.15),
    groundDry: blend(0xa8b46a, SWATCH.yellow, 0.15),
    infield: tint(blend(0x6cbc63, SWATCH.teal, 0.25), 0.12),
    bank: blend(0x62b05a, SWATCH.teal, 0.3),
    hills: blend(0x5d9b6a, SWATCH.teal, 0.35),
    hillsFar: tint(blend(SWATCH.teal, SWATCH.cyan, 0.4), 0.4),
    skyTop: blend(SWATCH.cyan, shade(SWATCH.teal, 0.15), 0.5),
    skyMid: tint(SWATCH.cyan, 0.35),
    skyLow: tint(blend(SWATCH.cyan, SWATCH.warmGrey, 0.35), 0.5),
    haze: tint(blend(SWATCH.cyan, SWATCH.warmGrey, 0.5), 0.55),
  },
  /** Wide farmland: yellower grass and fields, conifer and broadleaf windbreaks. */
  plains: {
    ...PARKLAND,
    ground: blend(0x8fae55, SWATCH.yellow, 0.12),
    groundLight: tint(blend(0x9cb85e, SWATCH.yellow, 0.15), 0.12),
    groundDry: blend(0xc0b25e, SWATCH.yellow, 0.25),
    infield: tint(blend(0x86b058, SWATCH.teal, 0.1), 0.12),
    bank: blend(0x8fae55, SWATCH.yellow, 0.12),
    hills: blend(0x8aa05e, SWATCH.yellow, 0.15),
    hillsFar: tint(blend(SWATCH.teal, SWATCH.periwinkle, 0.25), 0.45),
    skyTop: blend(SWATCH.cyan, SWATCH.periwinkle, 0.25),
    skyMid: tint(blend(SWATCH.cyan, SWATCH.periwinkle, 0.15), 0.3),
    skyLow: tint(blend(SWATCH.cyan, SWATCH.warmGrey, 0.55), 0.45),
    haze: tint(blend(SWATCH.cyan, SWATCH.warmGrey, 0.7), 0.5),
  },
  /**
   * A harbour town (prompt 14, the street circuit): the "ground" is pavement, in warm greys
   * with paler and sandstone patches; parkland trees and palms in the squares, coastal
   * hills and a bright sea sky.
   */
  city: {
    ...PARKLAND,
    ground: shade(SWATCH.warmGrey, 0.2),
    groundLight: tint(SWATCH.warmGrey, 0.15),
    groundDry: blend(SWATCH.warmGrey, 0xc9a27a, 0.35),
    infield: shade(SWATCH.warmGrey, 0.16),
    bank: shade(SWATCH.warmGrey, 0.24),
    hills: blend(0x6f9a63, SWATCH.teal, 0.3),
    hillsFar: tint(blend(SWATCH.teal, SWATCH.periwinkle, 0.35), 0.4),
    skyTop: blend(SWATCH.cyan, shade(SWATCH.teal, 0.15), 0.5),
    skyMid: tint(SWATCH.cyan, 0.35),
    skyLow: tint(blend(SWATCH.cyan, SWATCH.warmGrey, 0.35), 0.5),
    haze: tint(blend(SWATCH.cyan, SWATCH.warmGrey, 0.5), 0.55),
  },
  /**
   * Wooded hills (prompt 17, Copperbeck Ridge): deep moss-green grass, dark pine-green
   * leaves, grey-blue ridges behind, a cool sky with a soft green-grey haze.
   */
  woodland: {
    ...PARKLAND,
    ground: blend(0x4f8a4c, SWATCH.teal, 0.25),
    groundLight: tint(blend(0x5a9655, SWATCH.teal, 0.2), 0.12),
    groundDry: blend(0x8f8a52, SWATCH.deepRed, 0.12),
    infield: tint(blend(0x5a9655, SWATCH.teal, 0.2), 0.08),
    bank: blend(0x4f8a4c, SWATCH.teal, 0.25),
    hills: blend(0x3f6f4a, SWATCH.teal, 0.35),
    hillsFar: tint(blend(SWATCH.teal, SWATCH.periwinkle, 0.45), 0.35),
    leaves: blend(0x2f6a46, SWATCH.teal, 0.3),
    leavesLight: blend(0x4d8a52, SWATCH.teal, 0.25),
    bush: blend(0x3d7546, SWATCH.teal, 0.25),
    bushLight: blend(0x5d8f50, SWATCH.teal, 0.2),
    trunk: blend(0x5e4632, SWATCH.deepRed, 0.15),
    rock: shade(blend(SWATCH.warmGrey, SWATCH.periwinkle, 0.15), 0.35),
    rockDark: shade(blend(SWATCH.warmGrey, SWATCH.periwinkle, 0.15), 0.5),
    skyTop: blend(SWATCH.cyan, SWATCH.periwinkle, 0.4),
    skyMid: tint(blend(SWATCH.cyan, SWATCH.periwinkle, 0.2), 0.35),
    skyLow: tint(blend(SWATCH.cyan, SWATCH.teal, 0.3), 0.45),
    haze: tint(blend(SWATCH.teal, SWATCH.warmGrey, 0.6), 0.5),
  },
};

/** Venue environments (mirrors the shared VenueEnvironment type). */
export type VenueEnvironmentName =
  | "parkland"
  | "desert"
  | "coastal"
  | "plains"
  | "city"
  | "woodland";

/** Prop colours for one environment: the foliage and rock follow the venue. */
export function propColoursFor(env: EnvironmentColours): Readonly<Record<string, Hex>> {
  return {
    ...PROP_COLOURS,
    trunk: env.trunk,
    leaves: env.leaves,
    leaves_light: env.leavesLight,
    bush: env.bush,
    bush_light: env.bushLight,
    rock: env.rock,
    rock_dark: env.rockDark,
    cactus: env.cactus,
    cactus_dark: env.cactusDark,
    palm_trunk: env.palmTrunk,
    palm_trunk_dark: env.palmTrunkDark,
    palm_leaves: env.palmLeaves,
  };
}

// --- Lighting ----------------------------------------------------------------------------

export const LIGHT = {
  /** Direction towards the sun (Three.js axes), one for the whole scene. */
  sunDirection: [-0.45, 0.78, 0.43] as const,
  sun: tint(SWATCH.yellow, 0.82),
  /** Flat ambient fill: a cool teal-grey, so shadow sides lean cool (never a gradient). */
  ambient: tint(blend(SWATCH.teal, SWATCH.warmGrey, 0.6), 0.25),
  /**
   * Shadow colour rule: a face in shadow (shadow side or cast shadow) shows its lit colour
   * times this, tinted by the ambient. Lit faces show the token colour exactly.
   */
  shadowLevel: 0.62,
} as const;

// --- Toon treatment ----------------------------------------------------------------------

export interface ToonLook {
  /** Light levels of the tone bands from the shadow side to the lit side (0..1). */
  readonly bands: readonly number[];
  /** Where each band starts on dot(normal, sun) (one fewer than bands). */
  readonly thresholds: readonly number[];
  /** Outline width in CSS pixels at near range (same unit as the UI borders). Always ink. */
  readonly outlinePx: number;
}

/**
 * The game's toon treatment, chosen by the owner on the style board (prompt 07, variant B):
 * three hard tone bands and a medium ink outline. Shared by every lit object in the scene.
 */
export const TOON: ToonLook = {
  bands: [0, 0.55, 1],
  thresholds: [0.02, 0.42],
  outlinePx: 2,
};

/** Outline distance falloff: full width until `fullUntil`, then down to `farScale` at `farAt` (m). */
export const OUTLINE_FALLOFF = { fullUntil: 35, farAt: 320, farScale: 0.45 } as const;

/** Low preset: outlines thinner and gone beyond `cutoff` metres. */
export const OUTLINE_LOW = { widthScale: 0.75, cutoff: 260 } as const;

// --- Liveries ----------------------------------------------------------------------------

export interface LiveryScheme {
  readonly name: string;
  readonly main: Hex;
  readonly second: Hex;
  /** Fill of the race number (always with an ink outline). */
  readonly number: Hex;
}

/** The player's car: yellow, the UI accent, so "you" means the same colour everywhere. */
export const PLAYER_LIVERY: LiveryScheme = {
  name: "Player",
  main: SWATCH.yellow,
  second: SWATCH.ink,
  number: SWATCH.yellow,
};

/** Number on the player's car (AI cars carry their grid slot, 1–11). */
export const PLAYER_NUMBER = "00";

/** AI cars in grid order. Three derived colours (navy, coral, deep teal) extend the nine. */
export const AI_LIVERIES: readonly LiveryScheme[] = [
  { name: "Periwinkle", main: SWATCH.periwinkle, second: SWATCH.ink, number: SWATCH.yellow },
  { name: "Pink", main: SWATCH.pink, second: SWATCH.ink, number: tint(SWATCH.warmGrey, 0.6) },
  { name: "Teal", main: SWATCH.teal, second: SWATCH.deepRed, number: tint(SWATCH.warmGrey, 0.6) },
  { name: "Deep red", main: SWATCH.deepRed, second: SWATCH.yellow, number: SWATCH.yellow },
  { name: "Purple", main: SWATCH.purple, second: SWATCH.cyan, number: SWATCH.cyan },
  { name: "Cyan", main: SWATCH.cyan, second: SWATCH.purple, number: SWATCH.purple },
  { name: "Warm grey", main: SWATCH.warmGrey, second: SWATCH.deepRed, number: SWATCH.deepRed },
  {
    name: "Navy",
    main: shade(SWATCH.periwinkle, 0.6),
    second: SWATCH.pink,
    number: tint(SWATCH.warmGrey, 0.6),
  },
  {
    name: "Coral",
    main: blend(SWATCH.pink, SWATCH.yellow, 0.45),
    second: SWATCH.ink,
    number: SWATCH.ink,
  },
  {
    name: "Deep teal",
    main: shade(SWATCH.teal, 0.5),
    second: SWATCH.cyan,
    number: tint(SWATCH.warmGrey, 0.6),
  },
  { name: "Ink", main: SWATCH.ink, second: SWATCH.pink, number: SWATCH.yellow },
];

/**
 * SRL Open cars in grid order (prompt 10): eleven schemes plus the player's yellow (the
 * player keeps PLAYER_LIVERY in every series). The open car shows its second colour on the
 * wings, nose tip and helmet, so each scheme pairs a body colour with a contrasting wing
 * colour, and none repeats a stock scheme's pair. Built only from the palette (and the same
 * derived shades as the stock liveries).
 */
export const OPEN_LIVERIES: readonly LiveryScheme[] = [
  { name: "Cyan/ink", main: SWATCH.cyan, second: SWATCH.ink, number: SWATCH.ink },
  { name: "Ink/yellow", main: SWATCH.ink, second: SWATCH.yellow, number: SWATCH.yellow },
  { name: "Pink/cyan", main: SWATCH.pink, second: SWATCH.cyan, number: SWATCH.cyan },
  { name: "Teal/ink", main: SWATCH.teal, second: SWATCH.ink, number: SWATCH.yellow },
  { name: "Periwinkle/pink", main: SWATCH.periwinkle, second: SWATCH.pink, number: SWATCH.ink },
  {
    name: "Deep red/grey",
    main: SWATCH.deepRed,
    second: SWATCH.warmGrey,
    number: tint(SWATCH.warmGrey, 0.6),
  },
  { name: "Purple/yellow", main: SWATCH.purple, second: SWATCH.yellow, number: SWATCH.yellow },
  { name: "Grey/teal", main: SWATCH.warmGrey, second: SWATCH.teal, number: SWATCH.ink },
  {
    name: "Navy/cyan",
    main: shade(SWATCH.periwinkle, 0.6),
    second: SWATCH.cyan,
    number: SWATCH.cyan,
  },
  {
    name: "Coral/purple",
    main: blend(SWATCH.pink, SWATCH.yellow, 0.45),
    second: SWATCH.purple,
    number: SWATCH.ink,
  },
  {
    name: "Deep teal/pink",
    main: shade(SWATCH.teal, 0.5),
    second: SWATCH.pink,
    number: tint(SWATCH.warmGrey, 0.6),
  },
];

/**
 * SRL GT cars (prompt 17): twelve schemes for the AI field. A GT car shows a lot of body, so
 * the main colour carries the car and the second colour picks out the wing, splitter,
 * mirrors and the swoosh. No scheme repeats a stock or open pair; the player keeps
 * PLAYER_LIVERY (yellow, 00).
 */
export const GT_LIVERIES: readonly LiveryScheme[] = [
  {
    name: "Light/purple",
    main: tint(SWATCH.warmGrey, 0.6),
    second: SWATCH.purple,
    number: SWATCH.ink,
  },
  { name: "Teal/pink", main: SWATCH.teal, second: SWATCH.pink, number: SWATCH.ink },
  { name: "Periwinkle/cyan", main: SWATCH.periwinkle, second: SWATCH.cyan, number: SWATCH.ink },
  {
    name: "Deep red/ink",
    main: SWATCH.deepRed,
    second: SWATCH.ink,
    number: tint(SWATCH.warmGrey, 0.6),
  },
  { name: "Ink/cyan", main: SWATCH.ink, second: SWATCH.cyan, number: SWATCH.cyan },
  {
    name: "Purple/pink",
    main: SWATCH.purple,
    second: SWATCH.pink,
    number: tint(SWATCH.warmGrey, 0.6),
  },
  { name: "Cyan/periwinkle", main: SWATCH.cyan, second: SWATCH.periwinkle, number: SWATCH.ink },
  {
    name: "Pink/periwinkle",
    main: SWATCH.pink,
    second: shade(SWATCH.periwinkle, 0.4),
    number: tint(SWATCH.warmGrey, 0.6),
  },
  { name: "Grey/ink", main: SWATCH.warmGrey, second: SWATCH.ink, number: SWATCH.ink },
  {
    name: "Navy/yellow",
    main: shade(SWATCH.periwinkle, 0.6),
    second: SWATCH.yellow,
    number: SWATCH.yellow,
  },
  {
    name: "Coral/teal",
    main: blend(SWATCH.pink, SWATCH.yellow, 0.45),
    second: shade(SWATCH.teal, 0.3),
    number: SWATCH.ink,
  },
  {
    name: "Deep teal/grey",
    main: shade(SWATCH.teal, 0.5),
    second: SWATCH.warmGrey,
    number: tint(SWATCH.warmGrey, 0.6),
  },
];

/**
 * Each GT make's "works" scheme (prompt 17): the factory team's colours, worn by the first AI
 * car of that make on the grid (the make's lead driver in a championship). Distinct from
 * every scheme above and from the stock and open pairs.
 */
export const GT_WORKS_LIVERIES: Readonly<Record<string, LiveryScheme>> = {
  cft: {
    name: "CFT works",
    main: tint(SWATCH.warmGrey, 0.6),
    second: SWATCH.ink,
    number: SWATCH.deepRed,
  },
  brennvik: {
    name: "Brennvik works",
    main: shade(SWATCH.teal, 0.5),
    second: SWATCH.yellow,
    number: SWATCH.yellow,
  },
  ostvald: {
    name: "Ostvald works",
    main: SWATCH.purple,
    second: tint(SWATCH.warmGrey, 0.6),
    number: SWATCH.ink,
  },
  ilvane: { name: "Ilvane works", main: SWATCH.deepRed, second: SWATCH.cyan, number: SWATCH.cyan },
};

/** The AI liveries of a car class (id = series id). */
export function aiLiveriesFor(carClass: string): readonly LiveryScheme[] {
  if (carClass === "gt") return GT_LIVERIES;
  return carClass === "open" ? OPEN_LIVERIES : AI_LIVERIES;
}

/**
 * The player's paints in the garage (prompt 21 part B; ids from `COSMETICS` in shared). Each is
 * a palette-led set: main colour, second colour (pattern, wing, mirrors, open-car nose) and
 * number fill. "academy" is PLAYER_LIVERY, the look before anything is changed. Whatever the
 * paint, the player's car keeps its yellow 00 roof plate (PLAYER_PLATE), and AI cars never
 * wear the player's main colour (car-model.ts `avoidPlayerScheme`).
 */
export const PLAYER_PAINTS: Readonly<Record<string, LiveryScheme>> = {
  academy: PLAYER_LIVERY,
  teal: { name: "Teal", main: SWATCH.teal, second: SWATCH.ink, number: SWATCH.yellow },
  periwinkle: {
    name: "Periwinkle",
    main: SWATCH.periwinkle,
    second: SWATCH.yellow,
    number: SWATCH.yellow,
  },
  pink: { name: "Pink", main: SWATCH.pink, second: SWATCH.yellow, number: SWATCH.yellow },
  ink: { name: "Ink and yellow", main: SWATCH.ink, second: SWATCH.yellow, number: SWATCH.yellow },
  cyan: { name: "Cyan", main: SWATCH.cyan, second: SWATCH.ink, number: SWATCH.ink },
  purple: { name: "Purple", main: SWATCH.purple, second: SWATCH.yellow, number: SWATCH.yellow },
  red: {
    name: "Deep red",
    main: SWATCH.deepRed,
    second: tint(SWATCH.warmGrey, 0.6),
    number: SWATCH.yellow,
  },
  light: {
    name: "Light",
    main: tint(SWATCH.warmGrey, 0.6),
    second: SWATCH.teal,
    number: SWATCH.ink,
  },
  navy: {
    name: "Navy",
    main: shade(SWATCH.periwinkle, 0.6),
    second: SWATCH.yellow,
    number: SWATCH.yellow,
  },
  coral: {
    name: "Coral",
    main: blend(SWATCH.pink, SWATCH.yellow, 0.45),
    second: SWATCH.teal,
    number: SWATCH.ink,
  },
  deepteal: {
    name: "Deep teal",
    main: shade(SWATCH.teal, 0.5),
    second: SWATCH.yellow,
    number: SWATCH.yellow,
  },
  fifty: { name: "Fifty", main: SWATCH.ink, second: SWATCH.teal, number: SWATCH.yellow },
  "prestige-aurora": {
    name: "Aurora",
    main: SWATCH.periwinkle,
    second: SWATCH.cyan,
    number: SWATCH.ink,
  },
  "prestige-ember": {
    name: "Ember",
    main: SWATCH.deepRed,
    second: SWATCH.pink,
    number: SWATCH.yellow,
  },
  "prestige-nova": { name: "Nova", main: SWATCH.cyan, second: SWATCH.pink, number: SWATCH.ink },
};

/**
 * The "this is you" plate (prompt 21 part B): the player's number on the roof (stock, GT)
 * or rear wing (open), always yellow with an ink 00, whatever the paint.
 */
export const PLAYER_PLATE = { plate: SWATCH.yellow, edge: SWATCH.ink, number: SWATCH.ink } as const;

/**
 * Helmet designs (prompt 21 part B): shell and trim colours. "standard" keeps each car's own
 * helmet (the open car's second colour, the GT car's light shell).
 */
export const PLAYER_HELMETS: Readonly<
  Record<string, { readonly name: string; readonly shell: Hex; readonly trim: Hex } | undefined>
> = {
  standard: undefined,
  sunrise: { name: "Sunrise", shell: SWATCH.yellow, trim: SWATCH.pink },
  split: { name: "Split", shell: SWATCH.ink, trim: SWATCH.yellow },
  visor: { name: "Visor band", shell: tint(SWATCH.warmGrey, 0.6), trim: SWATCH.deepRed },
  ink: { name: "Night", shell: SWATCH.ink, trim: SWATCH.cyan },
  teal: { name: "Lagoon", shell: SWATCH.teal, trim: SWATCH.cyan },
  pink: { name: "Bloom", shell: SWATCH.pink, trim: tint(SWATCH.warmGrey, 0.6) },
  purple: { name: "Dusk", shell: SWATCH.purple, trim: SWATCH.periwinkle },
  "prestige-crown": { name: "Crown", shell: SWATCH.yellow, trim: SWATCH.deepRed },
  "prestige-halo": { name: "Halo", shell: tint(SWATCH.warmGrey, 0.6), trim: SWATCH.yellow },
};

/**
 * The academy's pit garage: the 3D stage behind every menu (prompt 22 part B). Mid tones, so
 * the car in the middle (any paint) is the brightest or darkest thing in the picture.
 */
export const STAGE = {
  floor: shade(SWATCH.warmGrey, 0.34),
  floorTile: shade(SWATCH.warmGrey, 0.42),
  line: SWATCH.yellow,
  stand: tint(SWATCH.warmGrey, 0.3),
  standRim: SWATCH.yellow,
  wall: shade(SWATCH.periwinkle, 0.22),
  wallLow: shade(SWATCH.periwinkle, 0.5),
  stripeA: SWATCH.teal,
  stripeB: SWATCH.yellow,
  frame: SWATCH.ink,
  lamp: tint(SWATCH.yellow, 0.7),
  cabinet: SWATCH.deepRed,
  cabinetTop: shade(SWATCH.warmGrey, 0.2),
  drawer: tint(SWATCH.warmGrey, 0.35),
  tyre: shade(SWATCH.ink, 0.15),
  rim: shade(SWATCH.warmGrey, 0.15),
  crate: SWATCH.teal,
  pedestal: SWATCH.ink,
  visor: blend(SWATCH.ink, SWATCH.cyan, 0.28),
} as const satisfies Record<string, Hex>;

/**
 * The time trial's ghost car (prompt 21 part D): one see-through colour, no outline, so it
 * never looks like a car the player can hit.
 */
export const GHOST = {
  colour: tint(SWATCH.periwinkle, 0.45),
  opacity: 0.38,
} as const;

/** Fixed car colours that are not livery: tyres, trim, glass, chrome. */
export const CAR_PARTS = {
  trim: shade(SWATCH.ink, 0.3),
  under: shade(SWATCH.ink, 0.6),
  glass: blend(SWATCH.ink, SWATCH.cyan, 0.28),
  tyre: shade(SWATCH.ink, 0.15),
  rim: shade(SWATCH.warmGrey, 0.25),
  tailLight: SWATCH.deepRed,
  tailGlow: blend(SWATCH.deepRed, SWATCH.pink, 0.4),
  headlight: tint(SWATCH.yellow, 0.7),
  helmet: tint(SWATCH.warmGrey, 0.6),
} as const satisfies Record<string, Hex>;

/** Shirts of spectators and colours of team trucks, flags: the palette, never off-palette. */
export const CROWD_COLOURS: readonly Hex[] = [
  SWATCH.yellow,
  SWATCH.teal,
  SWATCH.cyan,
  SWATCH.periwinkle,
  SWATCH.pink,
  SWATCH.purple,
  SWATCH.warmGrey,
  SWATCH.deepRed,
  tint(SWATCH.warmGrey, 0.6),
  shade(SWATCH.periwinkle, 0.5),
];

/**
 * Venue prop colours by model material name (venue_props_01.glb). The model file's own colours
 * are ignored: the client paints every prop from here, so the venue follows the palette.
 */
export const PROP_COLOURS: Readonly<Record<string, Hex>> = {
  concrete: ENV.concrete,
  concrete_dark: ENV.concreteDark,
  seat: SWATCH.teal,
  seat_alt: SWATCH.yellow,
  metal: tint(SWATCH.warmGrey, 0.25),
  metal_dark: shade(SWATCH.warmGrey, 0.62),
  roof: tint(SWATCH.warmGrey, 0.55),
  roof_under: shade(SWATCH.warmGrey, 0.45),
  building_wall: tint(SWATCH.warmGrey, 0.35),
  building_trim: SWATCH.ink,
  building_accent: SWATCH.periwinkle,
  door: shade(SWATCH.warmGrey, 0.3),
  glass: blend(SWATCH.ink, SWATCH.cyan, 0.35),
  lamp: tint(SWATCH.yellow, 0.7),
  shirt: TINT_WHITE,
  skin: TINT_WHITE,
  truck_body: TINT_WHITE,
  truck_trim: SWATCH.ink,
  tyre: shade(SWATCH.ink, 0.15),
  billboard_back: shade(SWATCH.warmGrey, 0.5),
  flag: TINT_WHITE,
  trunk: ENV.trunk,
  leaves: ENV.leaves,
  leaves_light: ENV.leavesLight,
  bush: blend(ENV.leaves, ENV.leavesLight, 0.4),
  awning: SWATCH.pink,
  toolbox: SWATCH.deepRed,
  start_light: SWATCH.deepRed,
  /** Road courses (prompt 14): marshal posts, and the street circuit's city blocks (walls
   * near white, tinted per block), their windows. */
  marshal: blend(SWATCH.yellow, SWATCH.pink, 0.35),
  city_wall: TINT_WHITE,
  window: blend(SWATCH.ink, SWATCH.periwinkle, 0.3),
};

/**
 * Tints of the street circuit's city blocks (prompt 14): light palette tints, so each block
 * reads as its own building while windows, glass and awnings stay recognisable under them.
 */
export const CITY_TINTS: readonly Hex[] = [
  tint(SWATCH.warmGrey, 0.3),
  tint(SWATCH.teal, 0.6),
  tint(SWATCH.yellow, 0.55),
  tint(SWATCH.pink, 0.65),
  tint(SWATCH.periwinkle, 0.6),
  tint(SWATCH.cyan, 0.55),
  blend(SWATCH.warmGrey, SWATCH.deepRed, 0.25),
  tint(SWATCH.warmGrey, 0.65),
];

// --- Typography --------------------------------------------------------------------------

export interface FontPairing {
  /** CSS family names, as registered by ./fonts.ts. */
  readonly display: string;
  readonly text: string;
  /** Display weight to use (the face has one weight). */
  readonly displayWeight: number;
  /** Extra letter spacing for display text, em. */
  readonly displayTracking: number;
  /** Display faces are drawn slanted by this many degrees (racing feel). */
  readonly displaySlant: number;
}

/**
 * The game's type, chosen by the owner on the style board (prompt 07, pairing 2): Saira
 * Condensed Black for display (headings, HUD numbers, decals) and Atkinson Hyperlegible for
 * text (labels, body, tables).
 */
export const FONTS: FontPairing = {
  display: "Saira Condensed",
  text: "Atkinson Hyperlegible",
  displayWeight: 900,
  displayTracking: 0.03,
  displaySlant: 8,
};

/** Fallbacks after the loaded faces (system fonts only, no font CDNs). */
export const FONT_FALLBACK = "system-ui, sans-serif";

// --- Sizes, shapes and motion (CSS pixels and seconds) -----------------------------------

export const SIZE = {
  /** Text sizes: never below `small` during a race (accessibility rule). */
  textSmall: 14,
  text: 16,
  textLarge: 20,
  heading: 34,
  hudBig: 40,
  countdown: 132,
  /** Corner radius of panels and buttons (slanted shapes use `slant`). */
  radius: 4,
  /** Slant of buttons and HUD blocks, degrees. */
  slant: 8,
  /** Hard offset shadow under panels and buttons (no blur). */
  shadowOffset: 4,
  /** Focus ring width (on top of the outline). */
  focusRing: 3,
} as const;

export const MOTION = {
  fast: 0.12,
  normal: 0.2,
  /** Countdown digits pop in over this time; skipped with reduced motion. */
  pop: 0.25,
} as const;
