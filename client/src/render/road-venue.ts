import { halfWidthAt, surfaceHeight, type Track, type TrackData } from "@game/shared";
import {
  type BufferGeometry,
  Color,
  DoubleSide,
  Group,
  Matrix4,
  Mesh,
  PlaneGeometry,
  Quaternion,
  type Texture,
  Vector3,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { CITY_TINTS, CROWD_COLOURS, ENV, type EnvironmentColours } from "../theme/tokens.js";
import type { CarKit } from "./car-model.js";
import type { QualityPreset } from "./quality.js";
import {
  ROAD_VENUE,
  type RoadSpot,
  type RoadVenueLayout,
  roadBarrierAt,
  roadVenueLayout,
  scatterRoadScenery,
} from "./road-venue-layout.js";
import {
  BILLBOARD_ATLAS_COLUMNS,
  BILLBOARD_ATLAS_ROWS,
  BILLBOARD_COUNT,
  billboardAtlasTexture,
  gantrySignTexture,
  SHOP_ATLAS_COLUMNS,
  SHOP_ATLAS_ROWS,
  type SignageStyle,
  shopAtlasTexture,
  type TimingTower,
  timingTower,
} from "./signage.js";
import { fenceTexture, seededRandom } from "./textures.js";
import { tag, toonMaterial } from "./toon.js";
import { stations, sweep } from "./track-geometry.js";
import {
  addCarPark,
  addCrowd,
  addDecalMesh,
  atlasCell,
  groundGeometry,
  matrixAt,
  PropBatch,
  SCENERY_PROPS,
} from "./venue.js";
import type { Rect } from "./venue-layout.js";
import { toWorld } from "./world.js";

/**
 * The venue round a road course or street circuit (prompt 14 part 4), from
 * road-venue-layout.ts and the props in venue_props_01.glb: pit garages, grandstands with a
 * crowd, marshal posts, billboards, the start/finish gantry, a timing pylon, a paddock and
 * car park, scenery, and on a street circuit city blocks with shop signs and catch fences
 * on the close walls. Built the same way as the oval's venue (venue.ts): one instanced mesh
 * per prop, every textured part merged into one mesh per texture.
 */

const FLAG_COLOURS = CROWD_COLOURS.slice(0, 6);
const TRUCK_COLOURS = CROWD_COLOURS;
/** Catch fences: height above the barrier cap, m. */
const FENCE_HEIGHT = 3.2;

export interface RoadVenue {
  readonly group: Group;
  readonly textures: readonly Texture[];
  readonly tower: TimingTower;
  readonly layout: RoadVenueLayout;
}

export function buildRoadVenue(
  track: Track,
  data: TrackData,
  model: Group,
  kit: CarKit,
  preset: QualityPreset,
  style: SignageStyle,
  env: EnvironmentColours,
): RoadVenue {
  const group = new Group();
  group.name = "venue";
  const textures: Texture[] = [];
  const rnd = seededRandom(20261210);
  const layout = roadVenueLayout(track, data);
  const gy = layout.groundY;
  const props = new PropBatch(model, env);
  const { place } = props;
  const at = (p: RoadSpot) => matrixAt(p.x, p.y, gy, p.yaw);

  // Pit garages, grandstands (press box on the middle main section, flags on the roofs).
  for (const p of layout.pits) place("pit_stall", at(p));
  const standGroups = layout.stands.map((g) => ({ tall: false, matrices: g.sections.map(at) }));
  for (const g of standGroups) for (const m of g.matrices) place("grandstand", m);
  const main = standGroups[0]?.matrices ?? [];
  const middle = main[Math.floor(main.length / 2)];
  if (middle) place("press_box", middle.clone().multiply(translation(0, 12.4, 9.5)));
  if (preset.flags) {
    let i = 0;
    for (const g of standGroups) {
      for (const m of g.matrices) {
        if (i % 2 === 0) {
          place("flag_pole", m.clone().multiply(translation(-11, 12.4, 14.4)), FLAG_COLOURS[i % 6]);
        }
        i++;
      }
    }
  }

  // Marshal posts, billboards, the timing pylon and the gantry over the line.
  for (const m of layout.marshals) place("marshal_post", at(m));
  const boards = layout.billboards.map((b) => ({ matrix: at(b), brand: b.brand }));
  for (const b of boards) place("billboard", b.matrix);
  if (layout.pylon) place("timing_pylon", at(layout.pylon));
  // The gantry stands at the height of the road at the line, its legs a little sunk so they
  // reach the bank behind the barriers.
  // Its legs stand behind the barriers and the garage wall, where no car can reach.
  const g = layout.gantry.spot;
  place(layout.gantry.name, matrixAt(g.x, g.y, surfaceHeight(track, 0, 0) - 0.5, g.yaw));

  // Paddock: garage blocks and team trucks behind the pits.
  for (const p of layout.paddock.garages) place("garage_block", at(p));
  layout.paddock.trucks.forEach((t, k) => {
    place("team_truck", at(t), TRUCK_COLOURS[(k * 3) % TRUCK_COLOURS.length]);
  });

  // City blocks, each a tint of the palette, with a shop sign.
  const shops: { kind: string; matrix: Matrix4; shop: number }[] = [];
  for (const c of layout.city) {
    const matrix = at(c.spot);
    place(c.kind, matrix, CITY_TINTS[Math.floor(rnd() * CITY_TINTS.length)]);
    shops.push({ kind: c.kind, matrix, shop: c.shop });
  }

  // Scenery from the theme's mix.
  for (const item of scatterRoadScenery(track, layout, preset.trees, rnd)) {
    const shade = 0.82 + rnd() * 0.3;
    const scale = item.kind === "rock" ? 0.7 + rnd() * 1.1 : 0.8 + rnd() * 0.55;
    place(
      SCENERY_PROPS[item.kind],
      matrixAt(item.x, item.y, gy, rnd() * Math.PI * 2, scale),
      new Color(shade, shade * (0.95 + rnd() * 0.1), shade * 0.9).getHex(),
    );
  }

  // Catch fences on the close barriers: a mesh on the barrier cap (Medium and up) and posts.
  const fenceRuns = layout.fences.map((f) => ({
    ...f,
    list: stations(track, 3, f.s0, f.s1),
    lateral: (s: number) =>
      (f.side === "left" ? -1 : 1) *
      (halfWidthAt(track, s) + roadBarrierAt(track, s, f.side) + ROAD_VENUE.barrierThickness / 2),
  }));
  const top = (s: number, lateral: number) => surfaceHeight(track, s, lateral) + 1.1;
  for (const run of fenceRuns) {
    for (const st of stations(track, preset.fencePostSpacing, run.s0, run.s1)) {
      const l = run.lateral(st.s);
      const p = toWorld(st.x + st.rx * l, st.y + st.ry * l, top(st.s, l));
      const q = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), st.heading);
      const m = new Matrix4().compose(p, q, new Vector3(1, 1, 1));
      place("fence_post", m);
    }
  }
  if (preset.fenceMesh && fenceRuns.length > 0) {
    const fence = fenceTexture();
    textures.push(fence);
    const parts = fenceRuns.map((run) =>
      sweep(
        run.list,
        (st) => {
          const l = run.lateral(st.s);
          return [
            [l, top(st.s, l)],
            [l, top(st.s, l) + FENCE_HEIGHT],
          ];
        },
        { uv: (s, j) => [s / 1.5, j * FENCE_HEIGHT] },
      ),
    );
    const merged = mergeGeometries(parts, false);
    for (const p of parts) p.dispose();
    if (merged) {
      const mesh = new Mesh(merged, toonMaterial({ map: fence, alphaTest: 0.5, side: DoubleSide }));
      group.add(tag(mesh, "decal"));
    }
  }

  props.build(group, preset);

  // Textured parts: the gantry sign, the pylon, the billboards (one atlas) and the shop signs
  // (one atlas).
  const gantrySign = gantrySignTexture(track.def.name, style);
  const tower = timingTower(style);
  const series = data.series === "practice" ? "stock" : data.series;
  const atlas = billboardAtlasTexture(style, layout.theme.sponsors, series);
  textures.push(gantrySign, tower.texture, atlas);
  addDecalMesh(
    group,
    mergePlacedParts(props.placedPart(layout.gantry.name, "sign_gantry")),
    gantrySign,
  );
  addDecalMesh(
    group,
    mergePlacedParts(props.placedPart("timing_pylon", "pylon_face")),
    tower.texture,
  );
  const boardFace = props.template("billboard").textured.get("billboard_face");
  if (boardFace && boards.length > 0) {
    const cells = boards.map((b) =>
      atlasCell(
        boardFace,
        b.matrix,
        b.brand % BILLBOARD_COUNT,
        BILLBOARD_ATLAS_COLUMNS,
        BILLBOARD_ATLAS_ROWS,
      ),
    );
    addDecalMesh(group, mergeGeometries(cells, false) ?? undefined, atlas);
    for (const c of cells) c.dispose();
  }
  if (shops.length > 0) {
    const shopAtlas = shopAtlasTexture();
    textures.push(shopAtlas);
    const cells = shops.flatMap((s) => {
      if (s.shop < 0) return [];
      const face = props.template(s.kind).textured.get("shop_face");
      return face ? [atlasCell(face, s.matrix, s.shop, SHOP_ATLAS_COLUMNS, SHOP_ATLAS_ROWS)] : [];
    });
    addDecalMesh(group, mergeGeometries(cells, false) ?? undefined, shopAtlas);
    for (const c of cells) c.dispose();
  }

  addCrowd(
    group,
    () => props.template("grandstand").root,
    props.template("crowd_person").root,
    standGroups,
    preset,
    rnd,
  );
  addRoadGround(group, layout, env, kit, preset, rnd);
  props.dispose();
  return { group, textures, tower, layout };
}

