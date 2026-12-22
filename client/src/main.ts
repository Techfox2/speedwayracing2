import {
  axleSlipAngles,
  axleWearGrip,
  CALENDARS,
  type Cosmetic,
  calendarOf,
  carCount,
  DEFAULT_RACE_CONFIG,
  distanceAlongTrack,
  FIXED_DT,
  GAME_NAME,
  type GarageKey,
  type GtMakeId,
  garageKey,
  gtGridMakes,
  isGtMake,
  isSeasonOver,
  type Loadout,
  loadoutOf,
  newUnlocks,
  nextRound,
  PLAYER_ENTRANT_ID,
  type Profile,
  playerSlot,
  projectToTrack,
  type RoundSetup,
  raceSeconds,
  recordRound,
  resolveRaceConfig,
  resolveRound,
  roundSetup,
  SERIES,
  type Season,
  type SeriesId,
  STEPS_PER_SECOND,
  Surface,
  seasonStandings,
  slotResults,
  type TimeTrialKey,
  TRACK_DATA,
  timeTrialConfig,
  timeTrialId,
  tyreWearFor,
  unlockState,
} from "@game/shared";
import { GameAudio } from "./audio/audio.js";
import { raceAudioFrame } from "./audio/race-frame.js";
import { advanceClock } from "./game/fixed-step.js";
import { FrameLimiter } from "./game/frame-cap.js";
import { interpolateCar } from "./game/interpolate.js";
import { Progress, type RaceAward } from "./game/progress.js";
import { RateMeter } from "./game/rate-meter.js";
import { RaceSession } from "./game/session.js";
import {
  carNumber,
  entrantNames,
  quickRaceNames,
  setPlayerName,
  towerRows,
} from "./game/standings.js";
import { TimeTrialRun } from "./game/time-trial.js";
import { DebugHud } from "./hud/debug-hud.js";
import { formatLapTime, ordinal } from "./hud/format.js";
import { RaceMoments } from "./hud/moments.js";
import { type HudOverride, RaceHud } from "./hud/race-hud.js";
import { RaceIntro } from "./hud/race-intro.js";
import { SteadyGaps } from "./hud/steady-gaps.js";
import { createGamepadInput, GAMEPAD_SETTINGS } from "./input/gamepad.js";
import { combineInputs, type InputAction, type InputSource } from "./input/input-source.js";
import { createKeyboardInput } from "./input/keyboard.js";
import { reportingUse, watchLastDevice } from "./input/last-device.js";
import { RebindCapture } from "./input/rebind-capture.js";
import { Rumble } from "./input/rumble.js";
import { createPlatform } from "./platform/create.js";
import { prepareLook, prepareTheme } from "./render/look-assets.js";
import { type GameModels, loadGameModels } from "./render/models.js";
import { playerStyle } from "./render/player-look.js";
import { defaultQuality, type Quality } from "./render/quality.js";
import { GameRenderer, Graphics, type LookAssets } from "./render/scene.js";
import {
  ATTRACT_SHOT_SECONDS,
  attractView,
  gridView,
  introView,
  venueView,
} from "./render/venue-shots.js";
import { refreshUnits, setUiScale } from "./theme/css.js";
import { PLAYER_NUMBER } from "./theme/tokens.js";
import { AboutScreen } from "./ui/about-screen.js";
import { ChallengesScreen, challengesDone } from "./ui/challenges-screen.js";
import { ChampionshipScreen, loadSeason, saveSeason } from "./ui/championship-screen.js";
import { FirstRaceHints, HintToast, loadSeenHints, saveSeenHints } from "./ui/first-race-hints.js";
import { GarageScreen, slotCar } from "./ui/garage-screen.js";
import { HowToPlayScreen } from "./ui/how-to-play.js";
import { LoadingOverlay } from "./ui/loading-overlay.js";
import { MainMenu, type MenuItem, type MenuLink } from "./ui/main-menu.js";
import { type Backdrop, PageStack } from "./ui/page.js";
import { PauseOverlay } from "./ui/pause-overlay.js";
import {
  defaultChoices,
  lastRace,
  loadChoices,
  type RaceChoices,
  SERIES_CHOICES,
  saveChoices,
  TIME_TRIAL_CHOICES_KEY,
  withSeries,
} from "./ui/race-choices.js";
import {
  CarPage,
  lapsText,
  type RaceDraft,
  RaceEntryPage,
  type RaceMode,
  raceSummary,
  SeriesPage,
  SetupPage,
  TrackPage,
} from "./ui/race-pages.js";
import { ResultsScreen } from "./ui/results-screen.js";
import { type GameSettings, loadSettings, saveSettings } from "./ui/settings.js";
import { SettingsScreen, type SettingsValues } from "./ui/settings-screen.js";
import { TitlePage } from "./ui/title-page.js";
import { showUnsupported } from "./ui/unsupported-screen.js";
import { PlayerCard } from "./ui/xp-panel.js";
import "./style.css";

/** The results screen appears this long after the player crosses the line, s. */
const RESULTS_DELAY_SECONDS = 1.5;
/** Longest frame step the camera smoothing sees, so it does not jump after a hitch. */
const CAMERA_MAX_FRAME_SECONDS = 0.1;
/** Weight of the newest sample in the average race step time (debug overlay). */
const STEP_TIME_SMOOTHING = 0.02;
/** How often the venue's timing tower refreshes the running order, s. */
const TOWER_UPDATE_SECONDS = 0.5;

/**
 * After the player finishes a championship round, the rest of the field races on this many
 * steps per frame until every car has taken the flag (the round result needs every
 * position), at most `ROUND_FINISH_MAX_SECONDS` of race time after the player's finish.
 */
const ROUND_FINISH_STEPS_PER_FRAME = 600;
const ROUND_FINISH_MAX_SECONDS = 600;

// The browser, or the PC app's desktop platform when its bridge is there (prompt 20).
const platform = createPlatform("#app");
platform.onResize(() => {
  const { width, height } = platform.viewport();
  refreshUnits(platform.root, width, height);
});
platform.setTitle(GAME_NAME);

// Desktop browsers with WebGL2 (prompt 18 part D, open question #8): a browser without WebGL2
// gets a message instead of the game, and nothing else loads. A phone or tablet gets a message
// too, with "Play anyway" (or any key press) for one with a keyboard or a gamepad.
const device = platform.device();
if (!device.webgl2) {
  await prepareTheme();
  showUnsupported(platform.root, GAME_NAME, "webgl2");
  await new Promise<never>(() => {});
}
if (device.mobile) {
  await prepareTheme();
  await new Promise<void>((resolve) =>
    showUnsupported(platform.root, GAME_NAME, "mobile", resolve),
  );
}

// The 3D models load first, behind a loading indicator; a missing or broken file shows an
// error message instead of a blank screen.
const loading = new LoadingOverlay(platform.root, GAME_NAME);
let models: GameModels;
let look: LookAssets;
try {
  [models, look] = await Promise.all([
    loadGameModels((fraction) => loading.progress(fraction)),
    prepareLook(),
  ]);
} catch (error) {
  loading.fail(error instanceof Error ? error.message : String(error), () => platform.reload());
  throw error;
}
loading.hide();

