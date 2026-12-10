import { ovalTrack } from "./oval.js";
import type { TrackData } from "./types.js";

/**
 * Larkmoor Superspeedway: the SRL Stock superspeedway, out on the plains (original,
 * fictional layout and name). Two and a half miles and 24 m wide: very long, sweeping turns
 * banked 31° (300 m spirals into a 290 m arc), long straights and a 24° tri-oval kink banked
 * 9° on the front stretch. Flat out everywhere in every lane, even in a draft (target T3):
 * the race is decided by drafting in packs and lines.
 */
export const LARKMOOR_SUPERSPEEDWAY_LAYOUT_SPEC = {
  id: "larkmoor-superspeedway",
  name: "Larkmoor Superspeedway",
  width: 24,
  apronWidth: 6,
  wallHeight: 1.3,
  straightBankingDeg: 4,
  frontStraight: 137,
  turn: { radius: 290, spiral: 300, bankingDeg: 31 },
  kink: { radius: 1100, spiral: 200, angleDeg: 24, bankingDeg: 9 },
  finalGateBeforeLine: 250,
  /** The kink is taken flat out: the AI may draft and pass through it. */
  ai: { straightCurvature: 1 / 1000 },
  /**
   * Tyre wear as on the Proving Oval (prompt 13). TODO(open-question #50): no factor gives
   * W3's 1–3% here: the car is flat out with grip to spare, so even tyres worn past the
   * cliff (10× stock, 20× open) cost no lap time.
   */
  tyreWear: 1,
} as const;

const built = ovalTrack(LARKMOOR_SUPERSPEEDWAY_LAYOUT_SPEC);
export const LARKMOOR_SUPERSPEEDWAY = built.def;
/** Where things are on Larkmoor Superspeedway, m along the centreline. */
export const LARKMOOR_SUPERSPEEDWAY_LAYOUT = built.layout;

export const LARKMOOR_SUPERSPEEDWAY_DATA: TrackData = {
  def: LARKMOOR_SUPERSPEEDWAY,
  type: "superspeedway",
  series: "stock",
  // About 53.5 s a lap: 2 / 3 / 6 laps ≈ 1.8 / 2.7 / 5.4 minutes.
  laps: { choices: [2, 3, 6], default: 2 },
  // SRL Open (prompt 10): about 1.5 / 3 / 5 minutes with the open-wheel car.
  openLaps: { choices: [2, 4, 6], default: 2 },
  venue: {
    environment: "plains",
    scenery: { conifer: 3, broadleaf: 3, palm: 0, cactus: 0, rock: 0, bush: 2 },
    // One huge two-tier main stand along the front stretch (384 m). 22 sections and 6 per
    // turn cost ~24% more frame time than the Proving Oval on Low; 16 and 4 stay within ~5%.
    grandstands: { front: 16, turns: 4, back: 0, tall: true },
    sponsors: ["COBALTINE", "PELLARO", "BRIGHTWICK", "VOLTWREN", "ORBITOAST", "SNAPRIDGE"],
  },
};