function translation(x: number, y: number, z: number): Matrix4 {
  return new Matrix4().makeTranslation(x, y, z);
}

function mergePlacedParts(
  parts: readonly { geometry: BufferGeometry; matrix: Matrix4 }[],
): BufferGeometry | undefined {
  if (parts.length === 0) return undefined;
  const placed = parts.map((p) => p.geometry.clone().applyMatrix4(p.matrix));
  const merged = mergeGeometries(placed, false) ?? undefined;
  for (const p of placed) p.dispose();
  return merged;
}

/** The outfield (patches of grass, or pavement in a city), the paddock and the car park. */
function addRoadGround(
  group: Group,
  layout: RoadVenueLayout,
  env: EnvironmentColours,
  kit: CarKit,
  preset: QualityPreset,
  rnd: () => number,
): void {
  const gy = layout.groundY;
  const radius = Math.max(2300, layout.hillsInner + 1150);
  const disc = groundGeometry(radius, rnd, env).translate(0, gy + 0.03, 0);
  const ground = new Mesh(disc, toonMaterial({ vertexColors: true }));
  ground.receiveShadow = preset.shadows;
  group.add(tag(ground, "ground"));

  const { x, y, heading } = layout.frame;
  const point = (u: number, v: number) => ({
    x: x + u * Math.cos(heading) - v * Math.sin(heading),
    y: y + u * Math.sin(heading) + v * Math.cos(heading),
  });
  const patches: { rect: Rect; colour: number }[] = [];
  if (layout.paddock.ground) patches.push({ rect: layout.paddock.ground, colour: ENV.concrete });
  if (layout.carPark) patches.push({ rect: layout.carPark, colour: ENV.parking });
  for (const { rect: r, colour } of patches) {
    const g = new PlaneGeometry(r.u1 - r.u0, r.v1 - r.v0).rotateX(-Math.PI / 2);
    g.rotateY(heading);
    const centre = point((r.u0 + r.u1) / 2, (r.v0 + r.v1) / 2);
    const c = toWorld(centre.x, centre.y, gy + 0.01);
    g.translate(c.x, c.y, c.z);
    const m = toonMaterial({
      color: colour,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    });
    const mesh = new Mesh(g, m);
    mesh.receiveShadow = preset.shadows;
    group.add(tag(mesh, "ground"));
  }
  if (layout.carPark)
    addCarPark(group, layout.carPark, heading, point, gy + 0.01, kit, preset, rnd);
}
