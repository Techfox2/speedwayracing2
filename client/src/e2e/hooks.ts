/**
 * Test-only hooks for Playwright (tests/e2e). Installed only in the e2e build
 * (`vite build --mode e2e`); main.ts imports this module behind that compile-time check,
 * so the regular production build drops it entirely.
 */
import {
  type CarInput,
  type CarParams,
  type CarState,
  type PitService,
  poseAt,
  type RaceResult,
  type Track,
} from "@game/shared";
import type { AudioState } from "../audio/audio.js";
import type { PitHudData } from "../game/session.js";
import type { ClassificationRow } from "../game/standings.js";
import type { HudOverride } from "../hud/race-hud.js";
import type { InputSource } from "../input/input-source.js";
import { roadCorners } from "../render/road-venue-layout.js";
import type { CameraView, GameRenderer, RenderStats } from "../render/scene.js";
import { majorTurns } from "../render/venue-layout.js";
import { type AudioBenchmark, audioBenchmark } from "./audio-bench.js";
import { type AutopilotRace, createAutopilot } from "./autopilot.js";
import {
  countGapPixels,
  GAP_NEAR,
  type GapCount,
  type GapView,
  gapViews,
  gapWorldGround,
  setGapDistance,
  setGapMode,
} from "./gaps.js";

/** Where things are on the current track, for placing screenshot cameras. */
export interface TrackSummary {
  readonly id: string;
  readonly length: number;
  readonly halfWidth: number;
  /** Start line (sim axes); the front stretch runs along +x from it. */
  readonly start: { readonly x: number; readonly y: number };
  /** Largest |x| of the centreline, m. */
  readonly extentX: number;
  /** A road course or street circuit (prompt 14). */
  readonly road: boolean;
  /** Centre of the centreline's bounding box (sim axes), and the largest distance from it, m. */
  readonly centre: { readonly x: number; readonly y: number };
  readonly radius: number;
  /** The turns of 90° or more (a road course: every corner), by distance along the lap. */
  readonly turns: readonly { readonly s0: number; readonly s1: number }[];
}

function summarise(track: Track): TrackSummary {
  let extentX = 0;
  const box = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
  for (let s = 0; s < track.length; s += 5) {
    const p = poseAt(track, s);
    extentX = Math.max(extentX, Math.abs(p.x));
    box.x0 = Math.min(box.x0, p.x);
    box.x1 = Math.max(box.x1, p.x);
    box.y0 = Math.min(box.y0, p.y);
    box.y1 = Math.max(box.y1, p.y);
  }
  const centre = { x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 };
  let radius = 0;
  for (let s = 0; s < track.length; s += 5) {
    const p = poseAt(track, s);
    radius = Math.max(radius, Math.hypot(p.x - centre.x, p.y - centre.y));
  }
  return {
    id: track.def.id,
    length: track.length,
    halfWidth: track.halfWidth,
    start: { x: track.def.start.x, y: track.def.start.y },
    extentX,
    road: track.def.road !== undefined,
    centre,
    radius,
    turns: (track.def.road ? roadCorners(track) : majorTurns(track)).map(({ s0, s1 }) => ({
      s0,
      s1,
    })),
  };
}

export interface E2EView {
  readonly screen: string;
  readonly phase: string | undefined;
  readonly lapsCompleted: number;
  readonly result: RaceResult | undefined;
  readonly cars: number;
  /** The player's race position. */
  readonly position: number;
  readonly classification: readonly ClassificationRow[] | undefined;
  readonly allResults: readonly RaceResult[] | undefined;
  readonly seed: number;
  /** Track and lap count of the race being run. */
  readonly trackId: string;
  readonly laps: number;
  /** Car class of the race (id = series id: "stock", "open" or "gt"). */
  readonly carClass: string;
  /** SRL GT (prompt 17): each grid slot's make; undefined in the other series. */
  readonly makes: readonly (string | undefined)[] | undefined;
  /** The player's grid slot. */
  readonly playerIndex: number;
  /** Tyre wear multiplier of the race (prompt 15). */
  readonly tyreWear: number;
  /** The HUD's pit data during a race (prompt 15). */
  readonly pit: PitHudData | undefined;
  /** Average time of one race step in the browser, µs. */
  readonly stepMicroseconds: number;
  /** The player's steering input of the last step, -1..1 (prompt 20: rebinding). */
  readonly steer: number;
  /** In a time trial (prompt 21 part D): the ghost, and the laps driven so far. */
  readonly timeTrial?: E2ETimeTrial | undefined;
}

