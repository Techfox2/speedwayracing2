import {
  DEFAULT_LAP_COUNT,
  DEFAULT_RACE_CONFIG,
  FIXED_DT,
  GAME_NAME,
  type LapCount,
  raceSeconds,
  resolveRaceConfig,
  Surface,
} from "@game/shared";
import { advanceClock } from "./game/fixed-step.js";
import { interpolateCar } from "./game/interpolate.js";
import { RateMeter } from "./game/rate-meter.js";
import { RaceSession } from "./game/session.js";
import { DebugHud } from "./hud/debug-hud.js";
import { RaceHud } from "./hud/race-hud.js";
import { createGamepadInput } from "./input/gamepad.js";
import { combineInputs, type InputSource } from "./input/input-source.js";
import { createKeyboardInput } from "./input/keyboard.js";
import { createBrowserPlatform } from "./platform/platform.js";
import { GameRenderer } from "./render/scene.js";
import { PauseOverlay } from "./ui/pause-overlay.js";
import { ResultsScreen } from "./ui/results-screen.js";
import { StartScreen } from "./ui/start-screen.js";
import "./style.css";

/** The results screen appears this long after the player crosses the line, s. */
const RESULTS_DELAY_SECONDS = 1.5;
/** Longest frame step the camera smoothing sees, so it does not jump after a hitch. */
const CAMERA_MAX_FRAME_SECONDS = 0.1;

type Screen = "start" | "race" | "results";

const platform = createBrowserPlatform("#app");
platform.setTitle(GAME_NAME);

const { track, params } = resolveRaceConfig(DEFAULT_RACE_CONFIG);
const renderer = new GameRenderer(track, platform.root);
const raceHud = new RaceHud(platform.root);
const debugHud = new DebugHud(platform.root);
const pauseOverlay = new PauseOverlay(platform.root);
const fps = new RateMeter();
const stepsPerSecond = new RateMeter();

let screen: Screen = "start";
let laps: LapCount = DEFAULT_LAP_COUNT;
let session = newSession();
let paused = false;
let accumulator = 0;
let timeScale = 1;
let lastFrame = platform.now();

function newSession(): RaceSession {
  return new RaceSession({ ...DEFAULT_RACE_CONFIG, laps }, track, params);
}

const startScreen = new StartScreen(platform.root, GAME_NAME, track.def.name, laps, startRace);
const resultsScreen = new ResultsScreen(platform.root, () => startRace(laps), showStart);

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
      track,
      car: () => (screen === "race" ? session.current : undefined),
      view: () => ({
        screen,
        phase: session.race.phase,
        lapsCompleted: session.player.progress.lapsCompleted,
        result: screen === "results" ? session.result() : undefined,
      }),
      setTimeScale: (scale) => {
        timeScale = scale;
      },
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
  if (next === "race") raceHud.show();
  if (next === "results") resultsScreen.show(session.result());
}

function setPaused(value: boolean, reason?: string): void {
  paused = value;
  input.releaseAll();
  accumulator = 0;
  if (value) pauseOverlay.show(reason);
  else pauseOverlay.hide();
}

function startRace(chosen: LapCount): void {
  laps = chosen;
  session = newSession();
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

function frame(): void {
  const now = platform.now();
  const frameSeconds = (now - lastFrame) / 1000;
  lastFrame = now;

  const actions = input.consumeActions();
  if (actions.has("toggleDebug")) debugHud.toggle();

  let alpha = 1;
  let steps = 0;
  if (screen === "start") {
    startScreen.handle(actions);
  } else if (screen === "results") {
    resultsScreen.handle(actions);
  } else {
    if (actions.has("forcePause")) setPaused(true, "Controller disconnected");
    else if (actions.has("pause")) setPaused(!paused);
    if (!paused) {
      const clock = advanceClock(accumulator, frameSeconds * timeScale);
      accumulator = clock.accumulator;
      alpha = clock.alpha;
      steps = clock.steps;
      for (let i = 0; i < steps; i++) {
        session.step(input.sample(FIXED_DT, { speed: session.current.speed }));
      }
      const sinceFinish = session.secondsSinceFinish;
      if (sinceFinish !== undefined && sinceFinish >= RESULTS_DELAY_SECONDS) setScreen("results");
    }
  }
  stepsPerSecond.tick(now, steps);
  fps.tick(now);

  const pose = interpolateCar(session.prev, session.current, alpha);
  renderer.render(pose, Math.min(frameSeconds, CAMERA_MAX_FRAME_SECONDS));
  if (screen === "race") raceHud.update(session.hud(), pose.speed, raceSeconds(session.race));
  debugHud.update({
    speed: pose.speed,
    lateralSpeed: session.current.lateralSpeed,
    stepsPerSecond: stepsPerSecond.rate,
    framesPerSecond: fps.rate,
    offTrack: session.current.surface === Surface.Grass,
    wallContact: session.current.wallContact,
    nextCheckpoint: session.player.progress.nextCheckpoint,
    checkpoints: track.checkpoints.length,
  });
  platform.requestFrame(frame);
}

setScreen("start");
platform.requestFrame(frame);
