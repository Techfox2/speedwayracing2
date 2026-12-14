import { GAME_NAME, GAME_VERSION, POINTS_BY_POSITION } from "@game/shared";
import { describe, expect, it } from "vitest";
import { ABOUT_CREDITS, aboutNotes } from "./about-screen.js";
import { CONTROL_ROWS, TEXT_PAGES } from "./how-to-play.js";
import { unsupportedMessage } from "./unsupported-screen.js";

describe("how to play (prompt 18 part C)", () => {
  it("lists every control the prompt asks for, on keyboard and gamepad", () => {
    const actions = CONTROL_ROWS.map((r) => r.action.toLowerCase()).join(" | ");
    for (const want of [
      "steer",
      "throttle",
      "brake",
      "reverse",
      "pit service",
      "tyre panel",
      "standings",
      "mute",
      "pause",
    ]) {
      expect(actions).toContain(want);
    }
    for (const row of CONTROL_ROWS) {
      expect(row.keys.length).toBeGreaterThan(0);
      expect(row.pad.length).toBeGreaterThan(0);
    }
  });

  it("explains drafting, tyre wear, pit stops, track limits and the points from the rules", () => {
    const text = TEXT_PAGES.flatMap((p) => p.sections.map((s) => `${s.heading} ${s.text}`))
      .join(" ")
      .toLowerCase();
    for (const want of ["draft", "tyre wear", "pit", "track limits", "points"]) {
      expect(text).toContain(want);
    }
    expect(text).toContain(POINTS_BY_POSITION.join(", "));
  });
});

describe("about (prompt 18 part C)", () => {
  it("credits the fonts with their licences, the sounds, and says what is stored", () => {
    const credits = ABOUT_CREDITS.map((c) => `${c.what} ${c.credit}`).join(" ");
    expect(credits).toContain("Saira Condensed");
    expect(credits).toContain("Atkinson Hyperlegible");
    expect(credits).toContain("SIL Open Font License 1.1");
    expect(credits).toContain("Sounds");
    const notes = aboutNotes(GAME_NAME);
    expect(notes.madeUp).toContain("made up");
    expect(notes.privacy).toContain(GAME_NAME);
    expect(notes.privacy).toContain("sends nothing");
    expect(GAME_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });
});

describe("unsupported devices (prompt 18 part D, #8)", () => {
  it("says the game is for desktop browsers for now and an iPhone version is planned", () => {
    for (const reason of ["mobile", "webgl2"] as const) {
      const m = unsupportedMessage(GAME_NAME, reason);
      expect(m.text).toContain(`${GAME_NAME} runs in a desktop browser for now`);
      expect(m.text).toContain("an iPhone version is planned");
    }
  });
});
