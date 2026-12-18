/**
 * Saves as files (prompt 20 part A): the PC app keeps the same key/value pairs the web version
 * keeps in localStorage (settings, start-screen choices, seen hints, championship seasons), one
 * JSON file per key in a `saves` folder of the app's user-data folder, so the formats match
 * the web storage exactly and a player can back them up (or Steam Cloud can carry them later).
 *
 * Every write is safe against a crash or a full disk: the new value goes to `<key>.json.tmp`
 * first, the previous good file is kept as `<key>.json.bak`, then the temporary file is renamed
 * over `<key>.json` (a rename is atomic on Windows, macOS and Linux). A damaged file (not
 * JSON, e.g. cut short by a power cut) is moved aside as `<key>.damaged-<time>.json` and the
 * backup is used instead; with no good backup the key is missing and the game uses its
 * defaults, as the web version does when the browser forgets.
 *
 * Plain Node (no Electron), so the unit tests run it on a temporary folder.
 */
import {
  closeSync,
  existsSync,
  fsyncSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  renameSync,
  writeSync,
} from "node:fs";
import { join } from "node:path";

const SUFFIX = ".json";

/**
 * The file name of a key. The game's keys are short neutral names (`settings.v1`,
 * `championship.stock.v1`); anything outside letters, digits, `.`, `_` and `-` is escaped, so
 * a key can never leave the folder or clash with the temporary and backup files.
 */
export function fileNameForKey(key: string): string {
  const safe = key.replace(/[^A-Za-z0-9._-]/gu, (c) => {
    const code = c.codePointAt(0) ?? 0;
    return code < 0x80
      ? `%${code.toString(16).toUpperCase().padStart(2, "0")}`
      : encodeURIComponent(c);
  });
  // ".." and a leading "." are made harmless too.
  return `${safe.replace(/^\./, "%2e")}${SUFFIX}`;
}

/** The key of a save file's name, or undefined for any other file in the folder. */
export function keyForFileName(name: string): string | undefined {
  if (!name.endsWith(SUFFIX) || name.includes(".damaged-")) return undefined;
  const base = name.slice(0, -SUFFIX.length);
  if (base.length === 0) return undefined;
  try {
    return decodeURIComponent(base);
  } catch {
    return undefined;
  }
}

/** True if the text is one JSON value (every value the game saves is JSON). */
function isJson(text: string): boolean {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}

/** What loading found, for the log and the tests. */
export interface LoadReport {
  readonly values: Record<string, string>;
  /** Keys whose file was damaged: the backup was used (or the key dropped). */
  readonly damaged: readonly string[];
  /** Keys restored from their backup. */
  readonly restored: readonly string[];
}

export class FileStore {
  constructor(
    /** The saves folder (made on the first write if missing). */
    readonly dir: string,
    private readonly clock: () => number = Date.now,
  ) {}

  private path(key: string, extra = ""): string {
    return join(this.dir, fileNameForKey(key) + extra);
  }

  /** Reads one key's file: its text if it is JSON, else undefined. */
  private readGood(path: string): string | undefined {
    try {
      const text = readFileSync(path, "utf8");
      return isJson(text) ? text : undefined;
    } catch {
      return undefined;
    }
  }

  /** Every saved value. A missing folder is an empty store, not an error. */
  loadAll(): LoadReport {
    const values: Record<string, string> = {};
    const damaged: string[] = [];
    const restored: string[] = [];
    let names: string[];
    try {
      names = readdirSync(this.dir);
    } catch {
      return { values, damaged, restored };
    }
    const keys = new Set<string>();
    for (const name of names) {
      const key = keyForFileName(name);
      if (key !== undefined) keys.add(key);
      // A key whose main file was lost between the two renames of a write: its backup.
      if (name.endsWith(`${SUFFIX}.bak`)) {
        const bakKey = keyForFileName(name.slice(0, -".bak".length));
        if (bakKey !== undefined) keys.add(bakKey);
      }
    }
    for (const key of keys) {
      const main = this.path(key);
      const good = this.readGood(main);
      if (good !== undefined) {
        values[key] = good;
        continue;
      }
      if (existsSync(main)) {
        damaged.push(key);
        this.moveAside(key);
      }
      const backup = this.readGood(this.path(key, ".bak"));
      if (backup !== undefined) {
        values[key] = backup;
        restored.push(key);
      }
    }
    return { values, damaged, restored };
  }

  /** Keeps a damaged file for inspection instead of overwriting it. */
  private moveAside(key: string): void {
    const base = fileNameForKey(key).slice(0, -SUFFIX.length);
    try {
      renameSync(this.path(key), join(this.dir, `${base}.damaged-${this.clock()}${SUFFIX}`));
    } catch {
      // Nothing more to do: the next write replaces it.
    }
  }

  /** Writes one key safely (temporary file, backup, rename). Throws if the disk refuses. */
  set(key: string, value: string): void {
    mkdirSync(this.dir, { recursive: true });
    const main = this.path(key);
    const tmp = this.path(key, ".tmp");
    const fd = openSync(tmp, "w");
    try {
      writeSync(fd, value);
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    // The last good file becomes the backup; a damaged one is not worth keeping as one.
    if (this.readGood(main) !== undefined) renameSync(main, this.path(key, ".bak"));
    renameSync(tmp, main);
  }
}
