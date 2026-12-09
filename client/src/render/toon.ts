import {
  BufferAttribute,
  type BufferGeometry,
  Color,
  DataTexture,
  type Material,
  type Mesh,
  MeshBasicMaterial,
  type MeshBasicMaterialParameters,
  MeshToonMaterial,
  type MeshToonMaterialParameters,
  NearestFilter,
  type Object3D,
  RGBAFormat,
  Vector2,
  Vector3,
} from "three";
import {
  LIGHT,
  LOOKS,
  type LookId,
  OUTLINE_FALLOFF,
  OUTLINE_LOW,
  SWATCH,
  type ToonLook,
} from "../theme/tokens.js";

/**
 * Cel shading for the whole scene (docs/art-and-audio/design-language.md, ADR 0009):
 *
 * - **Toon materials**: every lit mesh uses MeshToonMaterial with one shared tone ramp (2 or
 *   3 hard bands), lit by one sun and a flat ambient fill. Lit faces show the exact token
 *   colour; shadow sides and cast shadows show the same colour times `LIGHT.shadowLevel`.
 * - **Outlines**: an inverted hull baked into the mesh's own geometry (a second, reversed
 *   copy of its triangles that the vertex shader pushes out along smoothed normals by a fixed
 *   number of screen pixels), drawn in the same draw call as the mesh.
 * - **Categories**: every mesh is tagged; a test checks each category's rules.
 */

// --- Categories --------------------------------------------------------------------------

export type MeshCategory = "object" | "ground" | "decal" | "sky" | "fx";

export interface CategoryRule {
  readonly examples: string;
  readonly shading: "toon" | "unlit";
  readonly outline: boolean;
}

/** The outline category table (also in the design language doc). */
export const CATEGORY_RULES: Readonly<Record<MeshCategory, CategoryRule>> = {
  object: {
    examples: "cars, props, buildings, people, trees, posts, gantry, tower",
    shading: "toon",
    outline: true,
  },
  ground: {
    examples: "track, apron, grass, paddock, car park, hills, walls along the track",
    shading: "toon",
    outline: false,
  },
  decal: {
    examples: "numbers, sponsor decals, signs, painted lines, fence mesh, glass",
    shading: "toon",
    outline: false,
  },
  sky: { examples: "sky dome", shading: "unlit", outline: false },
  fx: { examples: "blob shadows, particles, in-world UI text", shading: "unlit", outline: false },
};

/** Tags a mesh (or every mesh below a node) with its category. */
export function tag<T extends Object3D>(node: T, category: MeshCategory): T {
  node.traverse((n) => {
    if ((n as Mesh).isMesh) n.userData.category = category;
  });
  return node;
}

export function categoryOf(mesh: Object3D): MeshCategory | undefined {
  return mesh.userData.category as MeshCategory | undefined;
}

// --- Look state (shared by every material) -----------------------------------------------

/** Shared shader uniforms: changing a value restyles every outlined mesh at once. */
const outlineUniforms = {
  uOutlineWidth: { value: 2 },
  uOutlineResolution: { value: new Vector2(1280, 720) },
  /** x: full width until (m), y: far distance (m), z: width scale at y. */
  uOutlineFalloff: { value: new Vector3(OUTLINE_FALLOFF.fullUntil, OUTLINE_FALLOFF.farAt, 0.45) },
  uOutlineCutoff: { value: 1e9 },
  uOutlineInk: { value: new Color(SWATCH.ink) },
  uOutlineLocal: { value: 0 },
  uOutlineDarken: { value: 0.35 },
};

const RAMP_SIZE = 256;
/** The tone ramp every toon material samples (rewritten in place when the look changes). */
export const TONE_RAMP = new DataTexture(new Uint8Array(RAMP_SIZE * 4), RAMP_SIZE, 1, RGBAFormat);
TONE_RAMP.minFilter = NearestFilter;
TONE_RAMP.magFilter = NearestFilter;
TONE_RAMP.generateMipmaps = false;

