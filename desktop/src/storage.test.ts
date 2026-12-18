import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FileStore, fileNameForKey, keyForFileName } from "./storage.js";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "saves-test-"));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

/** A season as the game saves it (any JSON text round-trips byte for byte). */
const SEASON = JSON.stringify({ series: "stock", round: 2, points: [25, 18, 15], names: ["Ä ö"] });

describe("FileStore", () => {
  it("round-trips every key as its own JSON file, byte for byte", () => {
    const store = new FileStore(join(dir, "saves"));
    store.set("settings.v1", '{"masterVolume":0.7,"muted":false}');
    store.set("championship.stock.v1", SEASON);
    const again = new FileStore(join(dir, "saves")).loadAll();
    expect(again.values).toEqual({
      "settings.v1": '{"masterVolume":0.7,"muted":false}',
      "championship.stock.v1": SEASON,
    });
    expect(again.damaged).toEqual([]);
    expect(readFileSync(join(dir, "saves", "settings.v1.json"), "utf8")).toBe(
      '{"masterVolume":0.7,"muted":false}',
    );
  });

  it("keeps the last value and leaves no temporary file behind", () => {
    const store = new FileStore(dir);
    store.set("choices.v1", '{"laps":3}');
    store.set("choices.v1", '{"laps":5}');
    expect(store.loadAll().values["choices.v1"]).toBe('{"laps":5}');
    // The previous good value is kept as the backup.
    expect(readFileSync(join(dir, "choices.v1.json.bak"), "utf8")).toBe('{"laps":3}');
    expect(readdirSync(dir).filter((n) => n.endsWith(".tmp"))).toEqual([]);
  });

  it("treats a missing folder as an empty store and makes it on the first write", () => {
    const store = new FileStore(join(dir, "not", "there", "yet"));
    expect(store.loadAll()).toEqual({ values: {}, damaged: [], restored: [] });
    store.set("hints.v1", '["steer"]');
    expect(existsSync(join(dir, "not", "there", "yet", "hints.v1.json"))).toBe(true);
  });

  it("falls back to the backup when a file is damaged, and keeps the damaged file aside", () => {
    const store = new FileStore(dir, () => 1234);
    store.set("settings.v1", '{"muted":true}');
    store.set("settings.v1", '{"muted":false}');
    // A power cut mid-write on a disk without the rename's guarantee: half a file.
    writeFileSync(join(dir, "settings.v1.json"), '{"muted":fa');
    const report = store.loadAll();
    expect(report.values["settings.v1"]).toBe('{"muted":true}');
    expect(report.damaged).toEqual(["settings.v1"]);
    expect(report.restored).toEqual(["settings.v1"]);
    expect(readFileSync(join(dir, "settings.v1.damaged-1234.json"), "utf8")).toBe('{"muted":fa');
    // The next write replaces it cleanly.
    store.set("settings.v1", '{"muted":false}');
    expect(store.loadAll()).toEqual({
      values: { "settings.v1": '{"muted":false}' },
      damaged: [],
      restored: [],
    });
  });

  it("drops a damaged key with no backup (the game then uses its defaults)", () => {
    writeFileSync(join(dir, "settings.v1.json"), "\u0000\u0000garbage");
    const report = new FileStore(dir).loadAll();
    expect(report.values).toEqual({});
    expect(report.damaged).toEqual(["settings.v1"]);
  });

  it("recovers a key whose main file is gone but whose backup is there", () => {
    writeFileSync(join(dir, "settings.v1.json.bak"), '{"hints":false}');
    expect(new FileStore(dir).loadAll().values).toEqual({ "settings.v1": '{"hints":false}' });
  });

  it("ignores other files in the folder", () => {
    writeFileSync(join(dir, "readme.txt"), "hello");
    writeFileSync(join(dir, "x.json.tmp"), "{");
    expect(new FileStore(dir).loadAll().values).toEqual({});
  });
});

describe("file names", () => {
  it("keeps the game's neutral keys readable", () => {
    expect(fileNameForKey("settings.v1")).toBe("settings.v1.json");
    expect(fileNameForKey("championship.gt.v1")).toBe("championship.gt.v1.json");
  });

  it("escapes anything that could leave the folder, and maps back", () => {
    for (const key of ["../evil", "a/b\\c", "..", ".hidden", "50%", "ünï", "😀"]) {
      const name = fileNameForKey(key);
      expect(name).not.toMatch(/[/\\]/);
      expect(name.startsWith(".")).toBe(false);
      expect(keyForFileName(name)).toBe(key);
    }
  });
});
