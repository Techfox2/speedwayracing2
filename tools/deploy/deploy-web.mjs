#!/usr/bin/env node
// Deploys the web build (client/dist) to the owner's own server over SSH (prompt 18 part D).
//
//   pnpm deploy:web [--dry-run] [--rollback] [--skip-build] [--allow-dirty] [--keep N]
//
// Settings come from environment variables, or from a git-ignored `deploy.env` file at the
// repo root (KEY=value lines; the environment wins). Copy deploy.env.example to start:
//   DEPLOY_HOST  server name or address            (required)
//   DEPLOY_USER  SSH user                           (required)
//   DEPLOY_PATH  absolute folder on the server      (required), e.g. /var/www/game
//   DEPLOY_PORT  SSH port                           (default 22)
//   DEPLOY_KEEP  releases to keep                   (default 5)
//   DEPLOY_SSH_KEY  private key file for ssh -i     (optional; else ssh's own config/agent)
// Never commit real values (CLAUDE.md: no server addresses, user names or keys in the repo).
//
// Layout on the server (atomic releases):
//   DEPLOY_PATH/releases/<version>-<commit>/   one folder per release (the built files)
//   DEPLOY_PATH/current -> releases/<...>      the live release; the web server serves this
//   DEPLOY_PATH/.deploy-history                the releases in the order they went live
// A deploy uploads a new release folder with rsync (unchanged files are hard-linked to the
// previous release), then switches `current` with one rename, so visitors never see half a
// release; old releases beyond DEPLOY_KEEP are removed (never the live one). --rollback
// points `current` back at the release that was live before it (again: one further back).
// --dry-run prints what would run and connects to nothing.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const DIST = join(root, "client", "dist");

const { values: args } = parseArgs({
  options: {
    "dry-run": { type: "boolean", default: false },
    rollback: { type: "boolean", default: false },
    "skip-build": { type: "boolean", default: false },
    "allow-dirty": { type: "boolean", default: false },
    keep: { type: "string" },
    help: { type: "boolean", short: "h", default: false },
  },
});

if (args.help) {
  console.log(readFileSync(fileURLToPath(import.meta.url), "utf8").split("\nimport ")[0]);
  process.exit(0);
}

const dry = args["dry-run"];

function fail(message) {
  console.error(`deploy:web: ${message}`);
  process.exit(1);
}

/** KEY=value lines of deploy.env (comments and blank lines skipped; no shell expansion). */
function readEnvFile(path) {
  if (!existsSync(path)) return {};
  const out = {};
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (!m || line.trimStart().startsWith("#")) continue;
    out[m[1]] = m[2].replace(/^(["'])(.*)\1$/, "$2");
  }
  return out;
}

const file = readEnvFile(join(root, "deploy.env"));
const setting = (name, fallback) => process.env[name] ?? file[name] ?? fallback;

const config = {
  host: setting("DEPLOY_HOST"),
  user: setting("DEPLOY_USER"),
  path: setting("DEPLOY_PATH"),
  port: setting("DEPLOY_PORT", "22"),
  keep: Number(args.keep ?? setting("DEPLOY_KEEP", "5")),
  key: setting("DEPLOY_SSH_KEY"),
};

// Checked strictly: these go into remote shell commands.
const SAFE_PATH = /^\/[A-Za-z0-9._/-]*$/;
const SAFE_NAME = /^[A-Za-z0-9._-]+$/;
if (!config.host || !config.user || !config.path)
  fail("set DEPLOY_HOST, DEPLOY_USER and DEPLOY_PATH (environment or deploy.env)");
if (!SAFE_NAME.test(config.host) && !/^[0-9a-fA-F:.]+$/.test(config.host))
  fail(`DEPLOY_HOST "${config.host}" is not a plain host name or address`);
if (!SAFE_NAME.test(config.user)) fail(`DEPLOY_USER "${config.user}" is not a plain user name`);
if (!SAFE_PATH.test(config.path) || config.path === "/" || config.path.includes(".."))
  fail(`DEPLOY_PATH "${config.path}" must be an absolute folder (letters, digits, . _ - /)`);
if (!/^\d+$/.test(config.port)) fail(`DEPLOY_PORT "${config.port}" is not a number`);
if (!Number.isInteger(config.keep) || config.keep < 2) fail("DEPLOY_KEEP must be 2 or more");
const base = config.path.replace(/\/+$/, "");

/** The game's version: the one constant in shared/src/game-info.ts. */
function gameVersion() {
  const text = readFileSync(join(root, "shared", "src", "game-info.ts"), "utf8");
  const m = /GAME_VERSION = "([^"]+)"/.exec(text);
  if (!m) fail("GAME_VERSION not found in shared/src/game-info.ts");
  return m[1];
}

function git(...a) {
  const r = spawnSync("git", a, { cwd: root, encoding: "utf8" });
  if (r.status !== 0) fail(`git ${a.join(" ")} failed: ${r.stderr.trim()}`);
  return r.stdout.trim();
}

