import { GAME_NAME, LEAGUE } from "@game/shared";
import { describe, expect, it } from "vitest";
import { framingLine } from "./logo.js";

/**
 * The name rule (CLAUDE.md, prompt 18): the game's name is written in one place in code,
 * GAME_NAME in shared/src/game-info.ts. Every other file reads the constant.
 */
const sources = import.meta.glob(
  [
    "../**/*.{ts,css}",
    "../../index.html",
    "../../vite.config.ts",
    "../../../shared/src/**/*.ts",
    "../../../tools/**/*.mjs",
    "!../../../shared/src/game-info.ts",
  ],
  { query: "?raw", import: "default", eager: true },
) as Record<string, string>;

describe("the game's name", () => {
  it("is written only in GAME_NAME", () => {
    expect(Object.keys(sources).length).toBeGreaterThan(30);
    const name = GAME_NAME.toLowerCase();
    const offenders = Object.entries(sources)
      .filter(([, text]) => text.toLowerCase().includes(name))
      .map(([path]) => path);
    expect(offenders).toEqual([]);
  });

  it("frames the player as a driver from the academy, in the league", () => {
    const line = framingLine();
    expect(line).toContain(GAME_NAME);
    expect(line).toContain(LEAGUE.short);
  });
});
