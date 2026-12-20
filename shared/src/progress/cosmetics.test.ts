import { describe, expect, it } from "vitest";
import {
  COSMETICS,
  checkName,
  cosmetic,
  cosmeticsOf,
  DEFAULT_LOADOUT,
  equip,
  GARAGE_KINDS,
  garageKey,
  isUnlocked,
  levelsWithoutUnlock,
  NAME_LIMITS,
  newUnlocks,
  resolveCard,
  resolveLoadout,
  unequip,
  unlocksAtLevel,
  unlocksAtPrestige,
} from "./cosmetics.js";
import { LEVEL_CURVE } from "./xp.js";

const FRESH = { level: 1, prestige: 0 };

describe("cosmetic unlocks", () => {
  it("unlocks something at every level from 2 to the cap", () => {
    expect(levelsWithoutUnlock()).toEqual([]);
    for (let level = 2; level < LEVEL_CURVE.cap; level++)
      expect(unlocksAtLevel(level).length).toBe(1);
  });

  it("gives level 50 and every prestige rank exclusive items", () => {
    expect(unlocksAtLevel(LEVEL_CURVE.cap).length).toBeGreaterThanOrEqual(2);
    for (let rank = 1; rank <= LEVEL_CURVE.maxPrestige; rank++) {
      const items = unlocksAtPrestige(rank);
      expect(items.length).toBeGreaterThanOrEqual(2);
      expect(items.some((c) => c.kind === "badge")).toBe(true);
    }
  });

  it("has unique ids per kind and a default of every garage kind from the start", () => {
    const keys = COSMETICS.map((c) => `${c.kind}:${c.id}`);
    expect(new Set(keys).size).toBe(keys.length);
    for (const kind of GARAGE_KINDS) {
      const start = cosmeticsOf(kind).filter((c) => c.level === 1 && c.prestige === 0);
      expect(start.map((c) => c.id)).toContain(DEFAULT_LOADOUT[kind]);
    }
  });

  it("follows the level, and keeps every level item after prestige", () => {
    const teal = cosmetic("paint", "teal");
    const fifty = cosmetic("paint", "fifty");
    const aurora = cosmetic("paint", "prestige-aurora");
    if (!teal || !fifty || !aurora) throw new Error("catalogue changed");
    expect(isUnlocked(teal, FRESH)).toBe(false);
    expect(isUnlocked(teal, { level: 2, prestige: 0 })).toBe(true);
    expect(isUnlocked(fifty, { level: 49, prestige: 0 })).toBe(false);
    expect(isUnlocked(fifty, { level: 50, prestige: 0 })).toBe(true);
    expect(isUnlocked(aurora, { level: 50, prestige: 0 })).toBe(false);
    // After prestige the level starts again at 1; nothing earned is lost.
    expect(isUnlocked(fifty, { level: 1, prestige: 1 })).toBe(true);
    expect(isUnlocked(aurora, { level: 1, prestige: 1 })).toBe(true);
    expect(isUnlocked(cosmetic("badge", "prestige-2") ?? aurora, { level: 1, prestige: 1 })).toBe(
      false,
    );
  });

  it("lists what a level-up unlocks", () => {
    const ids = newUnlocks({ level: 1, prestige: 0 }, { level: 3, prestige: 0 }).map((c) => c.id);
    expect(ids).toEqual(["teal", "twin"]);
    expect(newUnlocks({ level: 50, prestige: 0 }, { level: 1, prestige: 1 }).length).toBe(
      unlocksAtPrestige(1).length,
    );
  });
});

describe("the garage", () => {
  it("equips only unlocked items of the right kind", () => {
    expect(equip(DEFAULT_LOADOUT, "paint", "teal", FRESH)).toBeUndefined();
    expect(equip(DEFAULT_LOADOUT, "paint", "teal", { level: 2, prestige: 0 })?.paint).toBe("teal");
    expect(equip(DEFAULT_LOADOUT, "paint", "twin", { level: 50, prestige: 0 })).toBeUndefined();
    expect(equip(DEFAULT_LOADOUT, "helmet", "nope", { level: 50, prestige: 0 })).toBeUndefined();
  });

  it("unequips back to the default", () => {
    const on = equip(DEFAULT_LOADOUT, "pattern", "twin", { level: 3, prestige: 0 });
    if (!on) throw new Error("twin is level 3");
    expect(unequip(on, "pattern")).toEqual(DEFAULT_LOADOUT);
  });

  it("draws the default for anything locked or unknown", () => {
    const saved = { paint: "fifty", pattern: "twin", number: "x", helmet: "ink" };
    expect(resolveLoadout(saved, { level: 30, prestige: 0 })).toEqual({
      ...DEFAULT_LOADOUT,
      pattern: "twin",
      helmet: "ink",
    });
    expect(resolveLoadout(undefined, FRESH)).toEqual(DEFAULT_LOADOUT);
  });

  it("keeps a slot per series and per SRL GT make", () => {
    expect(garageKey("stock")).toBe("stock");
    expect(garageKey("open", "cft")).toBe("open");
    expect(garageKey("gt", "ilvane")).toBe("gt:ilvane");
    expect(garageKey("gt")).toBe("gt:cft");
  });
});

describe("the player card", () => {
  it("accepts names of 2 to 16 letters, digits, spaces and . - _ '", () => {
    expect(checkName("You")).toEqual({ ok: true, name: "You" });
    expect(checkName("  Ana   Lund ")).toEqual({ ok: true, name: "Ana Lund" });
    expect(checkName("Zoë O'Hara-Ng")).toEqual({ ok: true, name: "Zoë O'Hara-Ng" });
    expect(checkName("Søren_7.")).toEqual({ ok: true, name: "Søren_7." });
    expect(checkName("田中")).toEqual({ ok: true, name: "田中" });
  });

  it("refuses names too short, too long or with other characters", () => {
    expect(checkName("")).toEqual({ ok: false, reason: "short" });
    expect(checkName(" A ")).toEqual({ ok: false, reason: "short" });
    expect(checkName("x".repeat(NAME_LIMITS.max + 1))).toEqual({ ok: false, reason: "long" });
    expect(checkName("x".repeat(NAME_LIMITS.max)).ok).toBe(true);
    for (const bad of ["<script>", "a/b", "a@b", "emoji 🏁", "-dash", "zero\u0000"])
      expect(checkName(bad).ok).toBe(false);
  });

  it("shows only an unlocked title and badge", () => {
    const card = resolveCard(
      { name: "Mo", title: "ace", badge: "chevron" },
      { level: 9, prestige: 0 },
    );
    expect(card).toEqual({ name: "Mo", title: "rookie", badge: "chevron" });
    expect(resolveCard({ title: "ace" }, { level: 47, prestige: 0 }).title).toBe("ace");
  });
});