// Sound (prompt 18 part B): every sound is synthesised, so nothing loads. The AudioContext is
// made on the first key press or click (browsers start audio only after a gesture); in the PC
// app, which has no autoplay rule, at once (prompt 20).
let settings: GameSettings = loadSettings(platform.storage);
const audio = new GameAudio(() => platform.createAudioContext(), settings);
platform.onUserGesture(() => audio.unlock());
if (!platform.audioNeedsGesture) audio.unlock();
/** Average main-thread time of the race sounds' update per frame, µs (debug, e2e). */
let audioMicroseconds = 0;

function applySettings(next: GameSettings): void {
  const before = settings;
  settings = next;
  saveSettings(platform.storage, next);
  audio.setSettings(next);
  if (next.renderScale !== before.renderScale) resizeRenderer();
  if (next.uiScale !== before.uiScale) setUiScale(platform.documentRoot, next.uiScale);
  if (next.frameCap !== before.frameCap) setFrameCap();
  if (!next.vibration) rumble?.stop();
  if (settingsScreen) settingsScreen.update(settingsValues());
}

// The race choices from the last visit, if the browser kept them (else defaults).
let choices: RaceChoices = loadChoices(
  platform.storage,
  defaultChoices(defaultQuality(platform.hardware())),
);
/** The last race driven ("Race again"); undefined for a player who has not raced yet. */
let last: RaceChoices | undefined = lastRace(platform.storage, choices);
/** The track and car of a set of choices (the lap count must be one the track offers). */
function resolveChoices(c: RaceChoices) {
  return resolveRaceConfig({
    ...DEFAULT_RACE_CONFIG,
    carClass: c.series,
    trackId: c.trackId,
    laps: c.laps,
  });
}

/**
 * What the layout test sets (prompt 22, e2e build only): the 3D drawing off (it measures the
 * HTML, at many window sizes) and values put over the HUD's own (every panel at once).
 */
const testing: { drawing: boolean; hud: HudOverride | undefined } = {
  drawing: true,
  hud: undefined,
};

let { track, params } = resolveChoices(choices);
setUiScale(platform.documentRoot, settings.uiScale);
let graphics = new Graphics(platform.root, models, choices.quality, look);
let renderer = new GameRenderer(
  track,
  platform.root,
  models,
  choices.quality,
  look,
  undefined,
  graphics,
);
const raceHud = new RaceHud(platform.root);
const debugHud = new DebugHud(platform.root);
/** Callouts for a gained place, the fastest lap, the last lap and the finish (prompt 22). */
const moments = new RaceMoments();
const steadyGaps = new SteadyGaps();
const pauseMenu = new PauseOverlay({
  resume: () => setPaused(false),
  howToPlay: () => openMenu("howToPlay"),
  settings: () => openMenu("settings"),
  retire: retireFromRound,
  endSession: endTimeTrial,
});
const fps = new RateMeter();
const stepsPerSecond = new RateMeter();

/**
 * The profile the cars are dressed from (prompt 21 part B); set once the profile is loaded
 * (the first session is made before), and whenever it changes.
 */
let carsProfile: Profile | undefined;
function loadedProfile(): Profile | undefined {
  return carsProfile;
}

/** The championship round being raced (undefined: a quick race). */
let round: { season: Season; setup: RoundSetup; finishing: boolean } | undefined;
// After `round`: newSession() sets it (the dev server runs this module unbundled, where using
// a `let` before its line throws).
let session = newSession();
let paused = false;
let accumulator = 0;
let timeScale = 1;
let stepMicroseconds = 0;
let lastFrame = platform.now();
let towerTimer = 0;

/**
 * A new race with the current choices and a fresh random seed. The seed is the one value
 * the client may take from Math.random: everything after it is deterministic (ADR 0007).
 */
function newSeed(): number {
  return Math.floor(Math.random() * 2 ** 32);
}

function newSession(): RaceSession {
  round = undefined;
  const seed = newSeed();
  const base = {
    ...DEFAULT_RACE_CONFIG,
    // The series' car class has the series' id (SRL Stock: "stock", SRL Open: "open", SRL GT:
    // "gt").
    carClass: choices.series,
    trackId: choices.trackId,
    laps: choices.laps,
    opponents: choices.opponents,
    aiDifficulty: choices.difficulty,
    tyreWear: tyreWearFor(choices.tyreWear, choices.trackId),
    seed,
  };
  // SRL GT (prompt 17): the player in the chosen make, the AI spread across the makes.
  const config =
    choices.series === "gt"
      ? {
          ...base,
          makes: gtGridMakes(carCount(base), playerSlot(base), choices.make, seed),
        }
      : base;
  const next = new RaceSession(
    config,
    track,
    params,
    quickRaceNames(config, carCount(config), playerSlot(config)),
  );
  setRaceCars(next);
  return next;
}

/** The player's garage slot in a race: the series, or in SRL GT the player's make. */
function raceGarageKey(race: RaceSession): GarageKey {
  const make = race.config.makes?.[race.playerIndex] as GtMakeId | undefined;
  return garageKey(race.config.carClass as SeriesId, make);
}

/**
 * Puts a race's cars on the track, the player's car in its garage look (prompt 21 part B).
 * `progress` is read lazily: the first session is made before the profile is loaded, and
 * then wears the default look until the game shows.
 */
function setRaceCars(race: RaceSession): void {
  const profile = loadedProfile();
  if (profile) renderer.setPlayerStyle(playerStyle(loadoutOf(profile, raceGarageKey(race))));
  renderer.setCars(carLooks(race), race.config.carClass);
  // The time trial's ghost (part D) in the player's car; none in a race.
  renderer.setGhost(race.timeTrial?.carClass, race.timeTrial?.make);
}

// --- Time trial (prompt 21 part D) ------------------------------------------------------

/** The time trial being driven, while the session is one. */
let trial: TimeTrialRun | undefined;
/** The level the player had when the time trial started (its level-up shows at the end). */
let trialLevelFrom = 0;
/** What was unlocked when the time trial started (the level-up lists what is new). */
let trialUnlocksFrom: ReturnType<typeof unlockState> | undefined;

function activeTrial(): TimeTrialRun | undefined {
  return session.timeTrial ? trial : undefined;
}

/** The time trial of the chosen track, series and (in SRL GT) make. */
function timeTrialKey(c: RaceChoices): TimeTrialKey {
  return c.series === "gt"
    ? { trackId: c.trackId, carClass: c.series, make: c.make }
    : { trackId: c.trackId, carClass: c.series };
}

/** A personal best for the track page, s. */
function personalBestSeconds(trackId: string, c: RaceChoices): number | undefined {
  const steps = progress.personalBest(timeTrialId(timeTrialKey({ ...c, trackId })));
  return steps === undefined ? undefined : steps / STEPS_PER_SECOND;
}

