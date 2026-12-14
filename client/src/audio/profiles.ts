/**
 * Engine sound profiles (prompt 18 part B): what each car's synthesised engine is made of.
 * Pure data and pure functions (no Web Audio here), so the gearbox and pitch are unit-tested.
 * docs/art-and-audio/audio-guide.md describes the sounds.
 *
 * An engine voice is a few oscillators at the engine's **firing frequency** (rpm / 60 ×
 * cylinders / 2 for a four-stroke), a sub-octave and an octave above, through a soft clipper
 * and a low-pass filter that opens with the throttle, with a slow amplitude wobble (the "lope"
 * of an uneven firing order). The profile sets the mix of those parts per car class and make.
 */
import type { GtMakeId } from "@game/shared";

export type EngineProfileId = "stock" | "open" | `gt-${GtMakeId}`;

export interface EngineProfile {
  readonly id: EngineProfileId;
  /** What it should sound like, for the docs and the review list. */
  readonly description: string;
  readonly cylinders: number;
  readonly idleRpm: number;
  /** The engine's limit; upshifts happen just below it. */
  readonly redlineRpm: number;
  readonly gears: number;
  /** Speed at the first upshift as a share of top speed (sets the gear spacing). */
  readonly firstGearShare: number;
  /** Oscillator mix: the firing note (sawtooth), the sub-octave (square), the octave (sawtooth). */
  readonly mix: { readonly main: number; readonly sub: number; readonly octave: number };
  /** Soft-clip drive, 0 (clean) .. 1 (raspy). */
  readonly drive: number;
  /** Low-pass cutoff, Hz: closed (off throttle, idle) and fully open (full throttle, redline). */
  readonly cutoff: { readonly closed: number; readonly open: number };
  /** Filter resonance (Q): a peak at the cutoff gives the "wail" of a flat six. */
  readonly resonance: number;
  /** Lope: amplitude wobble at this share of the firing frequency, and its depth 0..1. */
  readonly lope: { readonly ratio: number; readonly depth: number };
  /** Loudness of this engine at full throttle relative to the others, 0..1. */
  readonly level: number;
}

/**
 * One profile per car class, and one per SRL GT make. The numbers come from each engine's
 * layout (cylinders, firing order, rev range), not from a listening session: a human listen
 * is on the review list in the audio guide.
 */
export const ENGINE_PROFILES: Readonly<Record<EngineProfileId, EngineProfile>> = {
  stock: {
    id: "stock",
    description: "Stock V8 rumble: a deep, lumpy eight with a strong sub-octave",
    cylinders: 8,
    idleRpm: 1100,
    redlineRpm: 9200,
    gears: 4,
    firstGearShare: 0.4,
    mix: { main: 0.5, sub: 0.75, octave: 0.12 },
    drive: 0.55,
    cutoff: { closed: 420, open: 2600 },
    resonance: 1.2,
    lope: { ratio: 0.25, depth: 0.35 },
    level: 1,
  },
  open: {
    id: "open",
    description: "Open-wheel scream: a high-revving ten, bright and clean, little sub",
    cylinders: 10,
    idleRpm: 4000,
    redlineRpm: 15000,
    gears: 7,
    firstGearShare: 0.28,
    mix: { main: 0.6, sub: 0.15, octave: 0.45 },
    drive: 0.3,
    cutoff: { closed: 900, open: 6500 },
    resonance: 2,
    lope: { ratio: 0, depth: 0 },
    level: 0.85,
  },
  "gt-cft": {
    id: "gt-cft",
    description: "CFT Racing (front engine): a burbling cross-plane V8, lower revs, warm",
    cylinders: 8,
    idleRpm: 950,
    redlineRpm: 7600,
    gears: 6,
    firstGearShare: 0.3,
    mix: { main: 0.45, sub: 0.8, octave: 0.1 },
    drive: 0.5,
    cutoff: { closed: 360, open: 2000 },
    resonance: 1,
    lope: { ratio: 0.25, depth: 0.5 },
    level: 1,
  },
  "gt-brennvik": {
    id: "gt-brennvik",
    description: "Brennvik (front engine): a smooth twelve, silky and rising, no lope",
    cylinders: 12,
    idleRpm: 1000,
    redlineRpm: 8700,
    gears: 6,
    firstGearShare: 0.3,
    mix: { main: 0.55, sub: 0.3, octave: 0.35 },
    drive: 0.25,
    cutoff: { closed: 600, open: 4200 },
    resonance: 1.4,
    lope: { ratio: 0, depth: 0 },
    level: 0.9,
  },
  "gt-ostvald": {
    id: "gt-ostvald",
    description:
      "Ostvald (rear engine): a flat-six wail, a resonant peak that sweeps with the revs",
    cylinders: 6,
    idleRpm: 1000,
    redlineRpm: 9000,
    gears: 6,
    firstGearShare: 0.3,
    mix: { main: 0.6, sub: 0.35, octave: 0.3 },
    drive: 0.4,
    cutoff: { closed: 700, open: 3800 },
    resonance: 6,
    lope: { ratio: 0.5, depth: 0.12 },
    level: 0.95,
  },
  "gt-ilvane": {
    id: "gt-ilvane",
    description: "Ilvane (mid engine): a flat-plane V8 rasp, hard-edged and high-revving",
    cylinders: 8,
    idleRpm: 1100,
    redlineRpm: 9600,
    gears: 6,
    firstGearShare: 0.3,
    mix: { main: 0.7, sub: 0.2, octave: 0.4 },
    drive: 0.85,
    cutoff: { closed: 800, open: 5200 },
    resonance: 2.5,
    lope: { ratio: 0, depth: 0 },
    level: 0.95,
  },
};

