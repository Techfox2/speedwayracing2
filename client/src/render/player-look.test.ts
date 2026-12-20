import { COSMETICS, cosmeticsOf, DEFAULT_LOADOUT, GT_MAKE_IDS } from "@game/shared";
import { describe, expect, it } from "vitest";
import { contrast } from "../theme/colour.js";
import {
  aiLiveriesFor,
  GT_WORKS_LIVERIES,
  PLAYER_HELMETS,
  PLAYER_LIVERY,
  PLAYER_PAINTS,
  PLAYER_PLATE,
  SWATCH,
  TINT_WHITE,
} from "../theme/tokens.js";
import { avoidPlayerScheme, decalFor, liveryFor } from "./car-model.js";
import { CELLS, SPONSORS } from "./decals.js";
import {
  DEFAULT_PLAYER_STYLE,
  NUMBER_STYLE_IDS,
  PATTERN_IDS,
  PLAYER_PLATE_CELL,
  playerStyle,
} from "./player-look.js";

const CLASSES = ["stock", "open", "gt"] as const;

describe("the garage catalogue in the client", () => {
  it("has a look for every paint, helmet, pattern, number style and sponsor", () => {
    for (const c of cosmeticsOf("paint")) expect(PLAYER_PAINTS[c.id], c.id).toBeDefined();
    for (const c of cosmeticsOf("helmet")) expect(c.id in PLAYER_HELMETS, c.id).toBe(true);
    for (const c of cosmeticsOf("pattern"))
      expect((PATTERN_IDS as readonly string[]).includes(c.id), c.id).toBe(true);
    for (const c of cosmeticsOf("number"))
      expect((NUMBER_STYLE_IDS as readonly string[]).includes(c.id), c.id).toBe(true);
    const sponsors = SPONSORS.map((s) => s.name.toLowerCase());
    for (const c of cosmeticsOf("sponsor")) expect(sponsors, c.id).toContain(c.id);
    expect(COSMETICS.length).toBeGreaterThan(60);
  });

  it("draws the default loadout as the player's car has always looked", () => {
    const style = playerStyle(DEFAULT_LOADOUT);
    expect(style.scheme).toBe(PLAYER_LIVERY);
    expect(style.helmet).toBeUndefined();
    expect(style.sponsor).toBe(DEFAULT_PLAYER_STYLE.sponsor);
    expect(PLAYER_PAINTS.academy?.main).toBe(SWATCH.yellow);
  });
});

describe("your car stays easy to spot", () => {
  it("keeps the yellow 00 plate on the roof and rear wing with every paint", () => {
    for (const id of Object.keys(PLAYER_PAINTS)) {
      const style = playerStyle({ ...DEFAULT_LOADOUT, paint: id });
      for (const carClass of CLASSES) {
        const livery = liveryFor(0, true, undefined, carClass, undefined, false, style);
        expect(livery.plate, id).toBe(true);
        expect(livery.number).toBe("00");
        const slot = carClass === "open" ? "decal_number_wing" : "decal_number_roof";
        const make = carClass === "gt" ? "cft" : undefined;
        const decal = decalFor(slot, livery, carClass, make);
        expect(decal.cell, `${id} ${carClass}`).toEqual(PLAYER_PLATE_CELL);
        // The plate keeps its own colours (no tint).
        expect(decal.tint).toBe(TINT_WHITE);
      }
      // The plate stands out from the paint: its yellow or its ink edge, by at least 3:1.
      const main = PLAYER_PAINTS[id]?.main ?? 0;
      const best = Math.max(contrast(PLAYER_PLATE.plate, main), contrast(PLAYER_PLATE.edge, main));
      expect(best, id).toBeGreaterThanOrEqual(3);
    }
  });

  it("never gives an AI car the plate, or the player's main colour", () => {
    for (const paint of Object.values(PLAYER_PAINTS)) {
      for (const carClass of CLASSES) {
        for (let i = 0; i < 16; i++) {
          const ai = liveryFor(
            i,
            false,
            String(i + 1),
            carClass,
            undefined,
            false,
            undefined,
            paint.main,
          );
          expect(ai.plate).toBeUndefined();
          expect(ai.scheme.main, `${paint.name} ${carClass} ${i}`).not.toBe(paint.main);
          expect(decalFor("decal_number_roof", ai, carClass, undefined).cell).not.toEqual(
            PLAYER_PLATE_CELL,
          );
        }
      }
      for (const make of GT_MAKE_IDS) {
        const works = liveryFor(0, false, "7", "gt", make, true, undefined, paint.main);
        expect(works.scheme.main).not.toBe(paint.main);
      }
    }
  });

  it("keeps the usual AI liveries when the player's colour is not theirs", () => {
    for (const carClass of CLASSES) {
      const schemes = aiLiveriesFor(carClass);
      schemes.forEach((scheme, i) => {
        expect(avoidPlayerScheme(schemes, i, SWATCH.yellow)).toBe(scheme);
      });
    }
    expect(liveryFor(0, false, "7", "gt", "cft", true).scheme).toBe(GT_WORKS_LIVERIES.cft);
  });

  it("puts the chosen sponsor and helmet on the player's car", () => {
    const style = playerStyle({ ...DEFAULT_LOADOUT, sponsor: "zoomberry", helmet: "teal" });
    const livery = liveryFor(0, true, undefined, "open", undefined, false, style);
    expect(SPONSORS[livery.hoodSponsor]?.name).toBe("ZOOMBERRY");
    expect(livery.sideSponsor).toBe(livery.hoodSponsor);
    expect(livery.helmet).toEqual(PLAYER_HELMETS.teal);
    expect(decalFor("decal_sponsor_hood", livery, "open", undefined).cell).toEqual(
      CELLS.sponsor(livery.hoodSponsor),
    );
  });
});
