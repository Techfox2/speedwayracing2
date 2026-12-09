import {
  BufferGeometry,
  CircleGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  type Vector3,
} from "three";
import { type EnvironmentColours, LIGHT } from "../theme/tokens.js";
import { seededRandom } from "./textures.js";
import { tag, toonMaterial, unlitMaterial } from "./toon.js";

/**
 * Sky dome in flat bands with hard edges (design language: no gradients), plus a flat sun
 * disc. Unlit (category `sky`). Rings sit exactly on the band edges, so every face has one
 * colour and the edges are clean.
 */
function skyBands(env: EnvironmentColours) {
  return [
    { from: 0.62, colour: env.skyTop },
    { from: 0.2, colour: env.skyMid },
    { from: 0.05, colour: env.skyLow },
    { from: -1, colour: env.haze },
  ] as const;
}

export function buildSkyDome(radius: number, sunDirection: Vector3, env: EnvironmentColours): Mesh {
  const bands = skyBands(env);
  const bandColour = (elevation: number): number => {
    for (const band of bands) if (elevation >= band.from) return band.colour;
    return env.haze;
  };
  // Latitude rings: every 6°, plus one exactly on each band edge, so edges are clean circles.
  const edges = bands.filter((b) => b.from > -1).map((b) => Math.asin(b.from));
  const rows = new Set<number>(edges);
  for (let a = -90; a <= 90; a += 6) rows.add((a * Math.PI) / 180);
  const lat = [...rows].sort((a, b) => a - b);
  const segments = 64;
  const positions: number[] = [];
  const colours: number[] = [];
  const c = new Color();
  const point = (phi: number, k: number) => {
    const theta = (k / segments) * Math.PI * 2;
    return [
      Math.cos(phi) * Math.cos(theta) * radius,
      Math.sin(phi) * radius,
      Math.cos(phi) * Math.sin(theta) * radius,
    ];
  };
  for (let r = 0; r < lat.length - 1; r++) {
    const p0 = lat[r] ?? 0;
    const p1 = lat[r + 1] ?? 0;
    c.setHex(bandColour(Math.sin((p0 + p1) / 2)));
    for (let k = 0; k < segments; k++) {
      const a = point(p0, k);
      const b = point(p0, k + 1);
      const d = point(p1, k);
      const e = point(p1, k + 1);
      // Seen from inside (BackSide): any winding works, keep it consistent.
      positions.push(...a, ...d, ...b, ...b, ...d, ...e);
      for (let v = 0; v < 6; v++) colours.push(c.r, c.g, c.b);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colours, 3));
  const mesh = new Mesh(
    geometry,
    unlitMaterial({ vertexColors: true, side: DoubleSide, fog: false, depthWrite: false }),
  );
  mesh.name = "sky";
  mesh.renderOrder = -1;
  mesh.frustumCulled = false;
  // A flat sun disc, just inside the dome.
  const sun = new Mesh(
    new CircleGeometry(radius * 0.035, 32),
    unlitMaterial({ color: LIGHT.sun, fog: false, depthWrite: false }),
  );
  sun.position
    .copy(sunDirection)
    .normalize()
    .multiplyScalar(radius * 0.95);
  sun.lookAt(0, 0, 0);
  sun.renderOrder = -1;
  sun.frustumCulled = false;
  mesh.add(sun);
  return tag(mesh, "sky");
}

/**
 * Two rings of low hills round the venue so the world doesn't end at a flat edge. Flat
 * colours per ring (toon ground, no outline); the far ring sits in the haze. The near ring
 * starts at `inner` (outside the biggest venue); at a coastal venue there are no hills over
 * the sea (sim y beyond `shoreY`).
 */
export function buildHills(inner: number, env: EnvironmentColours, shoreY?: number): Group {
  const group = new Group();
  group.name = "hills";
  const rnd = seededRandom(42);
  const ring = (inner: number, ridge: number, outer: number, height: number, colour: number) => {
    const segments = 120;
    const waves = Array.from({ length: 5 }, (_, k) => ({
      f: k + 2 + Math.floor(rnd() * 4),
      p: rnd() * 6.3,
      a: rnd(),
    }));
    const h = (a: number) =>
      height *
      (0.45 +
        waves.reduce((sum, w) => sum + w.a * Math.sin(a * w.f + w.p), 0) / waves.length +
        0.25 * rnd());
    const positions: number[] = [];
    const pts: { a: number; peak: number; r: number }[] = [];
    for (let k = 0; k < segments; k++) {
      const a = (k / segments) * Math.PI * 2;
      pts.push({ a, peak: Math.max(4, h(a)), r: ridge * (0.9 + rnd() * 0.2) });
    }
    const v = (a: number, r: number, y: number) => {
      positions.push(Math.cos(a) * r, y, Math.sin(a) * r);
    };
    for (let k = 0; k < segments; k++) {
      const p = pts[k];
      const q = pts[(k + 1) % segments];
      if (!p || !q) continue;
      // Three.js z is minus sim y: skip hills standing in the sea.
      if (shoreY !== undefined && -Math.sin(p.a) * inner > shoreY - 100) continue;
      // Front slope (towards the venue) and back slope, two triangles each.
      v(p.a, inner, -0.1);
      v(q.a, inner, -0.1);
      v(p.a, p.r, p.peak);
      v(q.a, inner, -0.1);
      v(q.a, q.r, q.peak);
      v(p.a, p.r, p.peak);
      v(p.a, p.r, p.peak);
      v(q.a, q.r, q.peak);
      v(p.a, outer, -0.1);
      v(q.a, q.r, q.peak);
      v(q.a, outer, -0.1);
      v(p.a, outer, -0.1);
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(positions, 3));
    g.computeVertexNormals();
    group.add(tag(new Mesh(g, toonMaterial({ color: colour })), "ground"));
  };
  const scale = inner / 1150;
  ring(inner, 1400 * scale, 1700 * scale, 70, env.hills);
  ring(1900 * scale, 2300 * scale, 2700 * scale, 220, env.hillsFar);
  return group;
}
