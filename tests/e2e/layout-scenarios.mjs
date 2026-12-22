// The screens and states the layout test opens (layout.e2e.mjs). Each scenario drives one page
// of its own: `ready()` waits for the game and prepares it for measuring, `check(state,
// ...selectors)` measures the screens those selectors name at every window size.
import {
  CALENDARS,
  CHAMPIONSHIP_DRIVERS,
  createSeason,
  GARAGE_KEYS,
  GT_MAKE_IDS,
  newProfile,
  recordRound,
  roundSetup,
  seasonKey,
  serializeSeason,
  TRACK_LIST,
  timeTrialId,
} from "../../shared/dist/index.js";
import {
  chooseTrack,
  menuItem,
  newRace,
  onPage,
  openChampionship,
  openMenu,
  resultStage,
  setStepper,
  skipIntro,
  startTimeTrial,
  trackList,
} from "./menu.mjs";

// --- Saved data ------------------------------------------------------------------------

/** A name as long as the game allows (16 characters), wide letters included. */
const LONG_NAME = "Wilhelmina Wamme";
/** Personal bests on every track, in every series and make. */
const BESTS = Object.fromEntries(
  TRACK_LIST.flatMap((t) =>
    [
      { carClass: "stock" },
      { carClass: "open" },
      ...GT_MAKE_IDS.map((make) => ({ carClass: "gt", make })),
    ].map((k) => [
      timeTrialId({ trackId: t.def.id, ...k }),
      // 1:23.450: as wide as a lap time gets.
      { steps: 5007, day: "2026-12-01" },
    ]),
  ),
);
const NEW = newProfile();
/** XP that reaches the level cap. */
const CAP_XP = Array.from({ length: 49 }, (_, i) => 1000 + 150 * i).reduce((a, b) => a + b, 0);
const profile = (patch) => JSON.stringify({ ...NEW, ...patch });
/** Level 50 with the highest prestige, the longest name and the longest title. */
const MAX_PROFILE = profile({
  xp: CAP_XP,
  lifetimeXp: CAP_XP * 11,
  prestige: 10,
  card: { name: LONG_NAME, title: "prestige-headmaster", badge: "prestige-8" },
  timeTrial: { bests: BESTS, rewarded: [] },
});
/** Level 50 that may still prestige (the garage's Prestige row). */
const PRESTIGE_PROFILE = profile({
  xp: CAP_XP,
  lifetimeXp: CAP_XP * 3,
  prestige: 2,
  card: { name: LONG_NAME, title: "academy-graduate", badge: "laurel" },
});
/** One race short of level 50: the level-up with the most unlocks. */
const NEARLY_50 = profile({
  xp: CAP_XP - 40,
  lifetimeXp: CAP_XP - 40,
  card: { name: LONG_NAME, title: "pacesetter", badge: "wing" },
});
const PROFILES = { "level 1": profile({}), "level 50": MAX_PROFILE };

/** A season of `series` with `raced` rounds recorded (a made-up order that changes). */
function season(series, raced, make) {
  let s = createSeason(series, "medium", 1234, true, make);
  for (let r = 0; r < raced; r++) {
    const setup = roundSetup(s);
    const n = setup.grid.length;
    const results = setup.grid.map((_, slot) => ({
      slot,
      position: ((slot * 5 + r * 3) % n) + 1,
      finished: (slot + r) % 9 !== 0,
      bestLap: 63.4 + ((slot * 7 + r) % n) * 0.1,
      bestLapAt: 60,
    }));
    s = recordRound(s, setup, results);
  }
  return s;
}
const choices = (patch) =>
  JSON.stringify({
    series: "stock",
    make: "cft",
    trackId: "proving-oval",
    laps: 3,
    opponents: 11,
    difficulty: "medium",
    tyreWear: "normal",
    quality: "low",
    ...patch,
  });
const TRACK_FOR = {
  stock: "larkmoor-superspeedway",
  open: "larkmoor-superspeedway",
  gt: "copperbeck-ridge",
};

// --- Steps the scenarios share -----------------------------------------------------------