function startTimeTrial(chosen: RaceChoices): void {
  applyDraftAt = undefined;
  applyChoices(chosen);
  saveChoices(platform.storage, choices, { key: TIME_TRIAL_CHOICES_KEY });
  round = undefined;
  const key = timeTrialKey(choices);
  session = new RaceSession(
    timeTrialConfig(key.trackId, key.carClass, key.make),
    track,
    params,
    undefined,
    key,
  );
  trial = new TimeTrialRun(
    platform.storage,
    key,
    track,
    params,
    progress.personalBest(timeTrialId(key)),
  );
  trialLevelFrom = progress.level.level;
  trialUnlocksFrom = unlockState(progress.profile);
  setRaceCars(session);
  playerContacts = 0;
  playerOnWall = false;
  hints.reset();
  enterRace();
}

/** Takes the laps the time trial completed: personal bests, their XP and the ghost. */
function timeTrialLaps(): void {
  const run = activeTrial();
  if (!run) return;
  for (const { lap, cars } of session.takeTimeTrialLaps()) {
    const recorded = progress.recordTimeTrialLap({
      id: run.id,
      trackId: run.key.trackId,
      series: run.key.carClass as SeriesId,
      road: track.def.road !== undefined,
      steps: lap.steps,
      valid: lap.valid,
    });
    run.completeLap(lap, cars, recorded.newBest, recorded.lines, session.race.step);
  }
}

/** Ends the time trial from the pause menu: its results (the laps and the XP of its bests). */
function endTimeTrial(): void {
  if (!activeTrial()) return;
  setPaused(false);
  showResults();
}

function carLooks(race: RaceSession) {
  const grid = round?.setup.grid;
  const makes = race.config.makes;
  // SRL GT quick races (prompt 17): the first AI car of each make wears its works livery.
  const worksSeen = new Set<string>();
  return race.race.cars.map((c, i) => {
    const entrant = grid?.[i];
    const make = makes?.[i];
    const withMake = make === undefined ? {} : { make };
    if (c.driver.kind === "human") return { number: undefined, ...withMake };
    // Championship: each rival keeps its number, livery and make all season.
    if (entrant) {
      return {
        number: Number(entrant.number),
        livery: entrant.livery,
        ...withMake,
        ...(entrant.works ? { works: true } : {}),
      };
    }
    const works = make !== undefined && !worksSeen.has(make);
    if (make !== undefined) worksSeen.add(make);
    const number = Number(race.names?.[i]?.number ?? carNumber(c.id));
    return { number, ...withMake, ...(works ? { works: true } : {}) };
  });
}

/**
 * Applies the choices of the race pages: another track rebuilds the venue and puts a new grid
 * on it. The graphics preset is the settings screen's (`setQuality`), so the one in force is
 * kept: a page's copy of the choices may hold an older one.
 */
function applyChoices(fromScreen: RaceChoices): void {
  const chosen: RaceChoices = { ...fromScreen, quality: choices.quality };
  const trackChanged = chosen.trackId !== track.def.id;
  const seriesChanged = chosen.series !== choices.series;
  // SRL GT: another make puts a new grid on the track (the player's car changes).
  const makeChanged = chosen.make !== choices.make && chosen.series === "gt";
  const fieldChanged = chosen.opponents !== choices.opponents;
  choices = chosen;
  if (trackChanged || seriesChanged) {
    ({ track, params } = resolveChoices(chosen));
  }
  if (trackChanged) rebuildRenderer(chosen.quality);
  if (trackChanged || seriesChanged || makeChanged || fieldChanged) session = newSession();
}

function rebuildRenderer(quality: Quality): void {
  renderer.dispose();
  if (graphics.quality !== quality) {
    // Another preset needs another WebGL context (anti-aliasing) and other car kits.
    graphics.dispose();
    graphics = new Graphics(platform.root, models, quality, look);
  }
  renderer = new GameRenderer(track, platform.root, models, quality, look, undefined, graphics);
  setRaceCars(session);
  resizeRenderer();
  applyBackdrop(true);
  towerTimer = 0;
}

/** Sizes the picture to the window, at the render scale of the Display settings (prompt 20). */
function resizeRenderer(): void {
  if (!testing.drawing) return;
  renderer.resize(platform.viewport(), settings.renderScale);
}

/**
 * The frame-rate cap (prompt 20, Display settings). "Display" needs the display's refresh
 * rate only when the PC app runs with vsync off (else every animation frame is one refresh).
 */
const frameLimiter = new FrameLimiter();
function setFrameCap(): void {
  const vsyncOff = platform.desktop !== undefined && !platform.desktop.vsync().now;
  frameLimiter.set(settings.frameCap, vsyncOff ? (platform.desktop?.displayRefreshRate() ?? 0) : 0);
}
setFrameCap();

/**
 * The graphics preset from the settings screen (prompt 18 part C): saved with the race
 * choices, applied at once (also mid-race, from the pause menu: the race is untouched).
 */
function setQuality(quality: Quality): void {
  if (quality === choices.quality) return;
  choices = { ...choices, quality };
  draft = { ...draft, quality };
  if (last) last = { ...last, quality };
  saveChoices(platform.storage, last ?? choices, { raced: last !== undefined });
  if (renderer.quality !== quality) rebuildRenderer(quality);
}

// Leveling (prompt 21): the local profile, the player card on the main menu and the
// level-up banner after a race.
const progress = new Progress(platform.storage);
const playerCard = new PlayerCard();

function refreshPlayerCard(): void {
  carsProfile = progress.profile;
  playerCard.update(progress.profile);
  setPlayerName(progress.profile.card.name);
}
refreshPlayerCard();
// The cars on the grid in the player's garage look.
setRaceCars(session);

/**
 * Gives the race's XP once, when the results show (in a championship when the round is
 * recorded), with what a level-up on it unlocked.
 */
function awardRace(options: { championshipRound?: boolean; seasonEnd?: number } = {}): {
  readonly award: RaceAward | undefined;
  readonly unlocks: readonly Cosmetic[];
} {
  if (session.awarded) return { award: undefined, unlocks: [] };
  session.awarded = true;
  const before = unlockState(progress.profile);
  const award: RaceAward = progress.awardRace(session, options);
  refreshPlayerCard();
  return { award, unlocks: newUnlocks(before, unlockState(progress.profile)) };
}

// How to play, settings and about (prompt 18 part C): opened from the main menu or the
// pause menu, over it; while one is open it takes the menu input.
const howToPlay = new HowToPlayScreen();
/** Rebinding (prompt 20 part B): the Controls tab waits here for the next key or button. */
const capture = new RebindCapture();
const settingsScreen = new SettingsScreen(
  settingsValues(),
  (values) => {
    applySettings(values.settings);
    setQuality(values.quality);
  },
  // The Display tab: the PC app's window (a browser has none).
  { display: platform.desktop, capture },
);
// F11, Alt+Enter or the OS changed the window: the Display tab shows it.
platform.desktop?.onFullscreenChange(() => {
  settingsScreen.update(settingsValues());
});
const aboutScreen = new AboutScreen();
const challengesScreen = new ChallengesScreen();
function settingsValues(): SettingsValues {
  return { settings, quality: choices.quality };
}

