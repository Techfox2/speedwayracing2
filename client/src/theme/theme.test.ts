import { describe, expect, it } from "vitest";

/**
 * One source of truth for colours (design language): no raw hex colour literal (0xRRGGBB or
 * #RRGGBB) and no rgb()/hsl() colour anywhere in client/src outside client/src/theme/.
 * Comments are ignored; CSS must use the theme's custom properties.
 */

const files = import.meta.glob(["../**/*.ts", "../**/*.css", "!./**", "!../**/*.test.ts"], {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;

const COLOUR = /0x[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b|\b(rgb|rgba|hsl|hsla)\(/;

function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
}

describe("theme tokens", () => {
  it("finds the source files", () => {
    expect(Object.keys(files).length).toBeGreaterThan(30);
  });

  it("has no raw colours outside the theme module", () => {
    const offenders: string[] = [];
    for (const [path, source] of Object.entries(files)) {
      stripComments(source)
        .split("\n")
        .forEach((line, i) => {
          if (COLOUR.test(line)) offenders.push(`${path}:${i + 1}: ${line.trim()}`);
        });
    }
    expect(offenders).toEqual([]);
  });
});

describe("SRL Open liveries (prompt 10)", async () => {
  const { OPEN_LIVERIES, AI_LIVERIES, PLAYER_LIVERY, SWATCH } = await import("./tokens.js");

  it("give 12 schemes with the player, all different, only the player in yellow", () => {
    const all = [PLAYER_LIVERY, ...OPEN_LIVERIES];
    expect(all.length).toBeGreaterThanOrEqual(12);
    const pairs = new Set(all.map((s) => `${s.main}/${s.second}`));
    expect(pairs.size).toBe(all.length);
    expect(OPEN_LIVERIES.filter((s) => s.main === SWATCH.yellow)).toEqual([]);
    for (const s of OPEN_LIVERIES) expect(s.second, s.name).not.toBe(s.main);
  });

  it("don't repeat a stock scheme's colour pair", () => {
    const stock = new Set(AI_LIVERIES.map((s) => `${s.main}/${s.second}`));
    for (const s of OPEN_LIVERIES) expect(stock.has(`${s.main}/${s.second}`), s.name).toBe(false);
  });
});

describe("SRL GT liveries (prompt 17)", async () => {
  const { GT_LIVERIES, GT_WORKS_LIVERIES, OPEN_LIVERIES, AI_LIVERIES, PLAYER_LIVERY, SWATCH } =
    await import("./tokens.js");
  const works = Object.values(GT_WORKS_LIVERIES);

  it("give at least 12 schemes plus a works scheme per make, all different, only the player in yellow", () => {
    expect(GT_LIVERIES.length).toBeGreaterThanOrEqual(12);
    expect(works).toHaveLength(4);
    const all = [PLAYER_LIVERY, ...GT_LIVERIES, ...works];
    const pairs = new Set(all.map((s) => `${s.main}/${s.second}`));
    expect(pairs.size).toBe(all.length);
    for (const s of [...GT_LIVERIES, ...works]) {
      expect(s.main, s.name).not.toBe(SWATCH.yellow);
      expect(s.second, s.name).not.toBe(s.main);
    }
  });

  it("don't repeat a stock or open scheme's colour pair", () => {
    const taken = new Set([...AI_LIVERIES, ...OPEN_LIVERIES].map((s) => `${s.main}/${s.second}`));
    for (const s of [...GT_LIVERIES, ...works]) {
      expect(taken.has(`${s.main}/${s.second}`), s.name).toBe(false);
    }
  });
});