let currentLook: ToonLook = LOOKS.b;
let lowPreset = false;
let pixelRatio = 1;

/** The band level for dot(normal, sun) under a look (also used by tests and the board). */
export function bandLevel(look: ToonLook, dotNL: number): number {
  let band = 0;
  for (const t of look.thresholds) if (dotNL > t) band++;
  return look.bands[band] ?? 1;
}

function writeRamp(look: ToonLook): void {
  const data = TONE_RAMP.image.data as Uint8Array;
  for (let x = 0; x < RAMP_SIZE; x++) {
    const dotNL = ((x + 0.5) / RAMP_SIZE) * 2 - 1;
    const v = Math.round(bandLevel(look, dotNL) * 255);
    data.set([v, v, v, 255], x * 4);
  }
  TONE_RAMP.needsUpdate = true;
}

function updateWidth(): void {
  const scale = lowPreset ? OUTLINE_LOW.widthScale : 1;
  outlineUniforms.uOutlineWidth.value = currentLook.outlinePx * scale * pixelRatio;
}

/** Applies a toon variant to every material (tone bands, outline width and colour rule). */
export function setLook(id: LookId): void {
  currentLook = LOOKS[id];
  writeRamp(currentLook);
  outlineUniforms.uOutlineLocal.value = currentLook.outlineColour === "local" ? 1 : 0;
  outlineUniforms.uOutlineDarken.value = currentLook.localDarken;
  updateWidth();
}

export function look(): ToonLook {
  return currentLook;
}

/** Quality preset rules for outlines (Low: thinner, and none on far props). */
export function setOutlinePreset(low: boolean): void {
  lowPreset = low;
  outlineUniforms.uOutlineCutoff.value = low ? OUTLINE_LOW.cutoff : 1e9;
  outlineUniforms.uOutlineFalloff.value.z = OUTLINE_FALLOFF.farScale;
  updateWidth();
}

/** Size of the drawing buffer in device pixels, and the pixel ratio (outline width in CSS px). */
export function setOutlineViewport(width: number, height: number, ratio: number): void {
  outlineUniforms.uOutlineResolution.value.set(Math.max(1, width), Math.max(1, height));
  pixelRatio = ratio;
  updateWidth();
}

setLook("b");

/**
 * Light intensities from the tokens: lit faces show the token colour exactly
 * (ambient + sun = π for Three.js's Lambert term), and the shadow side keeps
 * `LIGHT.shadowLevel` of it.
 */
export function lightIntensities(): { sun: number; ambient: number } {
  const lin = (hex: number) => {
    const c = new Color(hex);
    return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  };
  return {
    ambient: (LIGHT.shadowLevel * Math.PI) / Math.max(0.05, lin(LIGHT.ambient)),
    sun: ((1 - LIGHT.shadowLevel) * Math.PI) / Math.max(0.05, lin(LIGHT.sun)),
  };
}

/** Shadow colour rule as a multiplier (blob shadows on Low use the same value). */
export const SHADOW_MULTIPLIER = LIGHT.shadowLevel;

// --- Materials ---------------------------------------------------------------------------

const OUTLINE_VERTEX_HEAD = /* glsl */ `
attribute vec3 outlineNormal;
attribute float outlineFlag;
varying float vOutline;
uniform float uOutlineWidth;
uniform vec2 uOutlineResolution;
uniform vec3 uOutlineFalloff;
uniform float uOutlineCutoff;
`;

