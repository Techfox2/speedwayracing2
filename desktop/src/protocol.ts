/**
 * The game's own URL scheme in the PC app (prompt 20 part A): the built client is served from
 * inside the app as `app://game/…`, never from a web server and never as `file://` (Chromium
 * refuses ES module scripts from `file://`, ADR 0012). Every response carries the same strict
 * Content-Security-Policy as the web release (deploy/nginx.conf.example), so the PC app runs
 * the game under exactly the rules the web version does.
 *
 * Plain Node (no Electron): main.ts wires it into `protocol.handle`.
 */
import { readFile } from "node:fs/promises";
import { extname, isAbsolute, join, relative, resolve } from "node:path";

/** The scheme and host the game is served under. Neutral on purpose (CLAUDE.md name rule). */
export const APP_SCHEME = "app";
export const APP_HOST = "game";
export const APP_ORIGIN = `${APP_SCHEME}://${APP_HOST}`;
export const START_URL = `${APP_ORIGIN}/index.html`;

/**
 * The web release's Content-Security-Policy, word for word (deploy/nginx.conf.example and
 * deploy/apache.htaccess.example; protocol.test.ts checks that the three agree). Nothing
 * loads from outside the app, no inline script or style, no eval.
 */
export const CONTENT_SECURITY_POLICY =
  "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' data: blob:; media-src 'self' blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'";

/** Content types of the files a client build holds. */
const MIME: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".glb": "model/gltf-binary",
  ".wasm": "application/wasm",
  ".txt": "text/plain; charset=utf-8",
};

export function contentType(path: string): string {
  return MIME[extname(path).toLowerCase()] ?? "application/octet-stream";
}

/**
 * The file a request asks for, inside `root`, or undefined if the URL is not the game's or
 * would leave the folder (`..`, encoded slashes, another host). `/` is `index.html`.
 */
export function resolveRequestPath(root: string, url: string): string | undefined {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return undefined;
  }
  if (parsed.protocol !== `${APP_SCHEME}:` || parsed.host !== APP_HOST) return undefined;
  let pathname: string;
  try {
    pathname = decodeURIComponent(parsed.pathname);
  } catch {
    return undefined;
  }
  if (pathname.includes("\0") || pathname.includes("\\")) return undefined;
  if (pathname === "/" || pathname === "") pathname = "/index.html";
  const base = resolve(root);
  const file = resolve(join(base, pathname));
  const rel = relative(base, file);
  if (rel === "" || rel.startsWith("..") || isAbsolute(rel)) return undefined;
  return file;
}

/** Headers every response from the app's scheme carries. */
export function responseHeaders(path: string): Record<string, string> {
  return {
    "Content-Type": contentType(path),
    "Content-Security-Policy": CONTENT_SECURITY_POLICY,
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "no-cache",
  };
}

/** Answers one request from the client build in `root` (404 for anything else). */
export async function serveFromFolder(root: string, url: string): Promise<Response> {
  const file = resolveRequestPath(root, url);
  if (file === undefined) return new Response("Not found", { status: 404 });
  try {
    const body = await readFile(file);
    return new Response(body, { status: 200, headers: responseHeaders(file) });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
