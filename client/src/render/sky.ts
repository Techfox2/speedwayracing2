import {
  BackSide,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  SphereGeometry,
  Vector3,
} from "three";
import { PALETTE } from "./palette.js";
import { seededRandom } from "./textures.js";

/** Sky dome with a vertical gradient and a glow round the sun, made in code. */
export function buildSkyDome(radius: number, sunDirection: Vector3): Mesh {
  const geometry = new SphereGeometry(radius, 32, 16);
  const zenith = new Color(PALETTE.skyZenith);
  const horizon = new Color(PALETTE.skyHorizon);
  const sun = new Color(0xfff6e0);
  const position = geometry.getAttribute("position");
  const colours = new Float32Array(position.count * 3);
  const dir = new Vector3();
  const c = new Color();
  for (let i = 0; i < position.count; i++) {
    dir.fromBufferAttribute(position, i).normalize();
    const up = Math.max(0, dir.y);
    c.copy(horizon).lerp(zenith, Math.min(1, up ** 0.6));
    const glow = Math.max(0, dir.dot(sunDirection)) ** 24;
    c.lerp(sun, glow * 0.85);
    colours[i * 3] = c.r;
    colours[i * 3 + 1] = c.g;
    colours[i * 3 + 2] = c.b;
  }
  geometry.setAttribute("color", new Float32BufferAttribute(colours, 3));
  const mesh = new Mesh(
    geometry,
    new MeshBasicMaterial({ vertexColors: true, side: BackSide, fog: false, depthWrite: false }),
  );
  mesh.name = "sky";
  mesh.renderOrder = -1;
  mesh.frustumCulled = false;
  return mesh;
}

/**
 * Two rings of low hills round the venue so the world doesn't end at a flat edge. The
 * nearer ring is green; the far ring is hazy blue and mostly lost in the fog.
 */
export function buildHills(): Group {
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
    const colours: number[] = [];
    const base = new Color(colour);
    const top = base.clone().lerp(new Color(PALETTE.skyHorizon), 0.35);
    const pts: { a: number; peak: number; r: number }[] = [];
    for (let k = 0; k < segments; k++) {
      const a = (k / segments) * Math.PI * 2;
      pts.push({ a, peak: Math.max(4, h(a)), r: ridge * (0.9 + rnd() * 0.2) });
    }
    const v = (a: number, r: number, y: number, c: Color) => {
      positions.push(Math.cos(a) * r, y, Math.sin(a) * r);
      colours.push(c.r, c.g, c.b);
    };
    for (let k = 0; k < segments; k++) {
      const p = pts[k];
      const q = pts[(k + 1) % segments];
      if (!p || !q) continue;
      // Front slope (towards the venue) and back slope, two triangles each.
      v(p.a, inner, -0.1, base);
      v(q.a, inner, -0.1, base);
      v(p.a, p.r, p.peak, top);
      v(q.a, inner, -0.1, base);
      v(q.a, q.r, q.peak, top);
      v(p.a, p.r, p.peak, top);
      v(p.a, p.r, p.peak, top);
      v(q.a, q.r, q.peak, top);
      v(p.a, outer, -0.1, base);
      v(q.a, q.r, q.peak, top);
      v(q.a, outer, -0.1, base);
      v(p.a, outer, -0.1, base);
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(positions, 3));
    g.setAttribute("color", new Float32BufferAttribute(colours, 3));
    g.computeVertexNormals();
    const mesh = new Mesh(
      g,
      new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }),
    );
    group.add(mesh);
  };
  ring(1150, 1400, 1700, 70, PALETTE.hills);
  ring(1900, 2300, 2700, 220, PALETTE.hillsFar);
  return group;
}