const OUTLINE_VERTEX_BODY = /* glsl */ `
vOutline = outlineFlag;
if (outlineFlag > 0.5) {
  vec3 hullNormal = outlineNormal;
  #ifdef USE_INSTANCING
    hullNormal = mat3(instanceMatrix) * hullNormal;
  #endif
  vec3 viewNormal = normalize(normalMatrix * hullNormal);
  vec2 dir = (projectionMatrix * vec4(viewNormal, 0.0)).xy;
  float len = length(dir);
  dir = len > 1e-5 ? dir / len : vec2(0.0);
  float dist = -mvPosition.z;
  float k = mix(1.0, uOutlineFalloff.z, smoothstep(uOutlineFalloff.x, uOutlineFalloff.y, dist));
  k *= step(dist, uOutlineCutoff);
  gl_Position.xy += dir * (uOutlineWidth * k * 2.0 / uOutlineResolution) * gl_Position.w;
}
`;

const OUTLINE_FRAGMENT_HEAD = /* glsl */ `
varying float vOutline;
uniform vec3 uOutlineInk;
uniform float uOutlineLocal;
uniform float uOutlineDarken;
`;

const OUTLINE_FRAGMENT_BODY = /* glsl */ `
if (vOutline > 0.5) {
  gl_FragColor = vec4(mix(uOutlineInk, diffuseColor.rgb * uOutlineDarken, uOutlineLocal), 1.0);
}
`;

export interface ToonOptions extends MeshToonMaterialParameters {
  /** Draw the baked outline hull (the geometry must come from `withHull`). */
  readonly outline?: boolean;
}

/** A toon material on the shared tone ramp; with `outline`, it also draws the hull. */
export function toonMaterial(options: ToonOptions = {}): MeshToonMaterial {
  const { outline = false, ...params } = options;
  const material = new MeshToonMaterial({ ...params, gradientMap: TONE_RAMP });
  material.userData.toon = true;
  material.userData.outline = outline;
  if (outline) {
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, outlineUniforms);
      shader.vertexShader =
        OUTLINE_VERTEX_HEAD +
        shader.vertexShader.replace(
          "#include <project_vertex>",
          `#include <project_vertex>\n${OUTLINE_VERTEX_BODY}`,
        );
      shader.fragmentShader =
        OUTLINE_FRAGMENT_HEAD +
        shader.fragmentShader.replace(
          "#include <tonemapping_fragment>",
          `${OUTLINE_FRAGMENT_BODY}\n#include <tonemapping_fragment>`,
        );
    };
    material.customProgramCacheKey = () => "toon-outline";
  }
  return material;
}

/** Flat, unlit material for the sky and effects (categories `sky` and `fx`). */
export function unlitMaterial(params: MeshBasicMaterialParameters = {}): MeshBasicMaterial {
  const material = new MeshBasicMaterial(params);
  material.userData.unlit = true;
  return material;
}

export function isToon(material: Material): boolean {
  return (
    (material as MeshToonMaterial).isMeshToonMaterial === true && material.userData.toon === true
  );
}

// --- The outline hull --------------------------------------------------------------------

/**
 * A copy of the geometry with an inverted hull appended: every triangle again with reversed
 * winding, flagged `outlineFlag = 1`, plus `outlineNormal` (normals averaged over vertices at
 * the same position, so the hull has no cracks at hard edges). The hull's back faces show as
 * a rim of fixed pixel width around the silhouette.
 */
