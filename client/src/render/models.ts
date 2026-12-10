import type { Group } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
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
  /** venue_props_01.glb: one root node per prop. */
  readonly venue: Group;
}

export const MODEL_FILES = { car: carUrl, openCar: openCarUrl, venue: venueUrl } as const;

/** The model of car class `carClass` (id = series id). */
export function carModelFor(models: GameModels, carClass: string): Group {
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
