import {
  axleSlipAngles,
  axleWearGrip,
  carCount,
  DEFAULT_RACE_CONFIG,
  distanceAlongTrack,
  FIXED_DT,
  GAME_NAME,
  type GarageKey,
  type GtMakeId,
  garageKey,
  gtGridMakes,
  isSeasonOver,
  loadoutOf,
  newUnlocks,
  PLAYER_ENTRANT_ID,
  type Profile,
  playerSlot,
  type RoundSetup,
  raceSeconds,
  recordRound,
  resolveRaceConfig,
  resolveRound,
  roundSetup,
  type Season,
  type SeriesId,
  STEPS_PER_SECOND,
  Surface,
  seasonStandings,
  slotResults,
  type TimeTrialKey,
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
import { type RaceHudData, RaceSession } from "./game/session.js";
import { carNumber, entrantNames, setPlayerName, towerRows } from "./game/standings.js";
import { TimeTrialRun } from "./game/time-trial.js";
import { DebugHud } from "./hud/debug-hud.js";
import { RaceHud } from "./hud/race-hud.js";
import { driveKeysText } from "./input/bindings.js";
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
import { refreshUnits, setUiScale } from "./theme/css.js";
import { PLAYER_NUMBER } from "./theme/tokens.js";
import { AboutScreen } from "./ui/about-screen.js";
import { ChallengesScreen, challengesDone } from "./ui/challenges-screen.js";
import { ChampionshipScreen, saveSeason } from "./ui/championship-screen.js";
import { FirstRaceHints, HintToast, loadSeenHints, saveSeenHints } from "./ui/first-race-hints.js";
import { GarageScreen, slotCar } from "./ui/garage-screen.js";
import { HowToPlayScreen } from "./ui/how-to-play.js";
import { LoadingOverlay } from "./ui/loading-overlay.js";
import { PageStack } from "./ui/page.js";
import { PauseOverlay } from "./ui/pause-overlay.js";
import { defaultChoices, loadChoices, type RaceChoices, saveChoices } from "./ui/race-choices.js";
import { ResultsScreen } from "./ui/results-screen.js";
import { type GameSettings, loadSettings, saveSettings } from "./ui/settings.js";
import { SettingsScreen, type SettingsValues } from "./ui/settings-screen.js";
import { type StartLink, StartScreen } from "./ui/start-screen.js";
import { showUnsupported } from "./ui/unsupported-screen.js";
import { LevelUpBanner, PlayerCard, unlockLabel } from "./ui/xp-panel.js";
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
  if (next.bindings !== before.bindings) startScreen?.setDriveKeys(driveKeysText(next.bindings));
  if (!next.vibration) rumble?.stop();
  if (settingsScreen) settingsScreen.update(settingsValues());
}

// The start-screen choices from the last visit, if the browser kept them (else defaults).
let choices: RaceChoices = loadChoices(
  platform.storage,
  defaultChoices(defaultQuality(platform.hardware())),
);
/** The track and car of the chosen race (the track changes on the start screen). */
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
const testing: { drawing: boolean; hud: Partial<RaceHudData> | undefined } = {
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
  const next = new RaceSession(config, track, params);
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
 * then wears the default look until the start screen shows.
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

/** A personal best for the start screen's track cards, s. */
function personalBestSeconds(trackId: string, c: RaceChoices): number | undefined {
  const steps = progress.personalBest(timeTrialId(timeTrialKey({ ...c, trackId })));
  return steps === undefined ? undefined : steps / STEPS_PER_SECOND;
}

function startTimeTrial(chosen: RaceChoices): void {
  applyChoices(chosen);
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
    return { number: carNumber(c.id), ...withMake, ...(works ? { works: true } : {}) };
  });
}

/**
 * Applies new start-screen choices: another track rebuilds the venue and puts a new grid on
 * it. The choices are remembered for the next visit. The graphics preset is not the start
 * screen's any more (the settings screen sets it since prompt 18 part C, `setQuality`), so the
 * one in force is kept: the start screen's copy of the choices may hold an older one.
 */