function openMenu(link: Exclude<MenuLink, "quit">): void {
  if (link === "howToPlay") {
    howToPlay.prepare(settings.bindings);
    pages.open(howToPlay);
  } else if (link === "settings") {
    settingsScreen.prepare(settingsValues());
    pages.open(settingsScreen);
  } else {
    pages.open(aboutScreen);
  }
}

// First-race hints (prompt 18 part C): each shows once, remembered in the browser.
const hints = new FirstRaceHints(loadSeenHints(platform.storage));
const hintToast = new HintToast(raceHud.messages);
let hintShown: string | undefined;

/**
 * Running slowly on High or Ultra (prompt 18 part D, prompt 20): after `SLOW_SECONDS` of racing
 * under `SLOW_FPS` frames per second, suggest a lighter preset once per visit, for
 * `SLOW_NOTICE_SECONDS`.
 */
const SLOW_FPS = 40;
const SLOW_SECONDS = 10;
const SLOW_NOTICE_SECONDS = 8;
const SLOW_NOTICE: Readonly<Record<"high" | "ultra", string>> = {
  high: "Running slowly? Graphics: Low is much lighter (Settings, in the pause menu or on the main menu)",
  ultra:
    "Running slowly? Graphics: High or Low is much lighter (Settings, in the pause menu or on the main menu)",
};
const slowNotice = new HintToast(raceHud.messages, "performance-hint");
let slowFor = 0;
let slowLeft = 0;
let slowSuggested = false;

function suggestLowGraphics(racing: boolean, frameSeconds: number): void {
  const quality = renderer.quality;
  if (racing && !slowSuggested && quality !== "low") {
    // A frame cap of 30 (prompt 20) is slow on purpose: slow means well under the cap.
    const cap = settings.frameCap;
    const slow = typeof cap === "number" ? Math.min(SLOW_FPS, cap * 0.8) : SLOW_FPS;
    slowFor = fps.rate > 0 && fps.rate < slow ? slowFor + frameSeconds : 0;
    if (slowFor >= SLOW_SECONDS) {
      slowSuggested = true;
      slowLeft = SLOW_NOTICE_SECONDS;
      slowNotice.message("low-fps", SLOW_NOTICE[quality]);
    }
  }
  if (slowLeft > 0) {
    slowLeft = racing ? slowLeft - frameSeconds : 0;
    if (slowLeft <= 0) slowNotice.message(undefined);
  }
}

const championshipScreen = new ChampionshipScreen(platform.storage, {
  newSeed,
  race: raceRound,
  pickMake: (begin) => {
    beginSeason = begin;
    pages.open(carPage);
  },
});
/** SRL GT: starts the season in the make picked on the car page. */
let beginSeason: ((make: GtMakeId) => void) | undefined;
const resultsScreen = new ResultsScreen({
  onRaceAgain: () => (activeTrial() ? startTimeTrial(choices) : startRace(choices)),
  onLeave: showMenu,
  onSeason: showSeasonAfterRound,
});

// The garage (prompt 21 part B): the player's car on a turning stand in place of the race
// scene, and the player card.
const garageScreen = new GarageScreen({
  save: (profile) => {
    progress.update(profile);
    refreshPlayerCard();
  },
  preview: showOnStand,
});

function showOnStand(key: GarageKey, loadout: Loadout): void {
  const { carClass, make } = slotCar(key);
  graphics.stage.setCar({ carClass, make, style: playerStyle(loadout) });
}

function showGarage(): void {
  garageScreen.show(progress.profile, garageKey(choices.series, choices.make));
  pages.open(garageScreen);
}

// --- The way into a race (prompt 22) -------------------------------------------------------

/**
 * The race being set up. It runs ahead of `choices`: the pages show a change at once, and the
 * venue behind them follows when the player stops at a track for a moment, so stepping
 * through the tracks never waits for one to be built.
 */
let draft: RaceChoices = choices;
let draftMode: RaceMode = "race";
/** When the venue follows the draft, ms (undefined: it does already). */
let applyDraftAt: number | undefined;
const APPLY_DRAFT_MS = 180;
const raceDraft: RaceDraft = {
  get choices() {
    return draft;
  },
  get mode() {
    return draftMode;
  },
  change(next) {
    draft = next;
    applyDraftAt = platform.now() + APPLY_DRAFT_MS;
  },
};

function setDraft(next: RaceChoices, mode: RaceMode): void {
  draft = next;
  draftMode = mode;
  applyDraftAt = platform.now() + APPLY_DRAFT_MS;
}

const titlePage = new TitlePage(() => {
  anyKey = true;
});
const raceEntry = new RaceEntryPage({
  onAgain: () => startRace(last ?? draft),
  onNew: () => pages.open(seriesPage),
});
const seriesPage = new SeriesPage(
  raceDraft,
  () => {
    if (draftMode === "championship") showChampionship(draft.series);
    else pages.open(draft.series === "gt" ? carPage : trackPage);
  },
  (series) => {
    const line = seasonLine(series);
    return line[0]?.toUpperCase() + line.slice(1);
  },
);
const carPage = new CarPage(raceDraft, () => {
  if (draftMode !== "championship") {
    pages.open(trackPage);
    return;
  }
  beginSeason?.(draft.make);
  pages.back();
});
const trackPage = new TrackPage(
  raceDraft,
  () => (draftMode === "timeTrial" ? startTimeTrial(draft) : pages.open(setupPage)),
  (c) => personalBestSeconds(c.trackId, c),
);
const setupPage = new SetupPage(raceDraft, () => startRace(draft));

const mainMenu = new MainMenu({
  onItem: openItem,
  onLink: (link) => (link === "quit" ? platform.desktop?.quit() : openMenu(link)),
  line: menuLine,
  // Quit (prompt 20): in the PC app only; a browser tab is closed by the browser.
  quit: platform.desktop !== undefined,
  card: playerCard.root,
});

function openItem(item: MenuItem): void {
  if (item === "race") {
    setDraft(last ?? choices, "race");
    if (last) {
      raceEntry.prepare(last);
      pages.open(raceEntry);
    } else pages.open(seriesPage);
  } else if (item === "timeTrial") {
    setDraft(loadChoices(platform.storage, choices, TIME_TRIAL_CHOICES_KEY), "timeTrial");
    pages.open(seriesPage);
  } else if (item === "championship") {
    setDraft(withSeries(choices, championshipSeries()), "championship");
    pages.open(seriesPage);
  } else if (item === "garage") {
    showGarage();
  } else {
    challengesScreen.update(progress.challenges());
    pages.open(challengesScreen);
  }
}

const CHAMPIONSHIP_KEY = "championship.series.v1";

/** The series whose championship was open last (a new player's: the last race's). */
function championshipSeries(): SeriesId {
  let saved: string | null = null;
  try {
    saved = platform.storage.get(CHAMPIONSHIP_KEY);
  } catch {
    // Storage blocked: as for a new player.
  }
  return SERIES_CHOICES.find((s) => s === saved) ?? choices.series;
}