const S = (name) => `[data-screen="${name}"]`;
const click = (page, selector) => page.locator(selector).first().click();

/** In the page: the PC app's bridge, faked (Quit and the Display settings show). */
function fakeDesktop() {
  window.desktopBridge = {
    version: 1,
    os: "windows",
    loadSaves: () => Object.fromEntries(Object.entries(localStorage)),
    save: (k, v) => localStorage.setItem(k, v),
    isFullscreen: () => false,
    setFullscreen: () => {},
    onFullscreenChange: () => {},
    vsync: () => ({ now: true, next: false }),
    setVsync: () => {},
    displayRefreshRate: () => 144,
    quit: () => {},
  };
}

/** The main menu's "Race again": the race in the saved choices. */
async function raceAgain(page) {
  await menuItem(page, "race");
  await onPage(page, "race-entry");
  await click(page, `${S("race-entry")} [data-action="again"]`);
}

/** Starts the race with the autopilot and runs it `seconds` on. */
async function race(page, start, seconds) {
  await page.evaluate(() => window.__gameE2E.setAutopilot(true));
  await start();
  await skipIntro(page);
  if (seconds > 0) await page.evaluate((s) => window.__gameE2E.fastForward(s), seconds);
}

/**
 * The race under way → its results, stage by stage. The first stage ends by itself: time
 * stands still while it is measured.
 */
async function results(page, check) {
  await page.evaluate(() => window.__gameE2E.fastForward(1200));
  await page.waitForFunction(
    () => {
      if (window.__gameE2E.view().screen !== "results") return false;
      window.__gameE2E.setTimeScale(0);
      return true;
    },
    null,
    { timeout: 120_000 },
  );
  await check("results: the place", S("results"));
  await page.evaluate(() => window.__gameE2E.setTimeScale(1));
  await resultStage(page, "order");
  for (let last = false; !last; ) {
    const stage = await page.locator(S("results")).getAttribute("data-stage");
    await resultStage(page, stage);
    await check(`results: ${stage}`, S("results"));
    last = (await page.locator(S("results")).getAttribute("data-last")) === "true";
    if (!last) await click(page, `${S("results")} [data-action="continue"]`);
  }
}

/** The longest of the track-limit banners (client/src/hud/format.ts, trackLimitMessage). */
const LIMITS_MESSAGE = "⚠ TRACK LIMITS · +5 S PENALTY";

/** Every HUD panel at once: the values put over the race's own. */
const FULL_HUD = {
  position: 12,
  cars: 12,
  lap: 20,
  laps: 20,
  currentLap: 83.456,
  lastLap: 83.456,
  lastLapValid: false,
  bestLap: 81.234,
  draft: 1,
  tyres: { fl: 0.81, fr: 0.93, rl: 0.72, rr: 0.88 },
  limitsMessage: LIMITS_MESSAGE,
  penaltySeconds: 15,
  lapTimes: true,
  moment: { kind: "place", title: "Up to 12th", text: "Past Marsh-Quayle" },
};
const PIT = {
  available: true,
  limiter: true,
  service: "four",
  rightAllowed: true,
  serviceLeft: 7.4,
  serviceTotal: 9,
  stops: 1,
  boxHint: false,
};
/** HUD states: name and the values over the race's own. */
const HUD_STATES = [
  ["everything, in the pits", { ...FULL_HUD, pit: { ...PIT, phase: "service" } }],
  ["everything, box this lap", { ...FULL_HUD, pit: { ...PIT, phase: "out", boxHint: true } }],
  [
    "quiet",
    {
      position: 7,
      tyres: { fl: 0, fr: 0, rl: 0, rr: 0 },
      draft: 0,
      lapTimes: false,
      pit: { ...PIT, phase: "out" },
    },
  ],
  ["wrong way", { ...FULL_HUD, wrongWay: true, pit: { ...PIT, phase: "stopping" } }],
  // No track-limits banner here: nobody can have cut a corner on the grid.
  [
    "countdown",
    { ...FULL_HUD, countdown: 3, limitsMessage: undefined, pit: { ...PIT, phase: "out" } },
  ],
];
const setHud = (page, values) => page.evaluate((v) => window.__gameE2E.overrideHud(v), values);

