import { buildTrack, FIXED_DT, GAME_NAME, PROVING_OVAL, Surface } from "@game/shared";
import { advanceClock } from "./game/fixed-step.js";
import { interpolateCar } from "./game/interpolate.js";
import { RateMeter } from "./game/rate-meter.js";
import { DrivingSession } from "./game/session.js";
import { DebugHud } from "./hud/debug-hud.js";
import { createKeyboardInput } from "./input/keyboard.js";
import { createBrowserPlatform } from "./platform/platform.js";
import { GameRenderer } from "./render/scene.js";
import "./style.css";

const platform = createBrowserPlatform("#app");
platform.setTitle(GAME_NAME);

const track = buildTrack(PROVING_OVAL);
const session = new DrivingSession(track);
const renderer = new GameRenderer(track, platform.root);
const hud = new DebugHud(platform.root);
const input = createKeyboardInput(platform.inputTarget);
const fps = new RateMeter();
const stepsPerSecond = new RateMeter();

renderer.resize(platform.viewport());
platform.onResize(() => renderer.resize(platform.viewport()));

/** Longest frame step the camera smoothing sees, so it does not jump after a hitch. */
const CAMERA_MAX_FRAME_SECONDS = 0.1;

let paused = false;
let accumulator = 0;
let lastFrame = platform.now();

function setPaused(value: boolean): void {
  paused = value;
  input.releaseAll();
  accumulator = 0;
}

platform.onVisibilityChange((hidden) => {
  if (hidden) setPaused(true);
});
platform.onBlur(() => input.releaseAll());

function frame(): void {
  const now = platform.now();
  const frameSeconds = (now - lastFrame) / 1000;
  lastFrame = now;

  if (input.consumePauseToggle()) setPaused(!paused);

  let alpha = 1;
  if (!paused) {
    const clock = advanceClock(accumulator, frameSeconds);
    accumulator = clock.accumulator;
    alpha = clock.alpha;
    for (let i = 0; i < clock.steps; i++) session.step(input.sample(FIXED_DT));
    stepsPerSecond.tick(now, clock.steps);
  } else {
    stepsPerSecond.tick(now, 0);
  }
  fps.tick(now);

  const pose = interpolateCar(session.prev, session.current, alpha);
  renderer.render(pose, Math.min(frameSeconds, CAMERA_MAX_FRAME_SECONDS));
  hud.update({
    speed: pose.speed,
    stepsPerSecond: stepsPerSecond.rate,
    framesPerSecond: fps.rate,
    lapSeconds: session.currentLapSeconds,
    lastLapSeconds: session.lastLapSeconds,
    offTrack: session.current.surface === Surface.Grass,
    paused,
  });
  platform.requestFrame(frame);
}

platform.requestFrame(frame);
