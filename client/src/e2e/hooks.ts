/**
 * Test-only hooks for Playwright (tests/e2e). Installed only in the e2e build
 * (`vite build --mode e2e`); main.ts imports this module behind that compile-time check,
 * so the regular production build drops it entirely.
 */
import type { CarState, RaceResult, Track } from "@game/shared";
import type { ClassificationRow } from "../game/standings.js";
import type { InputSource } from "../input/input-source.js";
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
  readonly track: Track;
  car(): CarState | undefined;
  view(): E2EView;
  /** Multiplies the game clock (to run a race faster than real time). */
  setTimeScale(scale: number): void;
}

declare global {
  interface Window {
    __gameE2E?: {
      setAutopilot(enabled: boolean): void;
      setTimeScale(scale: number): void;
      view(): E2EView;
    };
  }
}

/** Installs the hooks on `window` and returns the autopilot input source to add. */
export function installE2EHooks(host: E2EHost): InputSource {
  const autopilot = createAutopilot(() => host.car(), host.track);
  window.__gameE2E = {
    setAutopilot: (enabled) => {
      autopilot.enabled = enabled;
    },
    setTimeScale: (scale) => host.setTimeScale(scale),
    view: () => host.view(),
  };
  return autopilot;
}
