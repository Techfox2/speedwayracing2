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