export interface E2ETimeTrial {
  /** "shown", "outdated" (driven with other physics) or "none". */
  readonly ghost: string | undefined;
  /** The ghost's lap time, s. */
  readonly ghostSeconds: number | undefined;
  /** Whether the ghost car is drawn in this frame. */
  readonly ghostVisible: boolean;
  readonly laps: readonly { readonly seconds: number; readonly valid: boolean }[];
}

export interface E2EHost {
  /** The current track and car (they change with the track choice). */
  track(): Track;
  params(): CarParams;
  car(): CarState | undefined;
  /** The race and the player's index in it (during a race). */
  race(): AutopilotRace | undefined;
  view(): E2EView;
  /** Multiplies the game clock (to run a race faster than real time). */
  setTimeScale(scale: number): void;
  /** Fixed camera for screenshots, or null for the chase camera. */
  setCamera(view: CameraView | null): void;
  /** The player's car: world position and heading (Three.js axes), and distance along the lap. */
  player(): PlayerView;
  /** Draw calls, triangles and texture memory of the last frame. */
  renderStats(): RenderStats & { readonly quality: string };
  /** World positions of the cars as last drawn (Three.js axes), in grid order. */
  carPositions(): readonly { readonly x: number; readonly y: number; readonly z: number }[];
  /** The player's wheel tread speeds (front, rear, m/s) and brake lights as last drawn. */
  playerWheels(): PlayerWheels | undefined;
  /** Replaces fields of the player's car state (prompt 16: start a slide). */
  patchPlayerCar(patch: Partial<CarState>): void;
  /** The audio graph's state, and the main-thread time of the race sounds' update (µs). */
  audio(): E2EAudio;
  /** The current renderer (the gap test draws single frames with it, prompt 19). */
  renderer(): GameRenderer;
  /** Layout test (prompt 22): the 3D drawing on or off (the menus and the race run on). */
  setDrawing(on: boolean): void;
  /** Layout test: values put over the HUD's own, or null for the race's. */
  overrideHud(values: HudOverride | null): void;
  /** Runs the race `seconds` on at once (or to the player's finish); true once finished. */
  fastForward(seconds: number): boolean;
}

/** What the e2e tests can see of the audio (prompt 18): its state, never its sound. */
export interface E2EAudio extends AudioState {
  /** Average main-thread time of one frame's race-sound update, µs (0 outside a race). */
  readonly updateMicroseconds: number;
}

/** The player's wheels as drawn (prompt 16): tread speeds (m/s) and brake lights. */
export interface PlayerWheels {
  readonly front: number;
  readonly rear: number;
  readonly braking: boolean;
}

/** The player's car state that the brake-in-slide check reads (prompt 16). */
export interface PlayerCarView {
  readonly speed: number;
  readonly lateralSpeed: number;
  readonly vx: number;
  readonly vy: number;
  readonly heading: number;
  readonly brake: number;
  readonly reverseHold: number;
  readonly wheelSlip: { readonly front: number; readonly rear: number };
  /** Touching the wall (prompt 20: the vibration check). */
  readonly wallContact: boolean;
}

/**
 * One car in the race (prompt 15: screenshots of AI racecraft): where it is drawn, its
 * heading, distance along the lap and speed, and for an AI car its mode and pass target.
 */
export interface E2ECar {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly heading: number;
  readonly s: number;
  readonly speed: number;
  readonly mode: string | undefined;
  readonly passTarget: number | undefined;
}

export interface PlayerView {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly heading: number;
  readonly s: number;
}