// --- The scenarios ------------------------------------------------------------------------

export const scenarios = [];

for (const [who, saved] of Object.entries(PROFILES)) {
  scenarios.push({
    name: `title and main menu, ${who}`,
    storage: {
      profile: saved,
      // The longest race line: SRL GT, the longest make and track name.
      ...(who === "level 1"
        ? {}
        : { "race-choices.v1": choices({ series: "gt", trackId: "copperbeck-ridge" }) }),
    },
    async run({ page, check, ready }) {
      await ready({ title: true });
      await check("title", S("title"));
      await openMenu(page);
      for (const item of ["race", "championship", "timeTrial", "garage", "challenges", "about"]) {
        await page.hover(`${S("menu")} [data-action="${item}"]`);
        await check(`${item} focused`, S("menu"));
      }
      if (who === "level 1") return;
      await menuItem(page, "race");
      await onPage(page, "race-entry");
      await check("race again", S("race-entry"));
      await page.keyboard.press("ArrowDown");
      await check("new race", S("race-entry"));
    },
  });
}

for (const series of ["stock", "open", "gt"]) {
  scenarios.push({
    name: `the way into a race, ${series}`,
    storage: { profile: MAX_PROFILE },
    async run({ page, check, ready }) {
      await ready();
      await newRace(page);
      await page.hover(`${S("series")} [data-value="${series}"]`);
      await check("series", S("series"));
      await page.click(`${S("series")} [data-value="${series}"]`);
      if (series === "gt") {
        await onPage(page, "car");
        for (const make of GT_MAKE_IDS) {
          await page.hover(`${S("car")} [data-value="${make}"]`);
          await check(`car ${make}`, S("car"));
        }
        await page.click(`${S("car")} [data-value="brennvik"]`);
      }
      await onPage(page, "track");
      for (const t of await trackList(page)) {
        await chooseTrack(page, t);
        await check(`track ${t}`, S("track"));
      }
      await page.click(`${S("track")} [data-option="track"]`);
      await onPage(page, "setup");
      await check("setup", S("setup"));
      for (const option of ["laps", "opponents", "difficulty", "tyreWear"]) {
        await setStepper(page, option, "last");
        await page.hover(`${S("setup")} [data-option="${option}"]`);
        await check(`setup, ${option}`, S("setup"));
      }
    },
  });
}

scenarios.push({
  name: "menu and settings, PC app",
  storage: {
    profile: MAX_PROFILE,
    "race-choices.v1": choices({ series: "gt", trackId: "copperbeck-ridge" }),
  },
  init: fakeDesktop,
  async run({ page, check, ready }) {
    await ready();
    await check("menu with Quit", S("menu"));
    await click(page, `${S("menu")} [data-action="settings"]`);
    await click(page, `${S("settings")} [data-tab="display"]`);
    await check("Display", S("settings"));
    await click(page, `${S("settings")} [data-option="vsync"] [data-value="true"]`);
    await check("Display, vsync after a restart", S("settings"));
  },
});

for (const [who, saved] of Object.entries({ ...PROFILES, "can prestige": PRESTIGE_PROFILE })) {
  scenarios.push({
    name: `garage, ${who}`,
    storage: { profile: saved },
    async run({ page, check, ready }) {
      await ready();
      await click(page, `${S("menu")} [data-action="garage"]`);
      const G = S("garage");
      const open = (category) => click(page, `${G} [data-category="${category}"]`);
      const next = page.locator(`${G} [data-action="tiles-on"]`);
      /** Every page of the tiles that are open. */
      const tiles = async (what) => {
        for (let i = 1; ; i++) {
          await check(`${what}, page ${i}`, G);
          if (!(await next.isVisible()) || (await next.isDisabled())) return;
          await next.click();
        }
      };
      await open("slot");
      for (const key of GARAGE_KEYS) {
        const tile = page.locator(`${G} .tile[data-value="${key}"]`);
        if ((await tile.count()) === 0) await next.click();
        await tile.click();
        await check(`car ${key}`, G);
      }
      for (const kind of ["paint", "pattern", "number", "helmet", "sponsor"]) {
        await open(kind);
        await tiles(kind);
      }
      await open("driver");
      await check("driver", G);
      for (const card of ["title", "badge"]) {
        await click(page, `${G} .tile[data-value="${card}"]`);
        await tiles(card);
        await page.keyboard.press("Escape");
      }
      await page.locator('[data-field="name-input"]').fill("<b>");
      await page.locator('[data-field="name-input"]').press("Enter");
      await check("a refused name", G);
      if (who === "can prestige") {
        await click(page, `${G} .tile[data-value="prestige"]`);
        await check("prestige asked", G);
      }
    },
  });
}