export function withHull(source: BufferGeometry): BufferGeometry {
  const geometry = source.clone();
  const position = geometry.getAttribute("position");
  if (!position) return geometry;
  if (!geometry.getAttribute("normal")) geometry.computeVertexNormals();
  const n = position.count;
  for (const name of Object.keys(geometry.attributes)) {
    const attr = geometry.getAttribute(name) as BufferAttribute;
    const src = attr.array as Float32Array;
    const Ctor = src.constructor as new (length: number) => Float32Array;
    const doubled = new Ctor(src.length * 2);
    doubled.set(src, 0);
    doubled.set(src, src.length);
    geometry.setAttribute(name, new BufferAttribute(doubled, attr.itemSize, attr.normalized));
  }
  const flags = new Float32Array(n * 2);
  flags.fill(1, n);
  geometry.setAttribute("outlineFlag", new BufferAttribute(flags, 1));
  const smooth = smoothNormals(source);
  const hullNormals = new Float32Array(n * 6);
  hullNormals.set(smooth, 0);
  hullNormals.set(smooth, n * 3);
  geometry.setAttribute("outlineNormal", new BufferAttribute(hullNormals, 3));
  const index = source.index
    ? Array.from(source.index.array as ArrayLike<number>)
    : Array.from({ length: n }, (_, i) => i);
  const out = new (n * 2 > 65535 ? Uint32Array : Uint16Array)(index.length * 2);
  out.set(index, 0);
  for (let t = 0; t < index.length; t += 3) {
    out[index.length + t] = (index[t] ?? 0) + n;
    out[index.length + t + 1] = (index[t + 2] ?? 0) + n;
    out[index.length + t + 2] = (index[t + 1] ?? 0) + n;
  }
  geometry.setIndex(new BufferAttribute(out, 1));
  geometry.clearGroups();
  geometry.computeBoundingSphere();
  if (geometry.boundingSphere) geometry.boundingSphere.radius += 0.05;
  geometry.userData.hull = true;
  return geometry;
}

/** Normals averaged over all vertices that share a position (rounded to 0.1 mm). */
function smoothNormals(geometry: BufferGeometry): Float32Array {
  const position = geometry.getAttribute("position");
  const normal = geometry.getAttribute("normal");
  const n = position.count;
  const sums = new Map<string, [number, number, number]>();
  const keys: string[] = new Array(n);
  for (let i = 0; i < n; i++) {
    const key = `${Math.round(position.getX(i) * 1e4)},${Math.round(position.getY(i) * 1e4)},${Math.round(position.getZ(i) * 1e4)}`;
    keys[i] = key;
    const sum = sums.get(key) ?? [0, 0, 0];
    if (normal) {
      sum[0] += normal.getX(i);
      sum[1] += normal.getY(i);
      sum[2] += normal.getZ(i);
    }
    sums.set(key, sum);
  }
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const s = sums.get(keys[i] ?? "") ?? [0, 0, 0];
    const len = Math.hypot(s[0], s[1], s[2]);
    if (len > 1e-6) out.set([s[0] / len, s[1] / len, s[2] / len], i * 3);
  }
  return out;
}

// --- The consistency check ---------------------------------------------------------------

export interface CategoryViolation {
  readonly mesh: string;
  readonly problem: string;
}

/**
 * Walks a scene and lists every mesh that breaks the category table: no category, a
 * non-toon material on a lit category, a missing or unwanted outline.
 */
export function checkCategories(root: Object3D): CategoryViolation[] {
  const problems: CategoryViolation[] = [];
  root.traverse((node) => {
    const mesh = node as Mesh;
    if (!mesh.isMesh) return;
    const name = describe(mesh);
    const category = categoryOf(mesh);
    if (!category || !(category in CATEGORY_RULES)) {
      problems.push({ mesh: name, problem: "has no category" });
      return;
    }
    const rule = CATEGORY_RULES[category];
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of materials) {
      if (rule.shading === "toon" && !isToon(m))
        problems.push({ mesh: name, problem: `${category} must use a toon material` });
      if (rule.shading === "unlit" && m.userData.unlit !== true)
        problems.push({ mesh: name, problem: `${category} must use an unlit material` });
      const outlined = m.userData.outline === true;
      const hull = mesh.geometry.userData.hull === true;
      if (rule.outline && !(outlined && hull))
        problems.push({ mesh: name, problem: `${category} needs the outline hull` });
      if (!rule.outline && (outlined || hull))
        problems.push({ mesh: name, problem: `${category} must not have an outline` });
    }
  });
  return problems;
}

function describe(mesh: Mesh): string {
  const names: string[] = [];
  for (let n: Object3D | null = mesh; n; n = n.parent) if (n.name) names.unshift(n.name);
  return names.join("/") || mesh.type;
}