/** The profile of a car: its make's in SRL GT, else its class's. */
export function engineProfileFor(carClass: string, make?: string): EngineProfile {
  if (carClass === "gt" && make !== undefined) {
    const profile = ENGINE_PROFILES[`gt-${make}` as EngineProfileId];
    if (profile) return profile;
  }
  return carClass === "open" ? ENGINE_PROFILES.open : ENGINE_PROFILES.stock;
}

/** Upshift at this share of the redline. */
export const SHIFT_UP_SHARE = 0.96;
/** Downshift when the speed falls this far below the lower gear's upshift speed. */
export const SHIFT_DOWN_MARGIN = 0.88;
/** With the throttle on at low speed the engine revs to this share of the redline (launch). */
const LAUNCH_SHARE = 0.55;

/** Speed at which gear `g` (1-based) reaches the upshift rpm, m/s. */
export function gearTopSpeed(profile: EngineProfile, topSpeed: number, g: number): number {
  const n = profile.gears;
  if (n <= 1) return topSpeed;
  return topSpeed * profile.firstGearShare ** ((n - g) / (n - 1));
}

/**
 * The gear for a speed, with hysteresis: up when the current gear reaches its upshift speed,
 * down only when the speed falls clearly below the lower gear's.
 */
export function nextGear(profile: EngineProfile, topSpeed: number, gear: number, speed: number) {
  let g = Math.max(1, Math.min(profile.gears, gear));
  const v = Math.abs(speed);
  while (g < profile.gears && v >= gearTopSpeed(profile, topSpeed, g)) g++;
  while (g > 1 && v < gearTopSpeed(profile, topSpeed, g - 1) * SHIFT_DOWN_MARGIN) g--;
  return g;
}

/** Engine speed for a speed, gear and throttle (0..1), rpm. */
export function engineRpm(
  profile: EngineProfile,
  topSpeed: number,
  gear: number,
  speed: number,
  throttle: number,
): number {
  const shift = profile.redlineRpm * SHIFT_UP_SHARE;
  const roadRpm = (shift * Math.abs(speed)) / gearTopSpeed(profile, topSpeed, gear);
  // In first gear at low speed the clutch slips: the throttle holds the revs up.
  const launch =
    gear === 1
      ? profile.idleRpm + (profile.redlineRpm * LAUNCH_SHARE - profile.idleRpm) * throttle
      : 0;
  return Math.min(profile.redlineRpm, Math.max(profile.idleRpm, roadRpm, launch));
}

/** Firing frequency of a four-stroke engine, Hz: rpm / 60 × cylinders / 2. */
export function firingHz(profile: EngineProfile, rpm: number): number {
  return (rpm / 60) * (profile.cylinders / 2);
}

/** Low-pass cutoff for a load (throttle) and engine speed, Hz. */
export function engineCutoff(profile: EngineProfile, rpm: number, throttle: number): number {
  const revs = (rpm - profile.idleRpm) / (profile.redlineRpm - profile.idleRpm);
  const open = 0.35 * revs + 0.65 * throttle * (0.4 + 0.6 * revs);
  const { closed, open: full } = profile.cutoff;
  return closed * (full / closed) ** Math.max(0, Math.min(1, open));
}
