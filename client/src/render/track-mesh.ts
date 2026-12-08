import { poseAt, surfaceHeight, type Track } from "@game/shared";
import { BufferGeometry, Float32BufferAttribute, Group, Mesh, MeshStandardMaterial } from "three";
import { PALETTE } from "./palette.js";
import { toWorld } from "./world.js";

/** Distance between cross-sections in metres. Larger = more low-poly. */
const SAMPLE_SPACING = 8;
/** Lift above the ground to avoid z-fighting, in metres. */
const SURFACE_LIFT = 0.03;
const LINE_LIFT = 0.06;
const EDGE_LINE_WIDTH = 0.35;
const EDGE_LINE_INSET = 0.4;
const START_LINE_DEPTH = 1.2;
const WALL_THICKNESS = 0.6;
/** The wall's outer face goes down to this height (below the outfield). */
const WALL_FOOT = -0.5;

type Section = (lateral: number, heightOffset?: number) => [number, number, number];

function sectionsAlong(track: Track): Section[] {
  const count = Math.max(8, Math.round(track.length / SAMPLE_SPACING));
  const sections: Section[] = [];
  for (let i = 0; i <= count; i++) {
    const s = (i / count) * track.length;
    const pose = poseAt(track, s);
    const rx = Math.sin(pose.heading);
    const ry = -Math.cos(pose.heading);
    sections.push((lateral, heightOffset = SURFACE_LIFT) => {
      const p = toWorld(
        pose.x + rx * lateral,
        pose.y + ry * lateral,
        surfaceHeight(track, s, lateral) + heightOffset,
      );
      return [p.x, p.y, p.z];
    });
  }
  return sections;
}

/**
 * A strip between two profiles along the whole track. `profile` returns two vertices per
 * section, ordered so that turning from the first to the second is counter-clockwise
 * seen from the visible side (for a flat surface: left edge, then right edge).
 */
function strip(
  sections: Section[],
  profile: (section: Section) => readonly [[number, number, number], [number, number, number]],
  color: number,
): Mesh {
  const positions: number[] = [];
  for (let i = 0; i < sections.length - 1; i++) {
    const a = sections[i];
    const b = sections[i + 1];
    if (!a || !b) continue;
    const [a0, a1] = profile(a);
    const [b0, b1] = profile(b);
    // Two triangles per quad. Non-indexed, so flat shading gives crisp facets.
    positions.push(...a0, ...a1, ...b0, ...a1, ...b1, ...b0);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  const material = new MeshStandardMaterial({ color, flatShading: true, roughness: 0.95 });
  return new Mesh(geometry, material);
}

function startLine(track: Track): Mesh {
  const positions: number[] = [];
  const pose0 = poseAt(track, 0);
  const pose1 = poseAt(track, START_LINE_DEPTH);
  const corner = (pose: typeof pose0, s: number, lateral: number) => {
    const rx = Math.sin(pose.heading);
    const ry = -Math.cos(pose.heading);
    const p = toWorld(
      pose.x + rx * lateral,
      pose.y + ry * lateral,
      surfaceHeight(track, s, lateral) + LINE_LIFT,
    );
    return [p.x, p.y, p.z] as const;
  };
  const hw = track.halfWidth;
  const a0 = corner(pose0, 0, -hw);
  const a1 = corner(pose0, 0, hw);
  const b0 = corner(pose1, START_LINE_DEPTH, -hw);
  const b1 = corner(pose1, START_LINE_DEPTH, hw);
  positions.push(...a0, ...a1, ...b0, ...a1, ...b1, ...b0);
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return new Mesh(
    geometry,
    new MeshStandardMaterial({ color: PALETTE.startLine, flatShading: true }),
  );
}

/** Low-poly meshes for the racing surface, edge lines, start line and outer wall. */
export function buildTrackMeshes(track: Track): Group {
  const group = new Group();
  group.name = "track";
  const sections = sectionsAlong(track);
  const hw = track.halfWidth;
  const wallHeight = track.def.wallHeight;

  group.add(strip(sections, (sec) => [sec(-hw), sec(hw)], PALETTE.asphalt));
  // Edge lines just inside both edges of the racing surface.
  group.add(
    strip(
      sections,
      (sec) => [
        sec(-hw + EDGE_LINE_INSET, LINE_LIFT),
        sec(-hw + EDGE_LINE_INSET + EDGE_LINE_WIDTH, LINE_LIFT),
      ],
      PALETTE.edgeLine,
    ),
  );
  group.add(
    strip(
      sections,
      (sec) => [
        sec(hw - EDGE_LINE_INSET - EDGE_LINE_WIDTH, LINE_LIFT),
        sec(hw - EDGE_LINE_INSET, LINE_LIFT),
      ],
      PALETTE.edgeLine,
    ),
  );
  group.add(startLine(track));

  // Outer wall: inner face, top, and an outer face down to the outfield.
  const wallTop = (sec: Section, lateral: number) => sec(lateral, wallHeight);
  const atLateralHeight = (sec: Section, lateral: number, height: number) => {
    const [x, , z] = sec(lateral, 0);
    return [x, height, z] as [number, number, number];
  };
  group.add(strip(sections, (sec) => [sec(hw, 0), wallTop(sec, hw)], PALETTE.wall));
  group.add(
    strip(
      sections,
      (sec) => [wallTop(sec, hw), wallTop(sec, hw + WALL_THICKNESS)],
      PALETTE.wallTop,
    ),
  );
  group.add(
    strip(
      sections,
      (sec) => [
        wallTop(sec, hw + WALL_THICKNESS),
        atLateralHeight(sec, hw + WALL_THICKNESS, WALL_FOOT),
      ],
      PALETTE.wall,
    ),
  );
  return group;
}