/** Runs a local command (or prints it on a dry run); returns its output. */
function run(cmd, cmdArgs, { capture = false, mayFail = false } = {}) {
  const shown = [cmd, ...cmdArgs].map((a) => (/[\s"'$]/.test(a) ? JSON.stringify(a) : a));
  if (dry) {
    console.log(`  would run: ${shown.join(" ")}`);
    return "";
  }
  console.log(`  $ ${shown.join(" ")}`);
  const r = spawnSync(cmd, cmdArgs, {
    cwd: root,
    encoding: "utf8",
    stdio: capture ? ["ignore", "pipe", "inherit"] : "inherit",
  });
  if (r.error) fail(`${cmd}: ${r.error.message}`);
  if (r.status !== 0 && !mayFail) fail(`${cmd} exited with ${r.status}`);
  return capture ? (r.stdout ?? "").trim() : "";
}

const sshArgs = [
  "-p",
  config.port,
  "-o",
  "BatchMode=yes",
  ...(config.key ? ["-i", config.key, "-o", "IdentitiesOnly=yes"] : []),
];
const target = `${config.user}@${config.host}`;
/** Runs a command on the server (POSIX sh; the paths were checked above). */
const remote = (command, options) => run("ssh", [...sshArgs, target, command], options);

/** The releases in the order they went live (oldest first), from the history file. */
function history() {
  const text = remote(`cat ${base}/.deploy-history 2>/dev/null || true`, { capture: true });
  return text.split("\n").filter((l) => SAFE_NAME.test(l));
}

/** The release `current` points at ("" if none). */
function currentRelease() {
  const link = remote(`readlink ${base}/current 2>/dev/null || true`, { capture: true });
  return link.replace(/^releases\//, "");
}

/** Points `current` at a release with one atomic rename (GNU mv -T; see the docs for BSD). */
function switchTo(release) {
  const tmp = `${base}/.current-${process.pid}`;
  remote(
    `test -f ${base}/releases/${release}/index.html && ln -sfn releases/${release} ${tmp} && mv -Tf ${tmp} ${base}/current`,
  );
}

console.log(
  `deploy:web${dry ? " (dry run: nothing is built, uploaded or changed)" : ""} → ${config.user}@${config.host}:${base} (port ${config.port})`,
);

if (args.rollback) {
  if (dry) {
    console.log("  rollback: `current` would point at the release before the live one");
    switchTo("<previous-release>");
    process.exit(0);
  }
  const live = currentRelease();
  const list = history();
  const present = new Set(remote(`ls -1 ${base}/releases`, { capture: true }).split("\n"));
  // The newest release that went live before the live one first did, and is still there:
  // rolling back twice steps back twice (it never flips between the last two releases).
  const first = list.indexOf(live);
  const before = list
    .slice(0, first < 0 ? list.length : first)
    .reverse()
    .find((r) => r !== live && present.has(r));
  if (!before) fail(`no release before "${live}" in ${base}/.deploy-history`);
  switchTo(before);
  remote(`echo ${before} >> ${base}/.deploy-history`);
  console.log(`rolled back: ${live} → ${before}`);
  process.exit(0);
}

// --- Deploy ------------------------------------------------------------------------------
const version = gameVersion();
const commit = git("rev-parse", "--short=8", "HEAD");
const dirty = git("status", "--porcelain") !== "";
if (dirty && !args["allow-dirty"]) {
  if (dry) console.log("  note: the working tree has uncommitted changes (a real deploy stops)");
  else fail("the working tree has uncommitted changes: commit first (or --allow-dirty)");
}
const release = `${version}-${commit}${dirty ? "-dirty" : ""}`;
console.log(`  release ${release}`);

if (!args["skip-build"]) run("pnpm", ["build"]);
if (!dry && !existsSync(join(DIST, "index.html"))) fail("client/dist/index.html missing");
if (dry && !existsSync(join(DIST, "index.html")))
  console.log("  note: client/dist is not built yet (pnpm build)");

const live = dry ? "" : currentRelease();
remote(`mkdir -p ${base}/releases/${release}`);
run("rsync", [
  "-rlptz",
  "--delete",
  "--chmod=D755,F644",
  ...(live && live !== release ? [`--link-dest=../${live}`] : []),
  "-e",
  ["ssh", ...sshArgs].join(" "),
  `${DIST}/`,
  `${target}:${base}/releases/${release}/`,
]);
switchTo(release);
remote(`echo ${release} >> ${base}/.deploy-history`);

// Keep the newest DEPLOY_KEEP releases from the history, and never the live one.
const keep = new Set([...new Set(history().reverse())].slice(0, config.keep));
keep.add(release);
const all = remote(`ls -1 ${base}/releases`, { capture: true }).split("\n");
const old = all.filter((r) => SAFE_NAME.test(r) && !keep.has(r));
if (old.length) remote(`cd ${base}/releases && rm -rf -- ${old.join(" ")}`);
if (dry) console.log(`  would keep the newest ${config.keep} releases`);
else console.log(`live: ${release}${old.length ? ` (removed ${old.join(", ")})` : ""}`);
