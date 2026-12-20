import {
  buildTrack,
  GT_DIMENSIONS,
  GT_MAKE_IDS,
  GT_MAKE_PARAMS,
  type GtMakeId,
  OPEN_CAR,
  OPEN_FRONT_OVERHANG,
  OPEN_FRONT_TRACK_HALF,
  OPEN_HEIGHT,
  OPEN_REAR_TRACK_HALF,
  OPEN_TYRE_DIAMETER,
  OPEN_WHEELBASE,
  STOCK_CAR,
  startGantrySpan,
  TRACK_LIST,
} from "@game/shared";
import { Box3, type Group, type Mesh, type Object3D, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { describe, expect, it } from "vitest";
// Inlined as data URLs so the test needs no file system access (no Node types in client/).
import gtBrennvikData from "../../../assets/export/models/car_gt_brennvik_01.glb?inline";
import gtCftData from "../../../assets/export/models/car_gt_cft_01.glb?inline";
import gtIlvaneData from "../../../assets/export/models/car_gt_ilvane_01.glb?inline";
import gtOstvaldData from "../../../assets/export/models/car_gt_ostvald_01.glb?inline";
import openCarData from "../../../assets/export/models/car_open_01.glb?inline";
import carData from "../../../assets/export/models/car_stock_01.glb?inline";
import venueData from "../../../assets/export/models/venue_props_01.glb?inline";
import { CAR_SHAPES } from "./car-motion.js";
import { roadGantryName } from "./road-venue-layout.js";
import { footbridgeName, gantryName } from "./venue-layout.js";

async function load(dataUrl: string): Promise<Group> {
  const base64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const gltf = await new GLTFLoader().parseAsync(bytes.buffer, "");
  return gltf.scene;
}

function node(root: Object3D, name: string): Object3D {
  const found = root.getObjectByName(name);
  if (!found) throw new Error(`missing node ${name}`);
  return found;
}

function triangles(root: Object3D): number {
  let count = 0;
  root.traverse((n) => {
    const mesh = n as Mesh;
    if (!mesh.isMesh) return;
    const g = mesh.geometry;
    count += (g.index ? g.index.count : g.getAttribute("position").count) / 3;
  });
  return count;
}

function materialNames(root: Object3D): Set<string> {
  const names = new Set<string>();
  root.traverse((n) => {
    const mesh = n as Mesh;
    if (mesh.isMesh) names.add((mesh.material as { name: string }).name);
  });
  return names;
}

/** Size tolerance against the shared car dimensions, m. */
const TOLERANCE = 0.02;

describe("car_stock_01.glb", async () => {
  const car = await load(carData);

  it("detailed level matches the shared car's length and width", () => {
    const size = new Box3().setFromObject(node(car, "car_lod0")).getSize(new Vector3());
    // Three.js axes: X forward (length), Z sideways (width), Y up.
    expect(Math.abs(size.x - 2 * STOCK_CAR.halfLength)).toBeLessThan(TOLERANCE);
    expect(Math.abs(size.z - 2 * STOCK_CAR.halfWidth)).toBeLessThan(TOLERANCE);
    expect(size.y).toBeGreaterThan(1.1);
    expect(size.y).toBeLessThan(1.45);
  });

  it("far level fits the shared box (it has no mirrors, so it is a little narrower)", () => {
    const size = new Box3().setFromObject(node(car, "car_lod1")).getSize(new Vector3());
    expect(Math.abs(size.x - 2 * STOCK_CAR.halfLength)).toBeLessThan(TOLERANCE);
    expect(size.z).toBeLessThanOrEqual(2 * STOCK_CAR.halfWidth + TOLERANCE);
    expect(size.z).toBeGreaterThan(2 * STOCK_CAR.halfWidth - 0.1);
  });

  it("sits on the ground, centred on the car's origin", () => {
    const box = new Box3().setFromObject(node(car, "car_lod0"));
    expect(Math.abs(box.min.y)).toBeLessThan(0.01);
    expect(Math.abs(box.max.x + box.min.x)).toBeLessThan(TOLERANCE);
    expect(Math.abs(box.max.z + box.min.z)).toBeLessThan(TOLERANCE);
  });

  it("stays within the triangle budget (detailed < 10k, far level much cheaper)", () => {
    const near = triangles(node(car, "car_lod0"));
    const far = triangles(node(car, "car_lod1"));
    expect(near).toBeLessThan(10_000);
    expect(far).toBeLessThan(near / 3);
  });

  it("has the livery materials and four wheel pivots per level", () => {
    for (const lod of ["lod0", "lod1"]) {
      const names = materialNames(node(car, `car_${lod}`));
      for (const m of ["paint", "stripe", "decal_number_l", "taillight", "glass", "tyre", "rim"]) {
        expect(names.has(m), `${lod} ${m}`).toBe(true);
      }
      for (const w of ["fl", "fr", "rl", "rr"]) node(car, `${lod}_wheel_${w}`);
    }
  });
});

describe("car_open_01.glb (SRL Open)", async () => {
  const car = await load(openCarData);

  it("detailed level matches the shared open car's length, width and height", () => {
    const size = new Box3().setFromObject(node(car, "car_lod0")).getSize(new Vector3());
    expect(Math.abs(size.x - 2 * OPEN_CAR.halfLength)).toBeLessThan(TOLERANCE);
    expect(Math.abs(size.z - 2 * OPEN_CAR.halfWidth)).toBeLessThan(TOLERANCE);
    expect(Math.abs(size.y - OPEN_HEIGHT)).toBeLessThan(TOLERANCE);
  });

  it("far level keeps the same box (wheels and wings carry the silhouette)", () => {
    const size = new Box3().setFromObject(node(car, "car_lod1")).getSize(new Vector3());
    expect(Math.abs(size.x - 2 * OPEN_CAR.halfLength)).toBeLessThan(TOLERANCE);
    expect(size.z).toBeLessThanOrEqual(2 * OPEN_CAR.halfWidth + TOLERANCE);
    expect(size.z).toBeGreaterThan(2 * OPEN_CAR.halfWidth - 0.1);
  });

  it("sits on the ground, centred on the car's origin", () => {
    const box = new Box3().setFromObject(node(car, "car_lod0"));
    expect(Math.abs(box.min.y)).toBeLessThan(0.01);
    expect(Math.abs(box.max.x + box.min.x)).toBeLessThan(TOLERANCE);
    expect(Math.abs(box.max.z + box.min.z)).toBeLessThan(TOLERANCE);
  });

  it("puts the wheels where the shared constants say (and the renderer's shape agrees)", () => {
    const radius = OPEN_TYRE_DIAMETER / 2;
    const front = OPEN_CAR.halfLength - OPEN_FRONT_OVERHANG;
    const expected = {
      fl: [front, OPEN_FRONT_TRACK_HALF],
      fr: [front, -OPEN_FRONT_TRACK_HALF],
      rl: [front - OPEN_WHEELBASE, OPEN_REAR_TRACK_HALF],
      rr: [front - OPEN_WHEELBASE, -OPEN_REAR_TRACK_HALF],
    } as const;
    for (const [w, [x, y]] of Object.entries(expected)) {
      const p = node(car, `lod0_wheel_${w}`).position;
      // glTF: Z sideways with +Y (Blender left) becoming -Z.
      expect(p.x, w).toBeCloseTo(x, 3);
      expect(p.z, w).toBeCloseTo(-y, 3);
      expect(p.y, w).toBeCloseTo(radius, 3);
    }
    const shape = CAR_SHAPES.open;
    expect(shape?.tyreRadius).toBeCloseTo(radius, 6);
    expect(shape?.wheelbase).toBeCloseTo(OPEN_WHEELBASE, 6);
    expect(shape?.rearAxle).toBeCloseTo(front - OPEN_WHEELBASE, 6);
    expect(shape?.halfTrack).toBeCloseTo(OPEN_REAR_TRACK_HALF, 6);
  });

  it("stays within the triangle budget (detailed < 10k, far level much cheaper)", () => {
    const near = triangles(node(car, "car_lod0"));
    const far = triangles(node(car, "car_lod1"));
    expect(near).toBeLessThan(10_000);
    expect(far).toBeLessThan(near / 3);
  });

  it("has the livery materials, decal slots and four wheel pivots per level", () => {
    for (const lod of ["lod0", "lod1"]) {
      const names = materialNames(node(car, `car_${lod}`));
      for (const m of ["paint", "stripe", "decal_number_l", "decal_number_nose", "taillight"]) {
        expect(names.has(m), `${lod} ${m}`).toBe(true);
      }
      for (const w of ["fl", "fr", "rl", "rr"]) node(car, `${lod}_wheel_${w}`);
    }
    const near = materialNames(node(car, "car_lod0"));
    // The helmet has its own parts since prompt 21 (the player's helmet design paints them).
    for (const m of [
      "decal_sponsor_l",
      "decal_sponsor_wing_l",
      "decal_badge_l",
      "glass",
      "helmet",
      "helmet_trim",
    ]) {
      expect(near.has(m), m).toBe(true);
    }
  });
});

const GT_MODEL_DATA: Readonly<Record<GtMakeId, string>> = {
  cft: gtCftData,
  brennvik: gtBrennvikData,
  ostvald: gtOstvaldData,
  ilvane: gtIlvaneData,
};

for (const make of GT_MAKE_IDS) {
  describe(`car_gt_${make}_01.glb (SRL GT, prompt 17)`, async () => {
    const car = await load(GT_MODEL_DATA[make]);
    const d = GT_DIMENSIONS[make];
    const params = GT_MAKE_PARAMS[make];

    it("detailed level matches the make's physics size: length, width and wing height", () => {
      const size = new Box3().setFromObject(node(car, "car_lod0")).getSize(new Vector3());
      expect(Math.abs(size.x - 2 * params.halfLength)).toBeLessThan(TOLERANCE);
      expect(Math.abs(size.z - 2 * params.halfWidth)).toBeLessThan(TOLERANCE);
      expect(Math.abs(size.y - d.wingHeight)).toBeLessThan(TOLERANCE);
    });

    it("the roof is at the body height, under the wing", () => {
      const roof = new Box3().setFromObject(node(car, "lod0_greenhouse"));
      expect(Math.abs(roof.max.y - d.height)).toBeLessThan(0.1);
    });

    it("far level keeps the length and the width", () => {
      const size = new Box3().setFromObject(node(car, "car_lod1")).getSize(new Vector3());
      expect(Math.abs(size.x - 2 * params.halfLength)).toBeLessThan(TOLERANCE);
      expect(size.z).toBeLessThanOrEqual(2 * params.halfWidth + TOLERANCE);
      expect(size.z).toBeGreaterThan(2 * params.halfWidth - 0.1);
    });

    it("sits on the ground, centred on the car's origin", () => {
      const box = new Box3().setFromObject(node(car, "car_lod0"));
      expect(Math.abs(box.min.y)).toBeLessThan(0.01);
      expect(Math.abs(box.max.x + box.min.x)).toBeLessThan(TOLERANCE);
      expect(Math.abs(box.max.z + box.min.z)).toBeLessThan(TOLERANCE);
    });

    it("puts the wheels where the make's dimensions say (and the renderer's shape agrees)", () => {
      const front = d.length / 2 - d.frontOverhang;
      const rear = -d.length / 2 + d.rearOverhang;
      const expected = {
        fl: [front, d.frontTrackHalf, d.frontTyreDiameter / 2],
        fr: [front, -d.frontTrackHalf, d.frontTyreDiameter / 2],
        rl: [rear, d.rearTrackHalf, d.rearTyreDiameter / 2],
        rr: [rear, -d.rearTrackHalf, d.rearTyreDiameter / 2],
      } as const;
      for (const [w, [x, y, r]] of Object.entries(expected)) {
        const p = node(car, `lod0_wheel_${w}`).position;
        expect(p.x, w).toBeCloseTo(x, 3);
        expect(p.z, w).toBeCloseTo(-y, 3);
        expect(p.y, w).toBeCloseTo(r, 3);
      }
      expect(front - rear).toBeCloseTo(params.wheelbase, 6);
      const shape = CAR_SHAPES[`gt:${make}`];
      expect(shape?.wheelbase).toBeCloseTo(d.wheelbase, 6);
      expect(shape?.rearAxle).toBeCloseTo(rear, 6);
      expect(shape?.halfTrack).toBeCloseTo(d.rearTrackHalf, 6);
      expect(shape?.tyreRadius).toBeCloseTo(d.rearTyreDiameter / 2, 6);
    });

    it("stays within the triangle budget (detailed < 10k, far level much cheaper)", () => {
      const near = triangles(node(car, "car_lod0"));
      const far = triangles(node(car, "car_lod1"));
      expect(near).toBeLessThan(10_000);
      expect(far).toBeLessThan(near / 3);
    });

    it("has the livery materials, the make's decal slots and four wheel pivots per level", () => {
      for (const lod of ["lod0", "lod1"]) {
        const names = materialNames(node(car, `car_${lod}`));
        for (const m of ["paint", "stripe", "decal_number_l", "decal_lamp_l", "decal_grille"]) {
          expect(names.has(m), `${lod} ${m}`).toBe(true);
        }
        expect(names.has("taillight"), `${lod} taillight`).toBe(true);
        for (const w of ["fl", "fr", "rl", "rr"]) node(car, `${lod}_wheel_${w}`);
      }
      const near = materialNames(node(car, "car_lod0"));
      for (const m of [
        "helmet",
        "helmet_trim",
        "decal_vent_l",
        "decal_make_nose",
        "decal_make_tail",
        "decal_badge_l",
        "decal_sponsor_l",
        "decal_number_roof",
        "decal_banner",
        "glass",
      ]) {
        expect(near.has(m), m).toBe(true);
      }
    });
  });
}

describe("venue_props_01.glb", async () => {
  const venue = await load(venueData);
  const props = [
    "grandstand",
    "grandstand_tall",
    "press_box",
    "crowd_person",
    "light_tower",
    "garage_block",
    "pit_stall",
    "media_centre",
    "team_truck",
    "timing_pylon",
    "billboard",
    "flag_pole",
    "tree_conifer",
    "tree_broadleaf",
    "tree_palm",
    "cactus",
    "rock",
    "bush",
    "fence_post",
  ];

  it("has every prop the venue layout places", () => {
    for (const p of props) node(venue, p);
  });

  it("marks the grandstands' seat blocks for the crowd", () => {
    const seats = (name: string) =>
      node(venue, name).children.filter((c) => c.name.startsWith("seats_")).length;
    expect(seats("grandstand")).toBe(16 * 3);
    expect(seats("grandstand_tall")).toBe(30 * 3);
  });

  it("has a gantry and a footbridge spanning every oval's width", () => {
    for (const data of TRACK_LIST.filter((d) => !d.def.road)) {
      const width = data.def.width;
      for (const prop of [gantryName(width), footbridgeName(width)]) {
        const size = new Box3().setFromObject(node(venue, prop)).getSize(new Vector3());
        expect(size.z, prop).toBeGreaterThan(width + 4);
      }
    }
  });

  it("has a start gantry over every road course's barriers (prompt 14)", () => {
    for (const data of TRACK_LIST.filter((d) => d.def.road)) {
      const span = startGantrySpan(buildTrack(data.def));
      if (span === undefined) throw new Error(`${data.def.id}: no gantry span`);
      const name = roadGantryName(span);
      const size = new Box3().setFromObject(node(venue, name)).getSize(new Vector3());
      expect(size.z, name).toBeGreaterThan(span.left + span.right - 0.5);
    }
  });
});