/** Where a series' championship stands: "round 3 of 5 · you're 2nd". */
function seasonLine(series: SeriesId): string {
  const season = loadSeason(platform.storage, series);
  const rounds = CALENDARS[series].rounds.length;
  if (!season) return `a new season of ${rounds} rounds`;
  const rank = seasonStandings(season).find((r) => r.entrant === PLAYER_ENTRANT_ID)?.rank ?? 1;
  if (isSeasonOver(season)) return `season over, you finished ${ordinal(rank)}`;
  const raced = nextRound(season);
  return raced === 0
    ? `round 1 of ${rounds} is next`
    : `round ${raced + 1} of ${rounds} · you're ${ordinal(rank)}`;
}

/** The main menu's one line about an item, as things stand now. */
function menuLine(item: MenuItem): string {
  if (item === "race")
    return last ? `Race again: ${raceSummary(last)}` : "Pick a series and a track, and go";
  if (item === "championship") {
    const series = championshipSeries();
    return `${SERIES[series].short}: ${seasonLine(series)}`;
  }
  if (item === "timeTrial") {
    const c = loadChoices(platform.storage, choices, TIME_TRIAL_CHOICES_KEY);
    const best = personalBestSeconds(c.trackId, c);
    const name = TRACK_DATA[c.trackId]?.def.name ?? "";
    return best === undefined
      ? "Alone against the clock, then against your ghost"
      : `Your best at ${name}: ${formatLapTime(best)}`;
  }
  if (item === "garage") return "Paint, number, helmet and driver card";
  const challenges = progress.challenges();
  const all = challenges.daily.length + challenges.weekly.length;
  return `${challengesDone(challenges)} of ${all} done`;
}

// --- Pages (prompt 22) -------------------------------------------------------------------

/** The menu pages over the 3D world: the one on top has the input. None during a race. */
const pages = new PageStack(platform.root, {
  reducedMotion: () => platform.reducedMotion(),
  sound: (sound) => audio.ui(sound),
  onChange: () => applyBackdrop(),
});

/** Which 3D picture is behind the page on top: the stage and its shot, or the race. */
function applyBackdrop(cut = false): void {
  const page = pages.top;
  const backdrop = page && !pages.has(pauseMenu) ? page.backdrop() : { kind: "race" as const };
  if (backdrop === undefined) return;
  const onStage = backdrop.kind === "stage" || backdrop.kind === "lineUp";
  const appears = onStage && !renderer.onStage;
  renderer.onStage = onStage;
  if (backdrop.kind === "stage") {
    // The garage sets its own car (the slot being painted).
    if (page !== garageScreen) {
      const key = backdrop.car ?? garageKey(choices.series, choices.make);
      showOnStand(key, { ...loadoutOf(progress.profile, key), ...backdrop.wear });
    }
    graphics.stage.show(backdrop.shot, cut || appears);
  } else if (backdrop.kind === "lineUp") {
    const cars = backdrop.cars.map((key) => ({
      ...slotCar(key),
      style: playerStyle(loadoutOf(progress.profile, key)),
    }));
    graphics.stage.setLineUp(cars, backdrop.focused);
  }
  if (backdrop.kind !== backdropKind) {
    // Another picture of the venue starts from its beginning; the race has its own camera.
    backdropKind = backdrop.kind;
    backdropSeconds = 0;
    renderer.setCameraOverride(undefined);
  }
  renderer.showCars = backdrop.kind !== "venue";
}

let backdropKind: Backdrop["kind"] = "stage";
let backdropSeconds = 0;
/** Where the title race's leader was when the camera now on it took over, m. */
let attractFrom = { shot: -1, s: 0 };

/** The slow cameras over the venue behind the title, the track page and the race setup. */
function moveVenueCamera(seconds: number): void {
  const still = platform.reducedMotion();
  backdropSeconds += still ? 0 : Math.min(seconds, 0.1);
  if (backdropKind === "venue") renderer.setCameraOverride(venueView(track, backdropSeconds));
  if (backdropKind === "grid")
    renderer.setCameraOverride(gridView(track, session.current, backdropSeconds));
  if (backdropKind === "attract") {
    const lead = session.standings()[0];
    const car = session.cars[lead?.carId ?? 0] ?? session.current;
    const { s, lateral } = projectToTrack(track, car.x, car.y);
    const shot = Math.floor(backdropSeconds / ATTRACT_SHOT_SECONDS);
    if (shot !== attractFrom.shot) attractFrom = { shot, s };
    renderer.setCameraOverride(
      attractView(track, { s, lateral, speed: car.speed }, backdropSeconds, attractFrom.s),
    );
  }
}

// The player's bindings are read again whenever they change (a rebind applies at once).
const lastDevice = watchLastDevice(platform.inputTarget, (device) =>
  pages.keyBar.setDevice(device),
);
const gamepadInput = reportingUse(
  createGamepadInput(
    () => platform.gamepads(),
    GAMEPAD_SETTINGS,
    () => settings.bindings,
    capture,
  ),
  () => lastDevice.gamepadUsed(),
);
const sources: InputSource[] = [
  createKeyboardInput(platform.inputTarget, () => settings.bindings, capture),
  gamepadInput,
];
/** Controller vibration (prompt 20 part B) on the pad the player drives with. */
const rumble = new Rumble(() => gamepadInput.activePad());
// Test hooks exist only in `vite build --mode e2e` (pnpm e2e); this branch and the module
// it loads are removed from the regular production build.
if (import.meta.env.MODE === "e2e") {
  const { installE2EHooks } = await import("./e2e/hooks.js");
  sources.push(
    installE2EHooks({
      track: () => track,
      params: () => session.playerParams,
      car: () => (inRace() ? session.current : undefined),
      race: () => (inRace() ? { race: session.race, index: session.playerIndex } : undefined),
      view: () => ({
        screen: inRace() ? "race" : (pages.top?.name ?? "race"),
        phase: session.race.phase,
        lapsCompleted: session.player.progress.lapsCompleted,
        result: pages.has(resultsScreen) ? session.result() : undefined,
        cars: session.race.cars.length,
        position: session.hud().position,
        classification: pages.has(resultsScreen) ? session.classification() : undefined,
        allResults: pages.has(resultsScreen) ? session.allResults() : undefined,
        seed: session.config.seed,
        trackId: session.config.trackId,
        laps: session.config.laps,
        carClass: session.config.carClass,
        makes: session.config.makes,
        playerIndex: session.playerIndex,
        tyreWear: session.config.tyreWear,
        pit: inRace() ? session.hud().pit : undefined,
        stepMicroseconds,
        steer: lastSteer,
        timeTrial: activeTrial()
          ? {
              ghost: activeTrial()?.ghostStatus,
              ghostSeconds: activeTrial()?.ghostLapSeconds,
              ghostVisible: renderer.ghostVisible,
              laps: session.timeTrialLaps.map((l) => ({
                seconds: l.steps / STEPS_PER_SECOND,
                valid: l.valid,
              })),
            }
          : undefined,
      }),
      setTimeScale: (scale) => {
        timeScale = scale;
      },
      setCamera: (view) => renderer.setCameraOverride(view ?? undefined),
      carPositions: () => renderer.carPositions(),
      playerWheels: () => renderer.carWheels(session.playerIndex),
      patchPlayerCar: (patch) => {
        const cars = session.race.cars.map((rc, i) =>
          i === session.playerIndex ? { ...rc, car: { ...rc.car, ...patch } } : rc,
        );
        session.race = { ...session.race, cars };
      },
      player: () => ({
        ...renderer.followed,
        s: distanceAlongTrack(track, session.current.x, session.current.y),
      }),
      renderStats: () => ({ ...renderer.stats(), quality: renderer.quality }),
      audio: () => ({ ...audio.state(), updateMicroseconds: audioMicroseconds }),
      renderer: () => renderer,
      setDrawing: (on) => {
        testing.drawing = on;
        if (on) resizeRenderer();
      },
      overrideHud: (values) => {
        testing.hud = values ?? undefined;
      },
      fastForward: (seconds) => {
        const until = session.race.step + seconds * STEPS_PER_SECOND;
        while (
          session.race.step < until &&
          session.race.phase !== "finished" &&
          !session.player.finished
        )
          timedStep();
        return session.player.finished || session.race.phase === "finished";
      },
    }),
  );
}
const input = combineInputs(sources);

