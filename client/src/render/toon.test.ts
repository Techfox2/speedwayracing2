import { DEFAULT_RACE_CONFIG, resolveRaceConfig } from "@game/shared";
import { BoxGeometry, type Group, Mesh, MeshStandardMaterial, Texture } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { describe, expect, it } from "vitest";
import openCarData from "../../../assets/export/models/car_open_01.glb?inline";
import carData from "../../../assets/export/models/car_stock_01.glb?inline";
import venueData from "../../../assets/export/models/venue_props_01.glb?inline";
import { LIGHT, TOON } from "../theme/tokens.js";
import { liveryFor } from "./car-model.js";
import { QUALITY_CHOICES, QUALITY_PRESETS } from "./quality.js";
import { buildWorld } from "./scene.js";
import {
  bandLevel,
  checkCategories,
  lightIntensities,
  tag,
  toonMaterial,
  withHull,
} from "./toon.js";

/**
 * The outline consistency rule (design language, ADR 0009): every mesh in the scene has a
 * category, a toon (or, for sky and effects, unlit) material, and an outline exactly when its
 * category calls for one. Builds the real world and cars for each quality preset.
 */

async function load(dataUrl: string): Promise<Group> {
  const base64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  return (await new GLTFLoader().parseAsync(bytes.buffer, "")).scene;
}

describe("outline categories", async () => {
  const models = {
    car: await load(carData),
    openCar: await load(openCarData),
    venue: await load(venueData),
  };
  const { track } = resolveRaceConfig(DEFAULT_RACE_CONFIG);
  const look = { atlas: new Texture(), signage: { art: {} } };

  for (const quality of QUALITY_CHOICES) {
    it(`every mesh follows its category's rule (${quality})`, () => {
      const world = buildWorld(track, models, QUALITY_PRESETS[quality], look);
      for (let i = 0; i < 12; i++) {
        world.group.add(world.kit.create(liveryFor(i, i === 0), i === 0).root);
      }
      const problems = checkCategories(world.group);
      expect(problems).toEqual([]);
      let meshes = 0;
      world.group.traverse((n) => {
        if ((n as Mesh).isMesh) meshes++;
      });
      expect(meshes).toBeGreaterThan(50);
    });
  }

  it("catches a mesh without a category, a non-toon material and a broken outline rule", () => {
    const untagged = new Mesh(new BoxGeometry(), toonMaterial());
    const standard = tag(new Mesh(new BoxGeometry(), new MeshStandardMaterial()), "object");
    const unoutlined = tag(new Mesh(new BoxGeometry(), toonMaterial()), "object");
    const outlinedGround = tag(
      new Mesh(withHull(new BoxGeometry()), toonMaterial({ outline: true })),
      "ground",
    );
    const problems = [untagged, standard, unoutlined, outlinedGround].map(
      (m) => checkCategories(m)[0]?.problem,
    );
    expect(problems).toEqual([
      "has no category",
      "object must use a toon material",
      "object needs the outline hull",
      "ground must not have an outline",
    ]);
  });
});

describe("toon light", () => {
  it("lit faces show the token colour, shadow sides the shadow level", () => {
    // Ambient + sun at full band = π (Three's Lambert divides by π); grey light assumed.
    const { ambient, sun } = lightIntensities();
    expect(ambient).toBeGreaterThan(0);
    expect(sun).toBeGreaterThan(0);
    expect(bandLevel(TOON, 1)).toBe(1);
    expect(bandLevel(TOON, -1)).toBe(0);
    expect(TOON.bands.length).toBe(TOON.thresholds.length + 1);
    expect(TOON.bands.length).toBeGreaterThanOrEqual(2);
    expect(TOON.bands.length).toBeLessThanOrEqual(3);
    expect(LIGHT.shadowLevel).toBeGreaterThan(0.4);
    expect(LIGHT.shadowLevel).toBeLessThan(0.8);
  });

  it("the hull doubles the triangles with reversed winding and flags the copy", () => {
    const box = new BoxGeometry();
    const hull = withHull(box);
    expect(hull.getIndex()?.count).toBe((box.getIndex()?.count ?? 0) * 2);
    const flags = hull.getAttribute("outlineFlag");
    expect(flags.getX(0)).toBe(0);
    expect(flags.getX(flags.count - 1)).toBe(1);
    expect(hull.userData.hull).toBe(true);
  });
});
