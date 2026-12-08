import {
  BufferAttribute,
  BufferGeometry,
  Color,
  type Material,
  Matrix4,
  type Mesh,
  type MeshStandardMaterial,
  type Object3D,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/**
 * Merging model parts into one geometry with their material colours stored per vertex,
 * so a multi-material prop draws in one call (and can be instanced). Keeps position,
 * normal and colour; drops UVs unless asked to keep them.
 */

export interface BakeOptions {
  /** Which meshes to take (default: all). Receives the mesh's material name. */
  readonly include?: (materialName: string, mesh: Mesh) => boolean;
  /** Colour per material (default: the material's own colour). */
  readonly colour?: (materialName: string, material: MeshStandardMaterial) => Color;
  /**
   * Cheap baked ambient occlusion: vertices near the root's ground (y = 0) are darkened
   * by `strength`, fading out by `height` metres.
   */
  readonly ao?: { readonly height: number; readonly strength: number };
  readonly keepUvs?: boolean;
}

export interface Baked {
  readonly geometry: BufferGeometry;
  /** Vertex ranges [start, count] taken from each material, in merge order. */
  readonly ranges: ReadonlyMap<string, readonly (readonly [number, number])[]>;
}

const tmp = new Matrix4();

function materialOf(mesh: Mesh): MeshStandardMaterial {
  const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
  return material as MeshStandardMaterial;
}

/** Bakes every mesh below `root` into one geometry in `root`'s own space. */
export function bake(root: Object3D, options: BakeOptions = {}): Baked | undefined {
  root.updateWorldMatrix(true, true);
  const toRoot = new Matrix4().copy(root.matrixWorld).invert();
  const parts: BufferGeometry[] = [];
  const ranges = new Map<string, [number, number][]>();
  let vertexCount = 0;
  const colour = new Color();
  root.traverse((node) => {
    const mesh = node as Mesh;
    if (!mesh.isMesh) return;
    const material = materialOf(mesh);
    const name = material.name;
    if (options.include && !options.include(name, mesh)) return;
    const source = mesh.geometry;
    const geometry = new BufferGeometry();
    const position = source.getAttribute("position");
    const normal = source.getAttribute("normal");
    if (!position) return;
    geometry.setAttribute("position", position.clone());
    if (normal) geometry.setAttribute("normal", normal.clone());
    else geometry.computeVertexNormals();
    if (options.keepUvs) {
      const uv = source.getAttribute("uv");
      geometry.setAttribute(
        "uv",
        uv ? uv.clone() : new BufferAttribute(new Float32Array(position.count * 2), 2),
      );
    }
    if (source.index) geometry.setIndex(source.index.clone());
    geometry.applyMatrix4(tmp.multiplyMatrices(toRoot, mesh.matrixWorld));
    colour.copy(options.colour ? options.colour(name, material) : material.color);
    const colours = new Float32Array(position.count * 3);
    const positions = geometry.getAttribute("position");
    for (let i = 0; i < position.count; i++) {
      let shade = 1;
      if (options.ao) {
        const up = Math.min(1, Math.max(0, positions.getY(i) / options.ao.height));
        shade = 1 - options.ao.strength * (1 - up);
      }
      colours[i * 3] = colour.r * shade;
      colours[i * 3 + 1] = colour.g * shade;
      colours[i * 3 + 2] = colour.b * shade;
    }
    geometry.setAttribute("color", new BufferAttribute(colours, 3));
    const list = ranges.get(name) ?? [];
    list.push([vertexCount, position.count]);
    ranges.set(name, list);
    vertexCount += position.count;
    parts.push(geometry);
  });
  if (parts.length === 0) return undefined;
  const geometry = mergeGeometries(parts, false);
  for (const part of parts) part.dispose();
  if (!geometry) throw new Error(`Could not merge the parts of ${root.name}`);
  geometry.computeBoundingSphere();
  return { geometry, ranges };
}

/** Merges baked geometries placed by `matrices` into one (for unique static scenery). */
export function mergePlaced(
  items: readonly { geometry: BufferGeometry; matrix: Matrix4 }[],
): BufferGeometry | undefined {
  if (items.length === 0) return undefined;
  const placed = items.map(({ geometry, matrix }) => geometry.clone().applyMatrix4(matrix));
  const merged = mergeGeometries(placed, false);
  for (const p of placed) p.dispose();
  merged?.computeBoundingSphere();
  return merged ?? undefined;
}

/** Overwrites the colour of the given vertex ranges (for liveries). */
export function paintRanges(
  colours: Float32Array,
  ranges: readonly (readonly [number, number])[] | undefined,
  colour: Color,
): void {
  for (const [start, count] of ranges ?? []) {
    for (let i = start; i < start + count; i++) {
      colours[i * 3] = colour.r;
      colours[i * 3 + 1] = colour.g;
      colours[i * 3 + 2] = colour.b;
    }
  }
}

/** Disposes every geometry, material and texture below `root`. */
export function disposeTree(root: Object3D): void {
  const seen = new Set<unknown>();
  root.traverse((node) => {
    const mesh = node as Mesh;
    if (mesh.geometry && !seen.has(mesh.geometry)) {
      seen.add(mesh.geometry);
      mesh.geometry.dispose();
    }
    const materials: Material[] = mesh.material
      ? Array.isArray(mesh.material)
        ? mesh.material
        : [mesh.material]
      : [];
    for (const material of materials) {
      if (seen.has(material)) continue;
      seen.add(material);
      for (const value of Object.values(material)) {
        if (value && typeof value === "object" && "isTexture" in value && !seen.has(value)) {
          seen.add(value);
          (value as { dispose(): void }).dispose();
        }
      }
      material.dispose();
    }
  });
}
