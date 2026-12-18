import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { isValidSave } from "./channels.js";
import {
  CONTENT_SECURITY_POLICY,
  contentType,
  resolveRequestPath,
  serveFromFolder,
} from "./protocol.js";

let root: string;
beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), "client-build-"));
  mkdirSync(join(root, "assets"));
  writeFileSync(join(root, "index.html"), "<!doctype html>");
  writeFileSync(join(root, "assets", "main.js"), "export {};");
  writeFileSync(join(root, "secret.txt"), "x");
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

describe("resolveRequestPath", () => {
  it("serves the game's files, index.html for the root", () => {
    expect(resolveRequestPath(root, "app://game/")).toBe(join(root, "index.html"));
    expect(resolveRequestPath(root, "app://game/assets/main.js?x=1")).toBe(
      join(root, "assets", "main.js"),
    );
  });

  it("refuses other hosts, schemes and anything outside the folder", () => {
    for (const url of [
      "app://other/index.html",
      "https://game/index.html",
      "file:///etc/passwd",
      "app://game/../secret.txt",
      "app://game/%2e%2e/%2e%2e/etc/passwd",
      "app://game/assets%2f..%2f..%2fx",
      "app://game/a%5c..%5c..%5cx",
      "app://game/%00",
      "not a url",
    ]) {
      // Either refused, or (where the URL parser already folded the dots away) still inside.
      const file = resolveRequestPath(root, url);
      if (file !== undefined) expect(file.startsWith(`${root}/`)).toBe(true);
    }
    expect(resolveRequestPath(root, "app://other/index.html")).toBeUndefined();
    expect(resolveRequestPath(root, "https://game/index.html")).toBeUndefined();
    expect(resolveRequestPath(root, "app://game/a%5c..%5c..%5cx")).toBeUndefined();
  });
});

describe("serveFromFolder", () => {
  it("answers with the file, its type and the web release's CSP", async () => {
    const res = await serveFromFolder(root, "app://game/assets/main.js");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/javascript; charset=utf-8");
    expect(res.headers.get("content-security-policy")).toBe(CONTENT_SECURITY_POLICY);
    expect(await res.text()).toBe("export {};");
  });

  it("answers 404 for a missing file or a refused URL", async () => {
    expect((await serveFromFolder(root, "app://game/nope.js")).status).toBe(404);
    expect((await serveFromFolder(root, "app://game/../../x")).status).toBe(404);
  });

  it("knows the types a client build holds", () => {
    expect(contentType("a.glb")).toBe("model/gltf-binary");
    expect(contentType("A.PNG")).toBe("image/png");
    expect(contentType("a.woff2")).toBe("font/woff2");
    expect(contentType("a.unknown")).toBe("application/octet-stream");
  });
});

describe("Content-Security-Policy", () => {
  it("is word for word the one in the web server examples (deploy/)", () => {
    const deploy = join(__dirname, "..", "..", "deploy");
    const nginx = readFileSync(join(deploy, "nginx.conf.example"), "utf8");
    const apache = readFileSync(join(deploy, "apache.htaccess.example"), "utf8");
    expect(/Content-Security-Policy "([^"]+)"/.exec(nginx)?.[1]).toBe(CONTENT_SECURITY_POLICY);
    expect(/Content-Security-Policy "([^"]+)"/.exec(apache)?.[1]).toBe(CONTENT_SECURITY_POLICY);
    expect(CONTENT_SECURITY_POLICY).not.toMatch(/unsafe-(eval|inline)/);
  });
});

describe("isValidSave", () => {
  it("accepts the game's keys and refuses paths, odd types and huge values", () => {
    expect(isValidSave("settings.v1", "{}")).toBe(true);
    expect(isValidSave("../x", "{}")).toBe(false);
    expect(isValidSave("a/b", "{}")).toBe(false);
    expect(isValidSave("", "{}")).toBe(false);
    expect(isValidSave(1, "{}")).toBe(false);
    expect(isValidSave("k", 1)).toBe(false);
    expect(isValidSave("k", "x".repeat(1_000_001))).toBe(false);
  });
});