/** A race is being driven (or is paused): the HUD's time, not the menus'. */
function inRace(): boolean {
  return pages.top === undefined || pages.has(pauseMenu);
}

/** The grid shot with the race's title, before the start lights (prompt 22). */
const intro = new RaceIntro(platform.root);
/** A key or a click arrived since the last frame: the title and the race's intro end on any. */
let anyKey = false;
platform.inputTarget.addEventListener("keydown", (event) => {
  const { key, repeat } = event as KeyboardEvent;
  // Not the keys that do something of their own (F3, F11) or that only modify others.
  if (!repeat && !/^(F\d+|Alt|Control|Meta|Shift|OS)$/.test(key)) anyKey = true;
});
platform.inputTarget.addEventListener("pointerdown", () => {
  if (intro.running) anyKey = true;
});

/** Clears the pages away and starts the race just set up. */
function enterRace(): void {
  const laps = lapsText(session.config.laps);
  intro.start(
    track.def.name,
    session.config.carClass as SeriesId,
    activeTrial()
      ? "Time trial"
      : round
        ? `Round ${round.setup.round + 1} of ${calendarOf(round.season).rounds.length} · ${laps}`
        : laps,
  );
  anyKey = false;
  playerContacts = 0;
  playerOnWall = false;
  hints.reset();
  moments.reset();
  setPaused(false);
  raceHud.setSeries(session.config.carClass as SeriesId);
  raceHud.hide();
  pages.reset();
}

/** The title over the grid ends: the race's own camera and the start lights. */
function endIntro(): void {
  intro.stop();
  renderer.setCameraOverride(undefined);
  raceHud.show();
}

/** The race just driven, for its results: where, in which car, and how the car is dressed. */
function raceForResults() {
  const series = session.config.carClass as SeriesId;
  const make = session.config.makes?.[session.playerIndex];
  const car = garageKey(series, isGtMake(make) ? make : choices.make);
  return {
    series,
    trackName: track.def.name,
    car,
    loadout: loadoutOf(progress.profile, car),
  };
}

/** The results of the race (or the time trial) just driven. */
function showResults(): void {
  raceHud.hide();
  if (activeTrial()) {
    showTimeTrialResults();
  } else {
    resultsScreen.show({
      rows: session.classification(),
      player: session.result(),
      ...raceForResults(),
      ...awardRace(),
    });
  }
  pages.reset(resultsScreen);
}

/** The time trial's results: its laps (a cut lap not counted) and the XP its bests paid. */
function showTimeTrialResults(): void {
  const run = activeTrial();
  if (!run) return;
  const laps = session.timeTrialLaps.map((l) => ({
    seconds: l.steps / STEPS_PER_SECOND,
    valid: l.valid,
  }));
  let best: number | undefined;
  laps.forEach((l, i) => {
    if (l.valid && (best === undefined || l.seconds < (laps[best]?.seconds ?? 0))) best = i;
  });
  const total = run.lines.reduce((sum, l) => sum + l.xp, 0);
  const level = progress.level.level;
  const change = {
    from: trialLevelFrom,
    to: level,
    xpBefore: progress.profile.xp - total,
    xpAfter: progress.profile.xp,
  };
  const unlocks = session.awarded
    ? []
    : newUnlocks(trialUnlocksFrom ?? unlockState(progress.profile), unlockState(progress.profile));
  session.awarded = true;
  refreshPlayerCard();
  // The time column has no race time to show: the laps driven instead.
  const rows = session
    .classification()
    .map((r) => ({ ...r, time: `${laps.length} lap${laps.length === 1 ? "" : "s"}` }));
  resultsScreen.show({
    rows,
    player: { ...session.result(), laps, bestLapIndex: best },
    ...raceForResults(),
    award: { lines: run.lines, total, change, none: undefined },
    unlocks,
    timeTrial: { best: run.hud(session.race.step, []).best },
  });
}

function setPaused(value: boolean, reason?: string): void {
  paused = value;
  input.releaseAll();
  if (value) rumble.stop();
  accumulator = 0;
  if (value) {
    // Retire (prompt 18 part C, #61): only in a championship round the player still races.
    raceHud.hide();
    pauseMenu.prepare(pauseLine(), reason, {
      retire: round !== undefined && !session.player.finished,
      endSession: activeTrial() !== undefined,
    });
    pages.reset(pauseMenu);
  } else if (pages.has(pauseMenu)) {
    raceHud.show();
    pages.reset();
  }
}

/** Where the race stands, for the pause menu: the HUD is hidden behind it. */
function pauseLine(): string {
  const hud = session.hud();
  if (activeTrial()) return `Time trial · ${track.def.name}`;
  return `P${hud.position} of ${hud.cars} · lap ${Math.min(hud.lap, hud.laps)} of ${hud.laps}`;
}

function startRace(chosen: RaceChoices): void {
  applyDraftAt = undefined;
  applyChoices(chosen);
  last = choices;
  saveChoices(platform.storage, choices);
  session = newSession();
  enterRace();
}

/** The choices' own track again after a championship round on another one. */
function leaveRound(): void {
  if (round === undefined) return;
  round = undefined;
  ({ track, params } = resolveChoices(choices));
  rebuildRenderer(choices.quality);
}

/** The main menu, coming back from a race. */
function showMenu(): void {
  leaveRound();
  session = newSession();
  setPaused(false);
  raceHud.hide();
  refreshPlayerCard();
  pages.reset(mainMenu);
}

/** The title: a race of the computer drivers on the last track (the player's car stays in). */
function showTitle(): void {
  startAttractRace();
  refreshPlayerCard();
  pages.reset(titlePage);
}

/** Seconds of the title's race driven before it shows: past the lights and the first corner. */
const ATTRACT_HEAD_START = 9;

function startAttractRace(): void {
  session = newSession();
  session.retire();
  for (let i = 0; i < ATTRACT_HEAD_START * STEPS_PER_SECOND; i++) timedStep();
  backdropSeconds = 0;
  attractFrom = { shot: -1, s: 0 };
}

