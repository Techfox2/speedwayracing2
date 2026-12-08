// Placeholder colours for the stylised low-poly look (docs/art-and-audio/style-guide.md):
// desaturated track and ground so the saturated car stands out. Original choices.
export const PALETTE = {
  sky: 0x9fd0ff,
  fog: 0xc8e4ff,
  sun: 0xfff2dc,
  skyLight: 0xbfdcff,
  groundLight: 0x4d6b3a,
  asphalt: 0x3c4048,
  edgeLine: 0xf2f2f2,
  startLine: 0xffffff,
  infield: 0x6fae55,
  outfield: 0x5d9748,
  wall: 0xe9e6df,
  wallTop: 0xd2463c,
  stand: 0x8a94a3,
  standRoof: 0x2f3b4c,
  treeTrunk: 0x6b4a2f,
  treeLeaves: 0x3f7f3a,
  /** The player's car: the only orange car on track. */
  carBody: 0xff7a1a,
  carCabin: 0x1f2a36,
  carStripe: 0xfff4e0,
  tyre: 0x1c1c1c,
  numberPlate: "#f7f4ec",
  numberText: "#141a22",
} as const;

/**
 * Body colours of AI cars, in grid order (original choices, none of them orange so the
 * player's car stays recognisable). Repeats if there are more cars than colours.
 */
export const AI_CAR_COLOURS = [
  0x2d6cdf, // blue
  0x2fa84f, // green
  0xd63c3c, // red
  0x8e44ad, // purple
  0xf2cf3a, // yellow
  0x17a2a2, // teal
  0xe84393, // pink
  0xeeeeee, // white
  0x34495e, // slate
  0x9acd32, // lime
  0x8d5524, // brown
] as const;
