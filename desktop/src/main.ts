/**
 * The PC app's main process (prompt 20 part A, ADR 0012): one window running the same client
 * build as the web release, served from inside the app through its own `app://game/` scheme
 * (no web server, works offline), with saves as files, a remembered window, fullscreen (F11 and
 * Alt+Enter are read by the page's desktop platform, client/src/platform/desktop.ts), and Quit.
 *
 * Security (ADR 0012): the page runs sandboxed with context isolation and without Node; it
 * gets only the bridge in preload.ts, and every message from it is checked here. It may load
 * nothing from outside the app (the web release's CSP on every response, and every http(s),
 * ws(s) and file request cancelled), may not navigate away or open windows, and gets no
 * permission (camera, notifications, …). No telemetry, no updates, nothing leaves the PC.
 *
 * Command-line switches for development and the tests (unpackaged app only, except
 * --game-user-data): --client-dir=<folder> serves another client build (the e2e build);
 * --dev-server=<http://localhost:port/> loads the Vite dev server (pnpm desktop:dev);
 * --game-user-data=<folder> keeps saves and the window state in another folder.
 */
import { mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  app,
  BrowserWindow,
  type IpcMainEvent,
  ipcMain,
  Menu,
  protocol,
  screen,
  session,
  type WebContents,
} from "electron";
import { SWATCH } from "../../client/src/theme/tokens.js";
import { GAME_NAME, GAME_VERSION } from "../../shared/src/game-info.js";
import { CHANNEL, isValidSave } from "./channels.js";
import { APP_ORIGIN, APP_SCHEME, START_URL, serveFromFolder } from "./protocol.js";
import { FileStore } from "./storage.js";
import { DEFAULT_SIZE, fitToDisplays, MIN_SIZE, WindowStateStore } from "./window-state.js";

const here = dirname(fileURLToPath(import.meta.url));

/** A `--name=value` switch from the command line. */
function argument(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv.find((a) => a.startsWith(prefix))?.slice(prefix.length);
}

/** The development switches work only in an unpackaged app (never in a player's install). */
const devClientDir = app.isPackaged ? undefined : argument("client-dir");
const devServer = (() => {
  const url = app.isPackaged ? undefined : argument("dev-server");
  if (url === undefined) return undefined;
  const parsed = new URL(url);
  // Only a dev server on this computer.
  if (parsed.protocol !== "http:" || !["localhost", "127.0.0.1"].includes(parsed.hostname)) {
    throw new Error(`--dev-server must be http://localhost:<port>/, not ${url}`);
  }
  return parsed;
})();
/** The built client: copied next to this file by scripts/build.mjs. */
const clientDir = resolve(devClientDir ?? join(here, "renderer"));

// The app's name and its user-data folder (saves, window state, Chromium's cache) come from
// GAME_NAME, the one place the name is written. TODO(open-question #69): if a trademark check
// renames the game, move the old folder's `saves` over once.
app.setName(GAME_NAME);
const userData = argument("game-user-data") ?? join(app.getPath("appData"), GAME_NAME);
mkdirSync(userData, { recursive: true });
app.setPath("userData", userData);

const saves = new FileStore(join(userData, "saves"));
const windowState = new WindowStateStore(new FileStore(join(userData, "window")));
/** Vsync as this run started (Chromium reads it from the command line, before anything). */
const vsyncAtLaunch = windowState.current.vsync;
if (!vsyncAtLaunch) {
  app.commandLine.appendSwitch("disable-gpu-vsync");
  app.commandLine.appendSwitch("disable-frame-rate-limit");
}

// The game's scheme behaves like https: a secure origin with fetch (the models load by fetch).
protocol.registerSchemesAsPrivileged([
  {
    scheme: APP_SCHEME,
    privileges: { standard: true, secure: true, supportFetchAPI: true, codeCache: true },
  },
]);

/** True for the game's own pages (and the dev server in development). */
function isGameUrl(url: string): boolean {
  if (url.startsWith(`${APP_ORIGIN}/`)) return true;
  return devServer !== undefined && url.startsWith(`${devServer.origin}/`);
}

/** Requests the page may make: its own scheme, data and blob URLs, and Chromium's internals. */
function isAllowedRequest(url: string): boolean {
  if (isGameUrl(url)) return true;
  // The dev server's hot reload talks over a WebSocket on the same port (development only).
  if (devServer !== undefined && url.startsWith(`ws://${devServer.host}/`)) return true;
  const scheme = url.slice(0, url.indexOf(":") + 1);
  return ["data:", "blob:", "devtools:", "chrome-extension:", "chrome:"].includes(scheme);
}

/** A message comes from the game's page (not from anything else the window might show). */
function fromGame(event: IpcMainEvent): boolean {
  return isGameUrl(event.senderFrame?.url ?? "");
}

function lockDown(contents: WebContents): void {
  contents.setWindowOpenHandler(() => ({ action: "deny" }));
  const stay = (event: { preventDefault(): void }, url: string) => {
    if (!isGameUrl(url)) event.preventDefault();
  };
  contents.on("will-navigate", stay);
  contents.on("will-redirect", stay);
  contents.on("will-attach-webview", (event) => event.preventDefault());
}

let win: BrowserWindow | undefined;

function setFullscreen(on: boolean): void {
  if (!win || win.isDestroyed()) return;
  win.setFullScreen(on);
}

