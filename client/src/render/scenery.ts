import { poseAt, type Track } from "@game/shared";
import {
  BoxGeometry,
  BufferGeometry,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
} from "three";
import { PALETTE } from "./palette.js";
import { toWorld } from "./world.js";

const GROUND_RADIUS = 1400;
const GROUND_SEGMENTS = 24;
const INFIELD_INSET = 0.5;
const INFIELD_HEIGHT = -0.02;
const INFIELD_RING_POINTS = 96;
const STAND = { length: 260, depth: 24, height: 14, gap: 12, roofHeight: 2 };
const TREE_RING_GAP = 90;
const TREE_SPACING = 70;
const TREE = { trunkHeight: 2, trunkRadius: 0.4, crownHeight: 9, crownRadius: 3.5, segments: 6 };

function mat(color: number): MeshStandardMaterial {
  return new MeshStandardMaterial({ color, flatShading: true, roughness: 1 });
}

/**
 * Simple low-poly surroundings made in code: ground, infield, a grandstand along the
 * front straight and a ring of trees. Gives the eye something to judge speed by.
 */
export function buildScenery(track: Track): Group {
  const group = new Group();
  group.name = "scenery";

  const ground = new Mesh(
    new CircleGeometry(GROUND_RADIUS, GROUND_SEGMENTS),
    mat(PALETTE.outfield),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.05;
  group.add(ground);

  // Infield: a slightly brighter green inside the inner edge, built from the centreline.
  const infield = new Mesh(infieldGeometry(track), mat(PALETTE.infield));
  group.add(infield);

  // Grandstand outside the front straight (start line at distance 0, outside = right).
  const start = poseAt(track, 0);
  const standOffset = track.halfWidth + STAND.gap + STAND.depth / 2;
  const standPos = toWorld(
    start.x + Math.sin(start.heading) * standOffset,
    start.y - Math.cos(start.heading) * standOffset,
    STAND.height / 2,
  );
  const stand = new Mesh(
    new BoxGeometry(STAND.length, STAND.height, STAND.depth),
    mat(PALETTE.stand),
  );
  stand.position.copy(standPos);
  stand.rotation.y = start.heading;
  group.add(stand);
  const roof = new Mesh(
    new BoxGeometry(STAND.length + 4, STAND.roofHeight, STAND.depth + 6),
    mat(PALETTE.standRoof),
  );
  roof.position.set(standPos.x, STAND.height + STAND.roofHeight / 2, standPos.z);
  roof.rotation.y = start.heading;
  group.add(roof);

  // Trees on a ring outside the track, skipping the grandstand.
  const trunkGeo = new CylinderGeometry(
    TREE.trunkRadius,
    TREE.trunkRadius,
    TREE.trunkHeight,
    TREE.segments,
  );
  const crownGeo = new ConeGeometry(TREE.crownRadius, TREE.crownHeight, TREE.segments);
  const trunkMat = mat(PALETTE.treeTrunk);
  const crownMat = mat(PALETTE.treeLeaves);
  const count = Math.floor(track.length / TREE_SPACING);
  for (let i = 0; i < count; i++) {
    const s = (i / count) * track.length;
    const nearStand =
      s < STAND.length / 2 + TREE_SPACING || s > track.length - STAND.length / 2 - TREE_SPACING;
    if (nearStand) continue;
    const pose = poseAt(track, s);
    // Alternate the distance so the ring looks less regular.
    const offset = track.halfWidth + TREE_RING_GAP + (i % 3) * 18;
    const p = toWorld(
      pose.x + Math.sin(pose.heading) * offset,
      pose.y - Math.cos(pose.heading) * offset,
    );
    const trunk = new Mesh(trunkGeo, trunkMat);
    trunk.position.set(p.x, TREE.trunkHeight / 2, p.z);
    const crown = new Mesh(crownGeo, crownMat);
    crown.position.set(p.x, TREE.trunkHeight + TREE.crownHeight / 2, p.z);
    group.add(trunk, crown);
  }
  return group;
}

/** A fan of triangles from the middle of the oval to points just inside the inner edge. */
function infieldGeometry(track: Track): BufferGeometry {
  const ring: { x: number; y: number }[] = [];
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < INFIELD_RING_POINTS; i++) {
    const pose = poseAt(track, (i / INFIELD_RING_POINTS) * track.length);
    const inner = track.halfWidth + INFIELD_INSET;
    const x = pose.x - Math.sin(pose.heading) * inner;
    const y = pose.y + Math.cos(pose.heading) * inner;
    ring.push({ x, y });
    cx += x / INFIELD_RING_POINTS;
    cy += y / INFIELD_RING_POINTS;
  }
  const centre = toWorld(cx, cy, INFIELD_HEIGHT);
  const positions: number[] = [];
  ring.forEach((point, i) => {
    const next = ring[(i + 1) % ring.length];
    if (!next) return;
    const a = toWorld(point.x, point.y, INFIELD_HEIGHT);
    const b = toWorld(next.x, next.y, INFIELD_HEIGHT);
    // The ring runs counter-clockwise seen from above, so (centre, a, b) faces up.
    positions.push(centre.x, centre.y, centre.z, a.x, a.y, a.z, b.x, b.y, b.z);
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}