function applyChoices(fromScreen: RaceChoices): void {
  const chosen: RaceChoices = { ...fromScreen, quality: choices.quality };
  const trackChanged = chosen.trackId !== track.def.id;
  const seriesChanged = chosen.series !== choices.series;
  // SRL GT: another make puts a new grid on the track (the player's car changes).
  const makeChanged = chosen.make !== choices.make && chosen.series === "gt";
  choices = chosen;
  saveChoices(platform.storage, chosen);
  if (trackChanged || seriesChanged) {
    ({ track, params } = resolveChoices(chosen));
  }
  if (trackChanged) rebuildRenderer(chosen.quality);
  if (trackChanged || seriesChanged || makeChanged) session = newSession();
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
  saveChoices(platform.storage, choices);
  if (renderer.quality !== quality) rebuildRenderer(quality);
}

const startScreen = new StartScreen(
  GAME_NAME,
  choices,
  startRace,
  applyChoices,
  showChampionship,
  (link) => (link === "garage" ? showGarage() : openMenu(link)),
  // Quit (prompt 20): in the PC app only; a browser tab is closed by the browser.
  platform.desktop ? () => platform.desktop?.quit() : undefined,
  // Time trial (prompt 21 part D): alone on the chosen track, in the chosen car.
  (chosen) => startTimeTrial(chosen),
);
startScreen.setDriveKeys(driveKeysText(settings.bindings));

// Leveling (prompt 21): the local profile, the player card on the start screen and the
// level-up banner after a race.
const progress = new Progress(platform.storage);
const playerCard = new PlayerCard();
startScreen.addToHead(playerCard.root);
const levelUp = new LevelUpBanner(platform.root);

function refreshPlayerCard(): void {
  carsProfile = progress.profile;
  playerCard.update(progress.profile);
  setPlayerName(progress.profile.card.name);
  // Today's challenges (part C): the button shows how many of the six are done.
  const challenges = progress.challenges();
  startScreen.setLinkText(
    "challenges",
    `Challenges ${challengesDone(challenges)}/${challenges.daily.length + challenges.weekly.length}`,
  );
  // Personal bests (part D) on the track cards.
  startScreen.setPersonalBests(personalBestSeconds);
}
refreshPlayerCard();
// The cars on the start screen's grid in the player's garage look.
setRaceCars(session);

/**
 * Gives the race's XP once (quick race: when the results show; championship: when the round
 * is recorded) and shows the level-up banner if the player levelled up.
 */
function awardRace(options: { championshipRound?: boolean; seasonEnd?: number } = {}) {
  if (session.awarded) return undefined;
  session.awarded = true;
  const before = unlockState(progress.profile);
  const award: RaceAward = progress.awardRace(session, options);
  if (award.change.to > award.change.from) {
    const unlocked = newUnlocks(before, unlockState(progress.profile)).map(unlockLabel);
    levelUp.show(award.change.to, unlocked);
  }
  refreshPlayerCard();
  return award;
}

// How to play, settings and about (prompt 18 part C): opened from the start screen or the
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

