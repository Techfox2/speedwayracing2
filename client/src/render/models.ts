import { GT_MAKE_IDS, type GtMakeId } from "@game/shared";
import type { Group } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import gtBrennvikUrl from "../../../assets/export/models/car_gt_brennvik_01.glb?url";
import gtCftUrl from "../../../assets/export/models/car_gt_cft_01.glb?url";
import gtIlvaneUrl from "../../../assets/export/models/car_gt_ilvane_01.glb?url";
import gtOstvaldUrl from "../../../assets/export/models/car_gt_ostvald_01.glb?url";
import openCarUrl from "../../../assets/export/models/car_open_01.glb?url";
import carUrl from "../../../assets/export/models/car_stock_01.glb?url";
import venueUrl from "../../../assets/export/models/venue_props_01.glb?url";

/**
 * The game's 3D models: script-generated glTF files from assets/export/models/
 * (ADR 0008). Vite copies them into the build with hashed names.
 */
export interface GameModels {
  /** car_stock_01.glb: nodes car_lod0 and car_lod1. */
  readonly car: Group;
  /** car_open_01.glb (SRL Open): nodes car_lod0 and car_lod1, as the stock car. */
  readonly openCar: Group;
  /** car_gt_<make>_01.glb (SRL GT, prompt 17): one model per make, nodes as the stock car. */
  readonly gtCft: Group;
  readonly gtBrennvik: Group;
  readonly gtOstvald: Group;
  readonly gtIlvane: Group;
  /** venue_props_01.glb: one root node per prop. */
  readonly venue: Group;
}

export const MODEL_FILES = {
  car: carUrl,
  openCar: openCarUrl,
  gtCft: gtCftUrl,
  gtBrennvik: gtBrennvikUrl,
  gtOstvald: gtOstvaldUrl,
  gtIlvane: gtIlvaneUrl,
  venue: venueUrl,
} as const;

/** The models' key of each GT make. */
const GT_MODEL_KEYS: Readonly<Record<GtMakeId, keyof GameModels>> = {
  cft: "gtCft",
  brennvik: "gtBrennvik",
  ostvald: "gtOstvald",
  ilvane: "gtIlvane",
};

/** The make a GT car shows when none is given (the first make). */
export const DEFAULT_GT_MAKE: GtMakeId = GT_MAKE_IDS[0] ?? "cft";

/**
 * The model of car class `carClass` (id = series id); for SRL GT the model of `make` (the
 * first make if none is given).
 */
export function carModelFor(models: GameModels, carClass: string, make?: string): Group {
  if (carClass === "gt") {
    const key = GT_MODEL_KEYS[(make as GtMakeId) ?? DEFAULT_GT_MAKE] ?? GT_MODEL_KEYS.cft;
    return models[key];
  }
  return carClass === "open" ? models.openCar : models.car;
}

/** A model file could not be downloaded or read. */
export class ModelLoadError extends Error {
  constructor(
    readonly file: string,
    cause: unknown,
  ) {
    super(`Could not load ${file}: ${cause instanceof Error ? cause.message : String(cause)}`);
    this.name = "ModelLoadError";
  }
}

function fileName(url: string): string {
  const base = url.split("/").pop() ?? url;
  return base.replace(/-[\w-]{8}\.glb$/, ".glb");
}

/** Loads every model; `onProgress` receives 0..1. Rejects with a ModelLoadError. */
export async function loadGameModels(
  onProgress: (fraction: number) => void = () => {},
): Promise<GameModels> {
  const loader = new GLTFLoader();
  const entries = Object.entries(MODEL_FILES) as [keyof GameModels, string][];
  const progress = new Map<string, number>(entries.map(([key]) => [key, 0]));
  const report = () => {
    let sum = 0;
    for (const value of progress.values()) sum += value;
    onProgress(sum / entries.length);
  };
  const loaded = await Promise.all(
    entries.map(async ([key, url]) => {
      try {
        const gltf = await loader.loadAsync(url, (event) => {
          if (event.lengthComputable && event.total > 0) {
            progress.set(key, event.loaded / event.total);
            report();
          }
        });
        progress.set(key, 1);
        report();
        return [key, gltf.scene] as const;
      } catch (error) {
        throw new ModelLoadError(fileName(url), error);
      }
    }),
  );
  const models = Object.fromEntries(loaded) as Record<keyof GameModels, Group>;
  for (const [key, scene] of Object.entries(models)) {
    if (scene.children.length === 0) throw new ModelLoadError(`${key} model`, "it is empty");
  }
  return models;
}

/** A named node of a loaded model, or an error that names the missing node. */
export function requireNode(root: Group, name: string): Group {
  const node = root.getObjectByName(name);
  if (!node) throw new ModelLoadError(name, "node not found in the model file");
  return node as Group;
}
