/**
 * Test-only hooks for Playwright (tests/e2e). Installed only in the e2e build
 * (`vite build --mode e2e`); main.ts imports this module behind that compile-time check,
 * so the regular production build drops it entirely.
 */
import type { CarParams, CarState, RaceResult, Track } from "@game/shared";
import type { ClassificationRow } from "../game/standings.js";
import type { InputSource } from "../input/input-source.js";
import type { CameraView, RenderStats } from "../render/scene.js";
import { createAutopilot } from "./autopilot.js";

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
  /** Average time of one race step in the browser, µs. */
  readonly stepMicroseconds: number;
}

export interface E2EHost {
  /** The current track and car (they change with the start-screen track choice). */
  track(): Track;
  params(): CarParams;
  car(): CarState | undefined;
  view(): E2EView;
  /** Multiplies the game clock (to run a race faster than real time). */
  setTimeScale(scale: number): void;
  /** Fixed camera for screenshots, or null for the chase camera. */
  setCamera(view: CameraView | null): void;
  /** The player's car: world position and heading (Three.js axes), and distance along the lap. */
  player(): PlayerView;
  /** Draw calls, triangles and texture memory of the last frame. */
  renderStats(): RenderStats & { readonly quality: string };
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
      setTimeScale(scale: number): void;
      view(): E2EView;
      setCamera(view: CameraView | null): void;
      player(): PlayerView;
      renderStats(): RenderStats & { readonly quality: string };
    };
  }
}

/** Installs the hooks on `window` and returns the autopilot input source to add. */
export function installE2EHooks(host: E2EHost): InputSource {
  const autopilot = createAutopilot(
    () => host.car(),
    () => host.track(),
    () => host.params(),
  );
  window.__gameE2E = {
    setAutopilot: (enabled) => {
      autopilot.enabled = enabled;
    },
    setAutopilotLane: (lateral) => {
      autopilot.lane = lateral ?? undefined;
    },
    setTimeScale: (scale) => host.setTimeScale(scale),
    view: () => host.view(),
    setCamera: (view) => host.setCamera(view),
    player: () => host.player(),
    renderStats: () => host.renderStats(),
  };
  return autopilot;
}