function openMenu(link: Exclude<StartLink, "garage">): void {
  if (link === "howToPlay") {
    howToPlay.prepare(settings.bindings);
    pages.open(howToPlay);
  } else if (link === "settings") {
    settingsScreen.prepare(settingsValues());
    pages.open(settingsScreen);
  } else if (link === "challenges") {
    challengesScreen.update(progress.challenges());
    pages.open(challengesScreen);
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
  high: "Running slowly? Graphics: Low is much lighter (Settings, in the pause menu or on the start screen)",
  ultra:
    "Running slowly? Graphics: High or Low is much lighter (Settings, in the pause menu or on the start screen)",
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

const championshipScreen = new ChampionshipScreen(platform.storage, newSeed, raceRound);
const resultsScreen = new ResultsScreen(
  () => (activeTrial() ? startTimeTrial(choices) : startRace(choices)),
  showStart,
);

// The garage (prompt 21 part B): the player's car on a turning stand in place of the race
// scene, and the player card.
const garageScreen = new GarageScreen({
  save: (profile) => {
    progress.update(profile);
    refreshPlayerCard();
  },
  preview: (key, profile) => showOnStand(key, profile),
});

function showOnStand(key: GarageKey, profile: Profile): void {
  const { carClass, make } = slotCar(key);
  graphics.stage.setCar({ carClass, make, style: playerStyle(loadoutOf(profile, key)) });
}

/** The player's car of the chosen series (and make) on the stage's stand. */
function showChosenCar(): void {
  showOnStand(garageKey(choices.series, choices.make), progress.profile);
}

function showGarage(): void {
  applyChoices(startScreen.current);
  garageScreen.show(progress.profile, garageKey(choices.series, choices.make));
  pages.open(garageScreen);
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
    if (page !== garageScreen) showChosenCar();
    graphics.stage.show(backdrop.shot, cut || appears);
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

/** Clears the pages away and starts the race just set up. */
function enterRace(): void {
  playerContacts = 0;
  playerOnWall = false;
  hints.reset();
  setPaused(false);
  raceHud.setSeries(session.config.carClass as SeriesId);
  raceHud.show();
  pages.reset();
}

/** The results of the race (or the time trial) just driven. */
function showResults(): void {
  raceHud.hide();
  if (activeTrial()) {
    showTimeTrialResults();
  } else {
    const award = awardRace();
    resultsScreen.show(
      session.classification(),
      session.result(),
      session.config.carClass as SeriesId,
      award,
    );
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
  if (!session.awarded && change.to > change.from) {
    levelUp.show(
      change.to,
      newUnlocks(
        trialUnlocksFrom ?? unlockState(progress.profile),
        unlockState(progress.profile),
      ).map(unlockLabel),
    );
  }
  session.awarded = true;
  refreshPlayerCard();
  // The time column has no race time to show: the laps driven instead.
  const rows = session
    .classification()
    .map((r) => ({ ...r, time: `${laps.length} lap${laps.length === 1 ? "" : "s"}` }));
  resultsScreen.show(
    rows,
    { ...session.result(), laps, bestLapIndex: best },
    session.config.carClass as SeriesId,
    { lines: run.lines, total, change, none: undefined },
    { timeTrial: { best: run.hud(session.race.step, []).best } },
  );
}

function setPaused(value: boolean, reason?: string): void {
  paused = value;
  input.releaseAll();
  if (value) rumble.stop();
  accumulator = 0;
  if (value) {
    // Retire (prompt 18 part C, #61): only in a championship round the player still races.
    pauseMenu.prepare(reason, {
      retire: round !== undefined && !session.player.finished,
      endSession: activeTrial() !== undefined,
    });
    pages.reset(pauseMenu);
  } else if (pages.has(pauseMenu)) pages.reset();
}

function startRace(chosen: RaceChoices): void {
  applyChoices(chosen);
  session = newSession();
  enterRace();
}

function showStart(): void {
  if (round !== undefined) {
    // Back from a championship: the start screen's track again.
    ({ track, params } = resolveChoices(choices));
    rebuildRenderer(choices.quality);
  }
  session = newSession();
  setPaused(false);
  raceHud.hide();
  refreshPlayerCard();
  pages.reset(startScreen);
}

/** The championship hub of the chosen series (prompt 16 part C). */
function showChampionship(chosen: RaceChoices): void {
  applyChoices(chosen);
  championshipScreen.setPlayerName(progress.profile.card.name);
  championshipScreen.showHub(chosen.series, chosen.make);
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
  championshipScreen.showRound(season, award);
  pages.reset(startScreen, championshipScreen);
}

resizeRenderer();
platform.onResize(resizeRenderer);
platform.onVisibilityChange((hidden) => {
  if (hidden && pages.top === undefined) setPaused(true);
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
  if (levelUp.update(frameActions, frameSeconds)) {
    // The level-up banner takes the input while it shows (any confirm or back skips it); the
    // screens behind it run on without input.
    actions = NO_ACTIONS;
  }
  const top = pages.top;
  if (top) {
    // P and Start resume, as they paused (Esc is Back, which resumes too).
    if (top === pauseMenu && actions.has("pause") && !actions.has("back")) {
      audio.ui("toggle");
      setPaused(false);
    } else pages.handle(actions);
    pages.top?.tick(frameSeconds);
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
  } else if (top === undefined && pages.top === undefined) {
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
  if (testing.drawing)
    renderer.render(poses, session.playerIndex, Math.min(frameSeconds, CAMERA_MAX_FRAME_SECONDS));
  updateAudio(frameSeconds);
  if (inRace()) {
    const hud = testing.hud ? { ...session.hud(), ...testing.hud } : session.hud();
    raceHud.update(
      hud,
      pose.speed,
      raceSeconds(session.race),
      session.standings(),
      run?.hud(session.race.step, session.timeTrialSplits),
    );
    if (!paused && !round?.finishing) {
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

showStart();
platform.requestFrame(frame);
