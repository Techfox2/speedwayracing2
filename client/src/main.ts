import {
  axleSlipAngles,
  axleWearGrip,
  DEFAULT_RACE_CONFIG,
  distanceAlongTrack,
  FIXED_DT,
  GAME_NAME,
  raceSeconds,
  resolveRaceConfig,
  type SeriesId,
  Surface,
  tyreWearFor,
} from "@game/shared";
import { advanceClock } from "./game/fixed-step.js";
import { interpolateCar } from "./game/interpolate.js";
import { RateMeter } from "./game/rate-meter.js";
import { RaceSession } from "./game/session.js";
import { carNumber, towerRows } from "./game/standings.js";
import { DebugHud } from "./hud/debug-hud.js";
import { RaceHud } from "./hud/race-hud.js";
import { createGamepadInput } from "./input/gamepad.js";
import { combineInputs, type InputSource } from "./input/input-source.js";
import { createKeyboardInput } from "./input/keyboard.js";
import { createBrowserPlatform } from "./platform/platform.js";
import { prepareLook } from "./render/look-assets.js";
import { type GameModels, loadGameModels } from "./render/models.js";
import { defaultQuality, type Quality } from "./render/quality.js";
import { GameRenderer, type LookAssets } from "./render/scene.js";
import { PLAYER_NUMBER } from "./theme/tokens.js";
import { LoadingOverlay } from "./ui/loading-overlay.js";
import { PauseOverlay } from "./ui/pause-overlay.js";
import { defaultChoices, loadChoices, type RaceChoices, saveChoices } from "./ui/race-choices.js";
import { ResultsScreen } from "./ui/results-screen.js";
import { StartScreen } from "./ui/start-screen.js";
import "./style.css";

/** The results screen appears this long after the player crosses the line, s. */
const RESULTS_DELAY_SECONDS = 1.5;
/** Longest frame step the camera smoothing sees, so it does not jump after a hitch. */
const CAMERA_MAX_FRAME_SECONDS = 0.1;
/** Weight of the newest sample in the average race step time (debug overlay). */
const STEP_TIME_SMOOTHING = 0.02;
/** How often the venue's timing tower refreshes the running order, s. */
const TOWER_UPDATE_SECONDS = 0.5;

type Screen = "start" | "race" | "results";

const platform = createBrowserPlatform("#app");
platform.setTitle(GAME_NAME);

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

let { track, params } = resolveChoices(choices);
let renderer = new GameRenderer(track, platform.root, models, choices.quality, look);
const raceHud = new RaceHud(platform.root);
const debugHud = new DebugHud(platform.root);
const pauseOverlay = new PauseOverlay(platform.root);
const fps = new RateMeter();
const stepsPerSecond = new RateMeter();

let screen: Screen = "start";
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
function newSession(): RaceSession {
  const seed = Math.floor(Math.random() * 2 ** 32);
  const config = {
    ...DEFAULT_RACE_CONFIG,
    // The series' car class has the series' id (SRL Stock: "stock", SRL Open: "open").
    carClass: choices.series,
    trackId: choices.trackId,
    laps: choices.laps,
    opponents: choices.opponents,
    aiDifficulty: choices.difficulty,
    tyreWear: tyreWearFor(choices.tyreWear, choices.trackId),
    seed,
  };
  const next = new RaceSession(config, track, params);
  renderer.setCars(carLooks(next), next.config.carClass);
  return next;
}

function carLooks(race: RaceSession) {
  return race.race.cars.map((c) => ({
    number: c.driver.kind === "human" ? undefined : carNumber(c.id),
  }));
}

/**
 * Applies new start-screen choices: another track rebuilds the venue and puts a new grid on
 * it; another graphics preset rebuilds the renderer (anti-aliasing needs a new canvas).
 * The choices are remembered for the next visit.
 */
function applyChoices(chosen: RaceChoices): void {
  const trackChanged = chosen.trackId !== track.def.id;
  const seriesChanged = chosen.series !== choices.series;
  choices = chosen;
  saveChoices(platform.storage, chosen);
  if (trackChanged || seriesChanged) {
    ({ track, params } = resolveChoices(chosen));
  }
  if (trackChanged || renderer.quality !== chosen.quality) rebuildRenderer(chosen.quality);
  if (trackChanged || seriesChanged) session = newSession();
}

function rebuildRenderer(quality: Quality): void {
  renderer.dispose();
  renderer = new GameRenderer(track, platform.root, models, quality, look);
  renderer.setCars(carLooks(session), session.config.carClass);
  renderer.resize(platform.viewport());
  towerTimer = 0;
}

const startScreen = new StartScreen(platform.root, GAME_NAME, choices, startRace, applyChoices);
const resultsScreen = new ResultsScreen(platform.root, () => startRace(choices), showStart);

