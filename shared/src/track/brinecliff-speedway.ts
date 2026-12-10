import { ovalTrack } from "./oval.js";
import type { TrackData } from "./types.js";

/**
 * Brinecliff Speedway: the SRL Stock intermediate tri-oval, by the sea (original, fictional
 * layout and name). A mile and a half: two turns banked 22° (220 m spirals into a 143 m arc)
 * and a gentle 26° left kink banked 8° in the middle of the front stretch, with the
 * start/finish line on its apex. Flat out at top speed holds every lane, but at draft speed
 * the inside lane needs a lift (target T2): drafting and line choice decide the passes.
 */
export const BRINECLIFF_SPEEDWAY_LAYOUT_SPEC = {
  id: "brinecliff-speedway",
  name: "Brinecliff Speedway",
  width: 20,
  apronWidth: 5,
  wallHeight: 1.2,
  straightBankingDeg: 5,
  frontStraight: 133,
  turn: { radius: 143, spiral: 220, bankingDeg: 22 },
  kink: { radius: 500, spiral: 120, angleDeg: 26, bankingDeg: 8 },
  finalGateBeforeLine: 150,
  /** The kink is taken flat out: the AI may draft and pass through it. */
  ai: { straightCurvature: 1 / 450 },
  /**
   * Abrasive sea-air tarmac: tyres wear 1.8× as fast as on the Proving Oval (prompt 13), so
   * the stock car's longest race costs about 1.2% lap time to wear (W3).
   */
  tyreWear: 1.8,
} as const;

const built = ovalTrack(BRINECLIFF_SPEEDWAY_LAYOUT_SPEC);
export const BRINECLIFF_SPEEDWAY = built.def;
/** Where things are on Brinecliff Speedway, m along the centreline. */
export const BRINECLIFF_SPEEDWAY_LAYOUT = built.layout;

export const BRINECLIFF_SPEEDWAY_DATA: TrackData = {
  def: BRINECLIFF_SPEEDWAY,
  type: "tri-oval",
  series: "stock",
  // About 31.5 s a lap: 3 / 6 / 10 laps ≈ 1.6 / 3.2 / 5.3 minutes.
  laps: { choices: [3, 6, 10], default: 3 },
  // SRL Open (prompt 10): about 1.5 / 3 / 5 minutes with the open-wheel car.
  openLaps: { choices: [3, 6, 11], default: 3 },
  venue: {
    environment: "coastal",
    scenery: { conifer: 0, broadleaf: 2, palm: 5, cactus: 0, rock: 1, bush: 3 },
    grandstands: { front: 14, turns: 6, back: 0, tall: false },
    sponsors: ["QUILLFAST", "KESTRAFIN", "MAPLEFLUX", "PLINKWAVE", "TOVELLO", "BUBBLECRATE"],
    shoreDistance: 260,
  },
};