/** The championship hub of a series (prompt 16 part C). */
function showChampionship(series: SeriesId): void {
  try {
    platform.storage.set(CHAMPIONSHIP_KEY, series);
  } catch {
    // Storage full or blocked: only the menu's next line is about another series.
  }
  championshipScreen.setPlayerName(progress.profile.card.name);
  championshipScreen.showHub(series, choices.make);
  pages.open(championshipScreen);
}

/** Races the season's next round: its track, grid, rivals and seed come from the season. */
function raceRound(season: Season): void {
  const setup = roundSetup(season);
  const resolved = resolveRound(setup);
  const trackChanged = resolved.track.def.id !== track.def.id;
  ({ track, params } = resolved);
  round = { season, setup, finishing: false };
  session = new RaceSession(setup.config, track, params, entrantNames(setup.grid));
  if (trackChanged) rebuildRenderer(choices.quality);
  else setRaceCars(session);
  enterRace();
}

/**
 * Retire from a championship round (prompt 18 part C, #61): the player is classified as not
 * finished (no points; the shared rules park the car in its pit box) and the field races on
 * to the flag as after a finish.
 */
function retireFromRound(): void {
  if (!round || session.player.finished) return;
  session.retire();
  setPaused(false);
}

/**
 * After the player's finish in a round: the rest of the field races on (fast) to the flag,
 * then the round is recorded and saved and its result shown.
 */
function finishRound(): void {
  if (!round) return;
  const limit =
    (session.player.finishStep ?? session.race.step) + ROUND_FINISH_MAX_SECONDS * STEPS_PER_SECOND;
  for (let i = 0; i < ROUND_FINISH_STEPS_PER_FRAME; i++) {
    if (session.race.phase === "finished" || session.race.step >= limit) break;
    timedStep();
  }
  if (session.race.phase !== "finished" && session.race.step < limit) return;
  const season = recordRound(round.season, round.setup, slotResults(session.allResults()));
  saveSeason(platform.storage, season);
  round = { ...round, season, finishing: false };
  // XP for the round, and the season-end bonus after the last one (prompt 21).
  const seasonEnd = isSeasonOver(season)
    ? seasonStandings(season).find((r) => r.entrant === PLAYER_ENTRANT_ID)?.rank
    : undefined;
  const award = awardRace({
    championshipRound: true,
    ...(seasonEnd !== undefined ? { seasonEnd } : {}),
  });
  setPaused(false);
  raceHud.hide();
  championshipScreen.setPlayerName(progress.profile.card.name);
  const result = season.results[season.results.length - 1];
  resultsScreen.show({
    rows: session.classification(),
    player: session.result(),
    ...raceForResults(),
    ...award,
    ...(result ? { round: { season, result, playerName: progress.profile.card.name } } : {}),
  });
  pages.reset(resultsScreen);
}

/** After a round's results: the season, or its end. */
function showSeasonAfterRound(): void {
  if (!round) return;
  const { season } = round;
  if (isSeasonOver(season)) championshipScreen.showFinal(season.series);
  else championshipScreen.showHub(season.series);
  pages.reset(mainMenu, championshipScreen);
}

resizeRenderer();
platform.onResize(resizeRenderer);
platform.onVisibilityChange((hidden) => {
  if (hidden && pages.top === undefined) {
    if (intro.running) endIntro();
    setPaused(true);
  }
  audio.setHidden(hidden);
});
platform.onBlur(() => input.releaseAll());

/** Contacts of the player's car so far, to shake the camera on each new one. */
let playerContacts = 0;
let playerOnWall = false;

/**
 * Kerbs rumble (prompt 14): a light camera shake while the player's car is on one, up to
 * this share of the contact shake at `KERB_RUMBLE_SPEED` m/s and above.
 */
const KERB_RUMBLE = 0.25;
const KERB_RUMBLE_SPEED = 40;

function shakeOnContact(): void {
  const contacts = session.player.contacts;
  const onWall = session.current.wallContact;
  const contact = contacts > playerContacts;
  const wallHit = onWall && !playerOnWall;
  if (contact || wallHit) renderer.bump();
  const surface = session.current.surface;
  const pace = Math.min(1, Math.abs(session.current.speed) / KERB_RUMBLE_SPEED);
  if (surface === Surface.Kerb) renderer.bump(KERB_RUMBLE * pace);
  // The pad rumbles with the same events (prompt 20 part B), if vibration is on.
  rumble.update(
    settings.vibration,
    {
      contact,
      wallHit,
      kerb: surface === Surface.Kerb ? pace : 0,
      gravel: surface === Surface.Gravel ? pace : 0,
    },
    platform.now(),
  );
  playerContacts = contacts;
  playerOnWall = onWall;
}

/** The player's steering of the last step, for the slip angles on the debug overlay. */
let lastSteer = 0;
/** The player's throttle of the last step, for the engine sound. */
let lastThrottle = 0;

/** One race step with the player's input, timed for the debug overlay. */
function timedStep(): void {
  const started = platform.now();
  const sampled = input.sample(FIXED_DT, { speed: session.current.speed });
  lastSteer = sampled.steer;
  lastThrottle = sampled.throttle;
  session.step(sampled);
  timeTrialLaps();
  const micros = (platform.now() - started) * 1000;
  stepMicroseconds =
    stepMicroseconds === 0
      ? micros
      : stepMicroseconds + (micros - stepMicroseconds) * STEP_TIME_SMOOTHING;
}

const NO_ACTIONS: ReadonlySet<InputAction> = new Set();

/** The session the race sounds belong to (a new one starts them from the grid). */
let audioSession: RaceSession | undefined;

/**
 * Race sounds while a race runs (the paused race and the fast finish of a championship round
 * are silent), the menu music elsewhere; then one frame of race sound.
 */
function updateAudio(frameSeconds: number): void {
  const racing = inRace() && !paused && round?.finishing !== true;
  audio.setMode(racing ? "race" : inRace() ? "paused" : "menu");
  if (inRace() && session !== audioSession) {
    audioSession = session;
    audio.newRace();
  }
  if (audio.racing) {
    const started = platform.now();
    audio.updateRace(
      raceAudioFrame(session, { steer: lastSteer, throttle: lastThrottle }),
      Math.min(frameSeconds, CAMERA_MAX_FRAME_SECONDS),
    );
    const micros = (platform.now() - started) * 1000;
    audioMicroseconds += (micros - audioMicroseconds) * (audioMicroseconds === 0 ? 1 : 0.05);
  }
  audio.tick();
}