const sources: InputSource[] = [
  createKeyboardInput(platform.inputTarget),
  createGamepadInput(() => platform.gamepads()),
];
// Test hooks exist only in `vite build --mode e2e` (pnpm e2e); this branch and the module
// it loads are removed from the regular production build.
if (import.meta.env.MODE === "e2e") {
  const { installE2EHooks } = await import("./e2e/hooks.js");
  sources.push(
    installE2EHooks({
      track: () => track,
      params: () => params,
      car: () => (screen === "race" ? session.current : undefined),
      race: () =>
        screen === "race" ? { race: session.race, index: session.playerIndex } : undefined,
      view: () => ({
        screen,
        phase: session.race.phase,
        lapsCompleted: session.player.progress.lapsCompleted,
        result: screen === "results" ? session.result() : undefined,
        cars: session.race.cars.length,
        position: session.hud().position,
        classification: screen === "results" ? session.classification() : undefined,
        allResults: screen === "results" ? session.allResults() : undefined,
        seed: session.config.seed,
        trackId: session.config.trackId,
        laps: session.config.laps,
        carClass: session.config.carClass,
        tyreWear: session.config.tyreWear,
        pit: screen === "race" ? session.hud().pit : undefined,
        stepMicroseconds,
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
    }),
  );
}
const input = combineInputs(sources);

function setScreen(next: Screen): void {
  screen = next;
  startScreen.hide();
  resultsScreen.hide();
  raceHud.hide();
  if (next === "start") startScreen.show();
  if (next === "race") {
    raceHud.setSeries(session.config.carClass as SeriesId);
    raceHud.show();
  }
  if (next === "results")
    resultsScreen.show(
      session.classification(),
      session.result(),
      session.config.carClass as SeriesId,
    );
}

function setPaused(value: boolean, reason?: string): void {
  paused = value;
  input.releaseAll();
  accumulator = 0;
  if (value) pauseOverlay.show(reason);
  else pauseOverlay.hide();
}

function startRace(chosen: RaceChoices): void {
  applyChoices(chosen);
  session = newSession();
  playerContacts = 0;
  playerOnWall = false;
  setPaused(false);
  setScreen("race");
}

function showStart(): void {
  session = newSession();
  setPaused(false);
  setScreen("start");
}

renderer.resize(platform.viewport());
platform.onResize(() => renderer.resize(platform.viewport()));
platform.onVisibilityChange((hidden) => {
  if (hidden && screen === "race") setPaused(true);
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
  if (contacts > playerContacts || (onWall && !playerOnWall)) renderer.bump();
  if (session.current.surface === Surface.Kerb) {
    renderer.bump(KERB_RUMBLE * Math.min(1, Math.abs(session.current.speed) / KERB_RUMBLE_SPEED));
  }
  playerContacts = contacts;
  playerOnWall = onWall;
}

/** The player's steering of the last step, for the slip angles on the debug overlay. */
let lastSteer = 0;

/** One race step with the player's input, timed for the debug overlay. */
function timedStep(): void {
  const started = platform.now();
  const sampled = input.sample(FIXED_DT, { speed: session.current.speed });
  lastSteer = sampled.steer;
  session.step(sampled);
  const micros = (platform.now() - started) * 1000;
  stepMicroseconds =
    stepMicroseconds === 0
      ? micros
      : stepMicroseconds + (micros - stepMicroseconds) * STEP_TIME_SMOOTHING;
}

function frame(): void {
  const now = platform.now();
  const frameSeconds = (now - lastFrame) / 1000;
  lastFrame = now;

  const actions = input.consumeActions();
  if (actions.has("toggleDebug")) debugHud.toggle();
  if (actions.has("toggleStandings")) raceHud.toggleStandings();
  if (actions.has("toggleTyres")) raceHud.toggleTyres();
  if (actions.has("pitService") && screen === "race") session.togglePitService();

  let alpha = 1;
  let steps = 0;
  if (screen === "start") {
    startScreen.handle(actions);
  } else if (screen === "results") {
    resultsScreen.handle(actions);
    // The other cars race on behind the results until they have all taken the flag.
    if (screen === "results" && session.race.phase !== "finished") {
      const clock = advanceClock(accumulator, frameSeconds * timeScale);
      accumulator = clock.accumulator;
      alpha = clock.alpha;
      steps = clock.steps;
      for (let i = 0; i < steps; i++) timedStep();
      resultsScreen.update(session.classification(), session.result());
    }
  } else {
    if (actions.has("forcePause")) setPaused(true, "Controller disconnected");
    else if (actions.has("pause")) setPaused(!paused);
    if (!paused) {
      const clock = advanceClock(accumulator, frameSeconds * timeScale);
      accumulator = clock.accumulator;
      alpha = clock.alpha;
      steps = clock.steps;
      for (let i = 0; i < steps; i++) timedStep();
      shakeOnContact();
      const sinceFinish = session.secondsSinceFinish;
      if (sinceFinish !== undefined && sinceFinish >= RESULTS_DELAY_SECONDS) setScreen("results");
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
      ...towerRows(session.race, track, PLAYER_NUMBER),
      series: session.config.carClass as SeriesId,
    });
  }
  renderer.render(poses, session.playerIndex, Math.min(frameSeconds, CAMERA_MAX_FRAME_SECONDS));
  if (screen === "race") {
    raceHud.update(session.hud(), pose.speed, raceSeconds(session.race), session.standings());
  }
  debugHud.update({
    speed: pose.speed,
    lateralSpeed: session.current.lateralSpeed,
    slip: axleSlipAngles(session.current, session.params, lastSteer),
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

setScreen("start");
platform.requestFrame(frame);