declare global {
  interface Window {
    __gameE2E?: {
      setAutopilot(enabled: boolean): void;
      /** Lateral offset the autopilot drives at, m; null = the track's inside lane (default). */
      setAutopilotLane(lateral: number | null): void;
      /** Make the autopilot stop in the pits at the end of lap `lap` (null: never). */
      setAutopilotPitStop(lap: number | null, service?: PitService): void;
      setTimeScale(scale: number): void;
      view(): E2EView;
      setCamera(view: CameraView | null): void;
      player(): PlayerView;
      renderStats(): RenderStats & { readonly quality: string };
      trackSummary(): TrackSummary;
      /** The cars of the race under way (empty outside a race). */
      cars(): readonly E2ECar[];
      /** Drive with this fixed input (with the autopilot on) instead of the autopilot; null: stop. */
      setManualInput(input: CarInput | null): void;
      /**
       * Puts the player's car into a slide: `speed` m/s, the velocity `slipDegrees` off the
       * nose (positive: moving to the car's right), no yaw.
       */
      slidePlayer(speed: number, slipDegrees: number): void;
      /** The player's car state (physics) and wheels (as drawn). */
      playerCar(): PlayerCarView | undefined;
      playerWheels(): PlayerWheels | undefined;
      /** The audio graph's state (prompt 18). */
      audio(): E2EAudio;
      /** Renders a busy race mix offline and times it (prompt 18: the audio's CPU cost). */
      audioBenchmark(seconds: number, cars?: number): Promise<AudioBenchmark>;
      /** The menu stage's camera (prompt 22): jumps to its shot and stops swaying. */
      settleStage(): void;
      /** The car on the menu stage: its class, make and main colour. */
      stageCar():
        | {
            readonly carClass: string;
            readonly make: string | undefined;
            readonly main: number;
          }
        | undefined;
      /** Each car's livery as drawn: its main colour and whether it carries the 00 plate. */
      carLooks(): readonly { readonly main: number | undefined; readonly plate: boolean }[];
      /** Gap test (prompt 19): sky hidden, test background and the trap under the track. */
      setGapMode(on: boolean): void;
      /** Gap test: the low cameras along every kerb and edge of the current track. */
      gapViews(): readonly GapView[];
      /** Gap test: draws views `from` to `to` (exclusive) and counts their gap pixels. */
      gapProbe(from: number, to: number): readonly GapCount[];
      /** Gap test: draws view `index` and returns the frame as a PNG data URL. */
      gapShot(index: number): string;
      /** Draws the scene from `view` and returns the frame as a PNG data URL. */
      stillShot(view: CameraView): string;
      /** Layout test (prompt 22): the 3D drawing on or off; the menus and the race run on. */
      setDrawing(on: boolean): void;
      /** Layout test: values put over the HUD's own, or null for the race's. */
      overrideHud(values: HudOverride | null): void;
      /** Runs the race `seconds` on at once (or to the player's finish); true once finished. */
      fastForward(seconds: number): boolean;
      /** Test-colour pixels anywhere in a normal frame from `view` (the colour must be unused). */
      colourCheck(view: CameraView): number;
    };
  }
}

/** Draws one frame from `view` and returns it as a PNG data URL. */
function stillShot(renderer: GameRenderer, view: CameraView): string {
  renderer.renderStill(view, GAP_NEAR);
  // Read in the same task as the draw, before the browser clears the drawing buffer.
  return renderer.renderer.domElement.toDataURL("image/png");
}

