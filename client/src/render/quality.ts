/**
 * Graphics quality presets (docs/technical/platforms.md). Chosen in Settings (General →
 * Graphics). Purely visual: nothing here reaches the simulation. Ultra (prompt 20 part B) sits
 * above High for strong PCs: larger shadow maps, more anti-aliasing (it draws at 1.25 × the
 * resolution), more detail at range and a fuller crowd and venue. Never picked by default.
 */
export type Quality = "low" | "high" | "ultra";

export const QUALITY_CHOICES: readonly Quality[] = ["low", "high", "ultra"];

export const QUALITY_LABELS: Readonly<Record<Quality, string>> = {
  low: "Low",
  high: "High",
  ultra: "Ultra",
};

export interface QualityPreset {
  /** Sun shadows from the cars onto the track (High); a soft blob under each car (Low). */
  readonly shadows: boolean;
  readonly shadowMapSize: number;
  /** Multisample anti-aliasing on the canvas. */
  readonly antialias: boolean;
  /** Upper limit for the device pixel ratio. */
  readonly maxPixelRatio: number;
  /**
   * Extra resolution on top of the pixel ratio (supersampling: more anti-aliasing), 1 for
   * none. Multiplied with the render scale of the Display settings.
   */
  readonly supersample: number;
  /** Cars further than this from the camera use the far detail level, m. */
  readonly carDetailDistance: number;
  /** Share of seats with a spectator, 0..1. */
  readonly crowdDensity: number;
  /** Detailed spectators (head and shoulders) or simple blocks. */
  readonly crowdDetail: boolean;
  /** Catch-fence mesh panels above the wall (posts are always drawn). */
  readonly fenceMesh: boolean;
  readonly fencePostSpacing: number;
  /** Trees and bushes around the venue, and parked cars. */
  readonly trees: number;
  readonly bushes: number;
  readonly parkedCars: number;
  readonly flags: boolean;
  /** Texture filtering quality for the track and ground. */
  readonly anisotropy: number;
  /** Tyre smoke puffs alive at once, and skid-mark segments kept (pooled, prompt 09). */
  readonly tyreSmoke: number;
  readonly skidMarks: number;
}

export const QUALITY_PRESETS: Readonly<Record<Quality, QualityPreset>> = {
  low: {
    shadows: false,
    shadowMapSize: 0,
    antialias: false,
    maxPixelRatio: 1,
    supersample: 1,
    carDetailDistance: 16,
    crowdDensity: 0.2,
    crowdDetail: false,
    fenceMesh: false,
    fencePostSpacing: 12,
    trees: 110,
    bushes: 30,
    parkedCars: 40,
    flags: false,
    anisotropy: 1,
    tyreSmoke: 32,
    skidMarks: 200,
  },
  high: {
    shadows: true,
    shadowMapSize: 2048,
    antialias: true,
    maxPixelRatio: 2,
    supersample: 1,
    carDetailDistance: 45,
    crowdDensity: 0.55,
    crowdDetail: true,
    fenceMesh: true,
    fencePostSpacing: 6,
    trees: 280,
    bushes: 120,
    parkedCars: 140,
    flags: true,
    anisotropy: 8,
    tyreSmoke: 96,
    skidMarks: 600,
  },
  ultra: {
    shadows: true,
    shadowMapSize: 4096,
    antialias: true,
    maxPixelRatio: 2,
    supersample: 1.25,
    carDetailDistance: 80,
    crowdDensity: 1,
    crowdDetail: true,
    fenceMesh: true,
    fencePostSpacing: 4,
    trees: 420,
    bushes: 200,
    parkedCars: 220,
    flags: true,
    anisotropy: 16,
    tyreSmoke: 160,
    skidMarks: 1000,
  },
};

/** What the browser tells us about the machine, for picking the default preset. */
export interface HardwareHints {
  /** WebGL renderer string (unmasked if the browser allows), e.g. "ANGLE (Intel ...)". */
  readonly gpu: string | undefined;
  readonly cores: number | undefined;
  /** Device memory in GB (Chromium only). */
  readonly memoryGb: number | undefined;
}

/** Software renderers: no GPU at all, so even Low is slow. */
const SOFTWARE_GPU = /swiftshader|llvmpipe|software|basic render|mesa offscreen/i;
const FEW_CORES = 4;
const LITTLE_MEMORY_GB = 4;

/**
 * Low on clearly weak machines (software rendering, 4 or fewer cores, 4 GB or less),
 * High otherwise (never Ultra: the player picks it). Integrated GPUs get High: the High preset targets them (platforms.md).
 * TODO(open-question #32): confirm High holds 60 fps on a mid-range laptop.
 */
export function defaultQuality(hints: HardwareHints): Quality {
  if (hints.gpu !== undefined && SOFTWARE_GPU.test(hints.gpu)) return "low";
  if (hints.cores !== undefined && hints.cores <= FEW_CORES) return "low";
  if (hints.memoryGb !== undefined && hints.memoryGb <= LITTLE_MEMORY_GB) return "low";
  return "high";
}