function rememberWindow(): void {
  if (!win || win.isDestroyed()) return;
  windowState.update({
    bounds: win.getNormalBounds(),
    maximized: win.isMaximized(),
    fullscreen: win.isFullScreen(),
  });
}

function createWindow(): void {
  const state = windowState.current;
  const bounds = fitToDisplays(
    state.bounds,
    screen.getAllDisplays().map((d) => d.workArea),
  );
  win = new BrowserWindow({
    title: GAME_NAME,
    ...(bounds ?? DEFAULT_SIZE),
    minWidth: MIN_SIZE.width,
    minHeight: MIN_SIZE.height,
    fullscreen: state.fullscreen,
    show: false,
    backgroundColor: `#${SWATCH.ink.toString(16).padStart(6, "0")}`,
    icon: join(here, "icon.png"),
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(here, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      nodeIntegrationInWorker: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      experimentalFeatures: false,
      spellcheck: false,
      // A desktop app has no autoplay rule: the menu music may start at once.
      autoplayPolicy: "no-user-gesture-required",
      devTools: !app.isPackaged,
    },
  });
  if (state.maximized && !state.fullscreen) win.maximize();
  win.once("ready-to-show", () => win?.show());

  const told = (on: boolean) => () => {
    win?.webContents.send(CHANNEL.fullscreenChanged, on);
    rememberWindow();
  };
  win.on("enter-full-screen", told(true));
  win.on("leave-full-screen", told(false));
  let saveTimer: NodeJS.Timeout | undefined;
  const rememberSoon = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(rememberWindow, 500);
  };
  win.on("resize", rememberSoon);
  win.on("move", rememberSoon);
  win.on("close", () => {
    clearTimeout(saveTimer);
    rememberWindow();
  });
  win.on("closed", () => {
    win = undefined;
  });

  void win.loadURL(devServer ? devServer.href : START_URL);
}

/** The bridge's messages (preload.ts); each is checked before it does anything. */
function handleBridge(): void {
  ipcMain.on(CHANNEL.loadSaves, (event) => {
    if (!fromGame(event)) {
      event.returnValue = null;
      return;
    }
    const report = saves.loadAll();
    for (const key of report.damaged) {
      console.warn(
        `save "${key}" was damaged; ${report.restored.includes(key) ? "its backup was used" : "defaults used"}`,
      );
    }
    event.returnValue = report.values;
  });
  ipcMain.on(CHANNEL.save, (event, key: unknown, value: unknown) => {
    if (!fromGame(event) || !isValidSave(key, value)) return;
    try {
      saves.set(key, value as string);
    } catch (error) {
      console.error(`could not save "${key}": ${String(error)}`);
    }
  });
  ipcMain.on(CHANNEL.getFullscreen, (event) => {
    event.returnValue = fromGame(event) && win?.isFullScreen() === true;
  });
  ipcMain.on(CHANNEL.setFullscreen, (event, on: unknown) => {
    if (fromGame(event) && typeof on === "boolean") setFullscreen(on);
  });
  ipcMain.on(CHANNEL.getVsync, (event) => {
    event.returnValue = fromGame(event)
      ? { now: vsyncAtLaunch, next: windowState.current.vsync }
      : null;
  });
  ipcMain.on(CHANNEL.setVsync, (event, on: unknown) => {
    if (fromGame(event) && typeof on === "boolean") windowState.update({ vsync: on });
  });
  ipcMain.on(CHANNEL.refreshRate, (event) => {
    event.returnValue =
      fromGame(event) && win ? screen.getDisplayMatching(win.getBounds()).displayFrequency : 0;
  });
  ipcMain.on(CHANNEL.quit, (event) => {
    if (fromGame(event)) app.quit();
  });
}

/** macOS keeps an app menu (Quit with ⌘Q, fullscreen with ⌃⌘F); Windows and Linux have none. */
function setMenu(): void {
  if (process.platform !== "darwin") {
    Menu.setApplicationMenu(null);
    return;
  }
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      { label: GAME_NAME, submenu: [{ role: "hide" }, { type: "separator" }, { role: "quit" }] },
      { role: "windowMenu", submenu: [{ role: "minimize" }, { role: "togglefullscreen" }] },
    ]),
  );
}

// One copy at a time: two would write the same save files.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
  });
  app.on("web-contents-created", (_event, contents) => lockDown(contents));
  // No spelling dictionaries: Chromium would download them from Google, and a game needs none
  // (nothing leaves the PC). Done as each session is made, before it could start a download.
  app.on("session-created", (ses) => {
    ses.setSpellCheckerEnabled(false);
    ses.setSpellCheckerDictionaryDownloadURL(`${APP_ORIGIN}/no-dictionaries/`);
  });
  app.on("window-all-closed", () => app.quit());
  app.whenReady().then(() => {
    console.log(`${GAME_NAME} ${GAME_VERSION} (Electron ${process.versions.electron})`);
    const ses = session.defaultSession;
    ses.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
    ses.setPermissionCheckHandler(() => false);
    ses.webRequest.onBeforeRequest((details, callback) => {
      callback({ cancel: !isAllowedRequest(details.url) });
    });
    protocol.handle(APP_SCHEME, (request) => serveFromFolder(clientDir, request.url));
    handleBridge();
    setMenu();
    createWindow();
  });
}