/** Installs the hooks on `window` and returns the autopilot input source to add. */
export function installE2EHooks(host: E2EHost): InputSource {
  const autopilot = createAutopilot(
    () => host.car(),
    () => host.track(),
    () => host.params(),
    () => host.race(),
  );
  window.__gameE2E = {
    setAutopilot: (enabled) => {
      autopilot.enabled = enabled;
    },
    setAutopilotLane: (lateral) => {
      autopilot.lane = lateral ?? undefined;
    },
    setAutopilotPitStop: (lap, service) => {
      autopilot.pitLap = lap ?? undefined;
      autopilot.pitService = service ?? "four";
    },
    setTimeScale: (scale) => host.setTimeScale(scale),
    view: () => host.view(),
    setCamera: (view) => host.setCamera(view),
    player: () => host.player(),
    renderStats: () => host.renderStats(),
    audio: () => host.audio(),
    audioBenchmark: (seconds, cars) => audioBenchmark(seconds, cars),
    trackSummary: () => summarise(host.track()),
    setManualInput: (input) => {
      autopilot.manual = input ?? undefined;
    },
    slidePlayer: (speed, slipDegrees) => {
      const car = host.car();
      if (!car) return;
      const slip = (slipDegrees * Math.PI) / 180;
      const forward = speed * Math.cos(slip);
      const sideways = speed * Math.sin(slip);
      // World velocity: forward along the heading, sideways to the car's right.
      const vx = forward * Math.cos(car.heading) + sideways * Math.sin(car.heading);
      const vy = forward * Math.sin(car.heading) - sideways * Math.cos(car.heading);
      host.patchPlayerCar({ speed: forward, lateralSpeed: sideways, vx, vy, yawRate: 0 });
    },
    playerCar: () => {
      const c = host.car();
      if (!c) return undefined;
      return {
        speed: c.speed,
        lateralSpeed: c.lateralSpeed,
        vx: c.vx,
        vy: c.vy,
        heading: c.heading,
        brake: c.brake,
        reverseHold: c.reverseHold,
        wallContact: c.wallContact,
        wheelSlip: c.wheelSlip,
      };
    },
    playerWheels: () => host.playerWheels(),
    settleStage: () => host.renderer().graphics.stage.settle(),
    stageCar: () => {
      const car = host.renderer().graphics.stage.shownCar();
      return car && { carClass: car.carClass, make: car.make, main: car.style.scheme.main };
    },
    carLooks: () => {
      const r = host.renderer();
      return Array.from({ length: host.view().cars }, (_, i) => {
        const livery = r.carLivery(i);
        return { main: livery?.scheme.main, plate: livery?.plate === true };
      });
    },
    setGapMode: (on) => setGapMode(host.renderer().root, host.track(), on),
    gapViews: () => gapViews(host.track()),
    gapProbe: (from, to) => {
      const renderer = host.renderer();
      const views = gapViews(host.track()).slice(from, to);
      const world = gapWorldGround(host.track());
      return views.map((v) => {
        const frame = renderer.renderStill(v, GAP_NEAR);
        const first = countGapPixels(frame, renderer.viewCamera, world);
        if (first.pixels === 0) return first;
        // Some pixels show the test colour: how far away are they?
        setGapDistance(renderer.root, true);
        const distance = renderer.renderStill(v, GAP_NEAR);
        setGapDistance(renderer.root, false);
        return countGapPixels(frame, renderer.viewCamera, world, distance);
      });
    },
    gapShot: (index) => {
      const view = gapViews(host.track())[index];
      return view ? stillShot(host.renderer(), view) : "";
    },
    setDrawing: (on) => host.setDrawing(on),
    overrideHud: (values) => host.overrideHud(values),
    fastForward: (seconds) => host.fastForward(seconds),
    stillShot: (view) => stillShot(host.renderer(), view),
    colourCheck: (view) => {
      const frame = host.renderer().renderStill(view);
      let n = 0;
      for (let i = 0; i < frame.pixels.length; i += 4) {
        if (frame.pixels[i] === 255 && frame.pixels[i + 1] === 0 && frame.pixels[i + 2] === 255)
          n++;
      }
      return n;
    },
    cars: () => {
      const at = host.race();
      if (!at) return [];
      const drawn = host.carPositions();
      return at.race.cars.map((rc, i) => {
        const ai = rc.driver.kind === "ai" ? rc.driver.memory : undefined;
        return {
          x: drawn[i]?.x ?? 0,
          y: drawn[i]?.y ?? 0,
          z: drawn[i]?.z ?? 0,
          heading: rc.car.heading,
          s: rc.point.s,
          speed: rc.car.speed,
          mode: ai?.mode,
          passTarget: ai?.passTarget,
        };
      });
    },
  };
  return autopilot;
}