function frame(): void {
  const now = platform.now();
  // The frame-rate cap (prompt 20): a frame over the cap is skipped (the race catches up on
  // its fixed step in the next one drawn).
  if (!frameLimiter.shouldDraw(now)) {
    platform.requestFrame(frame);
    return;
  }
  const frameSeconds = (now - lastFrame) / 1000;
  lastFrame = now;

  const frameActions = input.consumeActions();
  let actions = frameActions;
  if (actions.has("toggleDebug")) debugHud.toggle();
  if (actions.has("toggleStandings")) raceHud.toggleStandings();
  if (actions.has("toggleTyres")) raceHud.toggleTyres();
  if (actions.has("pitService") && inRace()) session.togglePitService();
  if (actions.has("toggleMute")) applySettings({ ...settings, muted: !settings.muted });
  let alpha = 1;
  let steps = 0;
  const pressed = anyKey || actions.size > 0;
  anyKey = false;
  // The title and the race's intro take whatever is pressed, and nothing else sees it.
  const holding = inRace() && !paused && intro.running;
  if (holding) {
    if (pressed) actions = NO_ACTIONS;
    if (!intro.update(frameSeconds * Math.min(1, timeScale), pressed)) endIntro();
    else renderer.setCameraOverride(introView(track, intro.seconds));
  }
  if (pages.top === titlePage && pressed) {
    actions = NO_ACTIONS;
    audio.ui("confirm");
    session = newSession();
    pages.reset(mainMenu);
  }
  if (applyDraftAt !== undefined && now >= applyDraftAt) {
    applyDraftAt = undefined;
    applyChoices(draft);
  }
  const top = pages.top;
  if (top) {
    // P and Start resume, as they paused (Esc is Back, which resumes too).
    if (top === pauseMenu && actions.has("pause") && !actions.has("back")) {
      audio.ui("toggle");
      setPaused(false);
    } else pages.handle(actions);
    // A test's fast clock never makes a page's own moments shorter; a stopped one holds them.
    pages.top?.tick(frameSeconds * Math.min(1, timeScale));
  }
  if (inRace() && round?.finishing) {
    finishRound();
  } else if (top === resultsScreen) {
    // The other cars race on behind the results until they have all taken the flag.
    // (A time trial stops at its results: no car races on.)
    if (pages.top === resultsScreen && session.race.phase !== "finished" && !activeTrial()) {
      const clock = advanceClock(accumulator, frameSeconds * timeScale);
      accumulator = clock.accumulator;
      alpha = clock.alpha;
      steps = clock.steps;
      for (let i = 0; i < steps; i++) timedStep();
      if (!activeTrial()) resultsScreen.update(session.classification(), session.result());
    }
  } else if (top === titlePage) {
    if (session.race.phase === "finished") startAttractRace();
    const clock = advanceClock(accumulator, frameSeconds * timeScale);
    accumulator = clock.accumulator;
    alpha = clock.alpha;
    steps = clock.steps;
    for (let i = 0; i < steps; i++) timedStep();
  } else if (top === undefined && pages.top === undefined && !holding) {
    if (actions.has("forcePause")) setPaused(true, "Controller disconnected");
    else if (actions.has("pause")) {
      audio.ui("toggle");
      setPaused(true);
    }
    if (!paused) {
      const clock = advanceClock(accumulator, frameSeconds * timeScale);
      accumulator = clock.accumulator;
      alpha = clock.alpha;
      steps = clock.steps;
      for (let i = 0; i < steps; i++) timedStep();
      shakeOnContact();
      const sinceFinish = session.secondsSinceFinish;
      // A DNF (still running when the race ended) is classified at once: no delay to wait
      // out (its secondsSinceFinish stays 0, so it waited forever before prompt 16).
      const done =
        session.player.dnf === true ||
        (sinceFinish !== undefined && sinceFinish >= RESULTS_DELAY_SECONDS);
      if (done) {
        if (round) {
          round = { ...round, finishing: true };
        } else showResults();
      }
    }
  }
  stepsPerSecond.tick(now, steps);
  fps.tick(now);

  const poses = session.cars.map((car, i) =>
    interpolateCar(session.prevCars[i] ?? car, car, alpha),
  );
  const pose = poses[session.playerIndex] ?? interpolateCar(session.prev, session.current, alpha);
  towerTimer -= frameSeconds;
  if (towerTimer <= 0) {
    towerTimer = TOWER_UPDATE_SECONDS;
    renderer.setTimingTower({
      ...towerRows(session.race, track, PLAYER_NUMBER, session.names),
      series: session.config.carClass as SeriesId,
    });
  }
  // The time trial's ghost (part D): the best lap's car at the same time into the lap.
  const run = activeTrial();
  const lapStart = session.timeTrialLapStart;
  const ghostStep = session.race.step - (lapStart ?? session.race.step);
  const ghostNow = lapStart === undefined ? undefined : run?.ghostAt(ghostStep);
  renderer.setGhostPose(
    ghostNow ? interpolateCar(run?.ghostAt(ghostStep - 1) ?? ghostNow, ghostNow, alpha) : undefined,
  );
  if (backdropKind !== "race") moveVenueCamera(frameSeconds);
  if (testing.drawing)
    renderer.render(poses, session.playerIndex, Math.min(frameSeconds, CAMERA_MAX_FRAME_SECONDS));
  updateAudio(frameSeconds);
  if (inRace()) {
    const hud = testing.hud ? { ...session.hud(), ...testing.hud } : session.hud();
    const rows = session.standings();
    if (!run && !paused && !round?.finishing && !holding) {
      if (actions.has("confirm")) moments.skip();
      moments.update(
        {
          ...hud,
          raceSeconds: raceSeconds(session.race),
          behind: rows[hud.position]?.label,
        },
        Math.min(frameSeconds, CAMERA_MAX_FRAME_SECONDS),
      );
    }
    raceHud.update({
      race: hud,
      speed: pose.speed,
      topSpeed: session.playerParams.topSpeed,
      raceSeconds: raceSeconds(session.race),
      standings: steadyGaps.rows(rows, raceSeconds(session.race)),
      moment: testing.hud?.moment ?? moments.current,
      timeTrial: run?.hud(session.race.step, session.timeTrialSplits),
    });
    if (!paused && !round?.finishing && !holding) {
      const started = hints.update(
        {
          raceSeconds: raceSeconds(session.race),
          countdown: hud.countdown,
          finished: hud.finished,
          speed: session.current.speed,
          draft: hud.draft,
          boxHint: hud.pit.boxHint,
        },
        Math.min(frameSeconds, CAMERA_MAX_FRAME_SECONDS),
        settings.hints,
      );
      if (started) saveSeenHints(platform.storage, hints.seen);
    }
  }
  const racingNow = inRace() && !paused && !round?.finishing;
  suggestLowGraphics(racingNow && session.race.phase === "racing", frameSeconds);
  const hint = racingNow ? hints.current : undefined;
  if (hint !== hintShown) {
    hintShown = hint;
    hintToast.show(hint, settings.bindings);
  }
  debugHud.update({
    speed: pose.speed,
    lateralSpeed: session.current.lateralSpeed,
    slip: axleSlipAngles(session.current, session.playerParams, lastSteer),
    stepsPerSecond: stepsPerSecond.rate,
    framesPerSecond: fps.rate,
    offTrack: session.current.surface !== Surface.Track && session.current.surface !== Surface.Kerb,
    wallContact: session.current.wallContact,
    tyres: session.current.tyreWear,
    tyreGrip: axleWearGrip(session.params, session.current.tyreWear),
    nextCheckpoint: session.player.progress.nextCheckpoint,
    checkpoints: track.checkpoints.length,
    seed: session.config.seed,
    stepMicroseconds,
    cars: session.race.cars.length,
  });
  platform.requestFrame(frame);
}

showTitle();
platform.requestFrame(frame);
