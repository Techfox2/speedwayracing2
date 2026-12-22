/**
 * The car kits (shared geometry and materials) of one graphics preset, built on first use and
 * shared by the race scene and the menu stage (prompt 22), and the player's own copies of the
 * decal atlas, one per garage look.
 */
import type { GtMakeId } from "@game/shared";
import type { Texture } from "three";
import { CarKit } from "./car-model.js";
import { carModelFor, DEFAULT_GT_MAKE, type GameModels } from "./models.js";
import {
  needsOwnAtlas,
  type PlayerStyle,
  playerAtlasKey,
  playerAtlasTexture,
} from "./player-look.js";
import type { QualityPreset } from "./quality.js";

/** Atlas copies kept: one per garage slot (three series, four makes) and one to spare. */
const MAX_ATLASES = 8;

export class KitCache {
  private readonly kits = new Map<string, CarKit>();
  /** In order of use, the oldest first. */
  private readonly atlases = new Map<string, Texture>();

  constructor(
    private readonly models: GameModels,
    private readonly preset: QualityPreset,
    private readonly atlas: Texture,
  ) {}

  /** The kit of car class `carClass` (id = series id); for SRL GT one per make (prompt 17). */
  kit(carClass: string, make?: string): CarKit {
    const gtMake = carClass === "gt" ? ((make ?? DEFAULT_GT_MAKE) as GtMakeId) : undefined;
    const key = gtMake ? `gt:${gtMake}` : carClass;
    let kit = this.kits.get(key);
    if (!kit) {
      const model = carModelFor(this.models, carClass, gtMake);
      kit = new CarKit(model, this.preset, this.atlas, carClass, gtMake);
      this.kits.set(key, kit);
    }
    return kit;
  }

  /** The atlas the player's car samples: the shared one (undefined), or the look's own copy. */
  playerAtlas(style: PlayerStyle): Texture | undefined {
    if (!needsOwnAtlas(style)) return undefined;
    const key = playerAtlasKey(style);
    const texture = this.atlases.get(key) ?? playerAtlasTexture(this.atlas, style);
    this.atlases.delete(key);
    this.atlases.set(key, texture);
    for (const [oldest, old] of this.atlases) {
      if (this.atlases.size <= MAX_ATLASES) break;
      old.dispose();
      this.atlases.delete(oldest);
    }
    return texture;
  }

  dispose(): void {
    for (const kit of this.kits.values()) kit.dispose();
    for (const texture of this.atlases.values()) texture.dispose();
    this.kits.clear();
    this.atlases.clear();
  }
}