scenarios.push({
  name: "challenges",
  storage: { profile: MAX_PROFILE },
  async run({ page, check, ready }) {
    await ready();
    await click(page, `${S("menu")} [data-action="challenges"]`);
    await check("today", S("challenges"));
  },
});

scenarios.push({
  name: "settings",
  storage: { profile: MAX_PROFILE },
  async run({ page, check, ready, frames }) {
    await ready();
    await click(page, `${S("menu")} [data-action="settings"]`);
    await check("General", S("settings"));
    await click(page, `${S("settings")} [data-tab="controls"]`);
    await check("Controls", S("settings"));
    await click(page, `${S("settings")} [data-binding="steerLeft"] [data-cell="0"]`);
    await check("a rebind in progress", S("settings"));
    await page.keyboard.press("KeyW");
    await frames(3);
    await check("a key swapped", S("settings"));
    await click(page, `${S("settings")} [data-binding="steerLeft"] [data-cell="1"]`);
    await page.keyboard.press("Numpad4");
    await frames(3);
    await check("a long key name", S("settings"));
    await click(page, `${S("settings")} [data-binding="brake"] [data-cell="0"]`);
    await page.keyboard.press("F11");
    await frames(3);
    await check("a refused key", S("settings"));
  },
});

scenarios.push({
  name: "how to play and about",
  storage: { profile: MAX_PROFILE },
  async run({ page, check, ready }) {
    await ready();
    await click(page, `${S("menu")} [data-action="howToPlay"]`);
    for (let i = 0; i < 4; i++) {
      await click(page, `${S("how-to-play")} [data-page="${i}"]`);
      await check(`how to play, page ${i + 1}`, S("how-to-play"));
    }
    await page.keyboard.press("Escape");
    await click(page, `${S("menu")} [data-action="about"]`);
    await check("about", S("about"));
  },
});

for (const series of ["stock", "open", "gt"]) {
  const drivers = CHAMPIONSHIP_DRIVERS[series]
    .map((d) => d.name)
    .sort((a, b) => b.length - a.length);
  scenarios.push({
    name: `championship, ${series}`,
    storage: {
      profile: NEARLY_50,
      "race-choices.v1": choices({ series, trackId: TRACK_FOR[series], laps: 3 }),
    },
    async run({ page, check, ready, fail }) {
      const C = S("championship");
      const open = async () => {
        await ready();
        await openChampionship(page, series);
      };
      const load = async (saved) => {
        await page.evaluate(
          ([k, v]) => localStorage.setItem(k, v),
          [seasonKey(series), serializeSeason(saved)],
        );
        await page.reload();
        await open();
      };
      await open();
      await check("before the season", C);
      // One round short of the end: the last round raced gives the longest tables.
      await load(season(series, 1, "brennvik"));
      await check("after round 1", C);
      await click(page, `${C} [data-action="new-season"]`);
      await check("start over?", C);
      await load(season(series, CALENDARS[series].rounds.length - 1, "brennvik"));
      await check("before the last round", C);
      await click(page, `${C} [data-action="standings"]`);
      const names = await page.locator(C).textContent();
      if (!names?.includes(drivers[0])) fail(`${drivers[0]} is not on the standings`);
      await check("the full standings", C);
      await page.keyboard.press("Escape");
      // The last round: its HUD with the longest names, the pause menu, retire, the result.
      await race(page, () => click(page, `${C} [data-action="race-round"]`), 40);
      for (const [state, values] of HUD_STATES) {
        await setHud(page, values);
        await check(`race HUD: ${state}`, ".race-hud", '[data-field="first-race-hint"]');
      }
      await setHud(page, null);
      await page.keyboard.press("Escape");
      await page.locator(S("pause")).waitFor({ state: "visible" });
      await check("paused in a round", S("pause"));
      await click(page, `${S("pause")} [data-action="retire"]`);
      await check("retire?", S("pause"));
      await click(page, `${S("pause")} [data-action="keep-racing"]`);
      await page.keyboard.press("Escape");
      await results(page, check);
      await click(page, `${S("results")} [data-action="season"]`);
      await page.locator(C).waitFor({ state: "visible" });
      await check("the season's end", C);
      await page.keyboard.press("Escape");
      await check("the hub after the season", C);
    },
  });
}

for (const series of ["stock", "open", "gt"]) {
  scenarios.push({
    name: `race and results, ${series}`,
    storage: {
      profile: series === "open" ? profile({}) : NEARLY_50,
      "race-choices.v1": choices({
        series,
        trackId: series === "gt" ? "copperbeck-ridge" : "proving-oval",
        laps: { stock: 3, open: 4, gt: 1 }[series],
      }),
    },
    async run({ page, check, ready }) {
      await ready();
      // The title over the grid, held while it is measured.
      await page.evaluate(() => window.__gameE2E.setTimeScale(0));
      await raceAgain(page);
      await page.locator(S("intro")).waitFor({ state: "visible" });
      await check("intro", S("intro"));
      await page.evaluate(() => {
        window.__gameE2E.setTimeScale(1);
        window.__gameE2E.setAutopilot(true);
      });
      await skipIntro(page);
      await check("on the grid", ".race-hud", '[data-field="first-race-hint"]');
      await page.evaluate(() => window.__gameE2E.fastForward(20));
      for (const [state, values] of HUD_STATES) {
        await setHud(page, values);
        await check(`race HUD: ${state}`, ".race-hud", '[data-field="first-race-hint"]');
      }
      await setHud(page, null);
      await page.keyboard.press("Escape");
      await page.locator(S("pause")).waitFor({ state: "visible" });
      await check("paused", S("pause"));
      await page.keyboard.press("Escape");
      await results(page, check);
    },
  });
}

scenarios.push({
  name: "time trial",
  storage: {
    profile: MAX_PROFILE,
    "race-choices.v1": choices({ series: "gt", make: "brennvik", trackId: "proving-oval" }),
  },
  async run({ page, check, ready }) {
    await ready();
    await race(page, () => startTimeTrial(page, { series: "gt", make: "brennvik" }), 60);
    // Alone on the track: no standings.
    await setHud(page, { ...FULL_HUD, position: 1, cars: 1, moment: undefined });
    await check("race HUD: everything", ".race-hud", '[data-field="first-race-hint"]');
    await setHud(page, null);
    await page.keyboard.press("Escape");
    await page.locator(S("pause")).waitFor({ state: "visible" });
    await check("paused", S("pause"));
    await click(page, `${S("pause")} [data-action="endSession"]`);
    await page.locator(S("results")).waitFor({ state: "visible" });
    await resultStage(page, "order");
    await check("results: the laps", S("results"));
    await resultStage(page, "last");
    await check("results: last", S("results"));
  },
});

scenarios.push({
  name: "loading failed",
  // The failed model is this scenario's point: the page reports it as an error.
  pageErrors: true,
  routes: [[/car_stock_01.*\.glb$/, (route) => route.abort()]],
  async run({ page, check }) {
    await page.locator(S("error")).waitFor({ state: "visible", timeout: 60_000 });
    await check("a missing model", S("error"));
  },
});

scenarios.push({
  name: "unsupported device",
  init: () => {
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
      return type === "webgl2" ? null : real.call(this, type, ...rest);
    };
  },
  async run({ page, check }) {
    await page.locator(S("unsupported")).waitFor({ state: "visible", timeout: 60_000 });
    await check("no WebGL2", S("unsupported"));
  },
});
