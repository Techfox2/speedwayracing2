/**
 * Dev-only model viewer: every model on a turntable, with the graphics preset switchable.
 * Run `pnpm dev` and open http://localhost:5173/viewer.html. Not part of the production
 * build (vite.config.ts builds index.html only).
 * URL options: ?model=<name>&quality=low|high&spin=0 (for fixed screenshots), &zoom=<k> (the
 * camera's distance × k), &angle=<rad>
 * (the camera's start angle round the turntable: 0.7 a front three-quarter view of a car,
 * 2.4 a rear three-quarter).
 */

import { GT_MAKE_IDS, type GtMakeId } from "@game/shared";
import {
  AmbientLight,
  BasicShadowMap,
  Box3,
  CircleGeometry,
  Color,
  DirectionalLight,
  Group,
  type InstancedMesh,
  Mesh,
  type MeshStandardMaterial,
  NoToneMapping,
  type Object3D,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from "three";
import { bake } from "../render/bake.js";
import { CarKit, type CarVisual, liveryFor } from "../render/car-model.js";
import { prepareLook } from "../render/look-assets.js";
import { carModelFor, type GameModels, loadGameModels } from "../render/models.js";
import { QUALITY_CHOICES, QUALITY_PRESETS, type Quality } from "../render/quality.js";
import {
  lightIntensities,
  setOutlinePreset,
  setOutlineViewport,
  tag,
  toonMaterial,
  withHull,
} from "../render/toon.js";
import { propColour } from "../render/venue.js";
import { aiLiveriesFor, ENV, ENVIRONMENTS, LIGHT, propColoursFor } from "../theme/tokens.js";
import "../style.css";

const PARKLAND_PROPS = propColoursFor(ENVIRONMENTS.parkland);

const params = new URLSearchParams(window.location.search);
const app = document.querySelector<HTMLElement>("#app");
if (!app) throw new Error("#app missing");

const CAR_MODELS = [
  "car near",
  "car far",
  "car liveries",
  "open car near",
  "open car far",
  "open car liveries",
  // SRL GT (prompt 17): each make near and far, the four makes side by side, every livery.
  "gt makes",
  "gt liveries",
  ...GT_MAKE_IDS.flatMap((m) => [`gt ${m} near`, `gt ${m} far`]),
] as const;
const SPIN_SPEED = 0.4;

const panel = document.createElement("div");
panel.style.cssText =
  "position:absolute;top:12px;left:12px;z-index:2;padding:12px 14px;border-radius:8px;" +
  "background:var(--ui-panel);color:var(--ui-text);font:13px var(--font-text);min-width:220px";
app.append(panel);

const [models, look] = await Promise.all([loadGameModels() as Promise<GameModels>, prepareLook()]);
const propNames = models.venue.children.map((c) => c.name);
const modelNames = [...CAR_MODELS, ...propNames];
let current = params.get("model") ?? "car near";
let quality: Quality = params.get("quality") === "low" ? "low" : "high";
const spin = params.get("spin") !== "0";

let renderer: WebGLRenderer;
let kit: CarKit;
let openKit: CarKit;
let gtKits: Partial<Record<GtMakeId, CarKit>> = {};
const scene = new Scene();
scene.background = new Color(ENV.haze);
const intensity = lightIntensities();
scene.add(new AmbientLight(LIGHT.ambient, intensity.ambient));
const sun = new DirectionalLight(LIGHT.sun, intensity.sun);
sun.position.set(...LIGHT.sunDirection).multiplyScalar(66);
scene.add(sun, sun.target);
const floor = tag(
  new Mesh(new CircleGeometry(80, 48).rotateX(-Math.PI / 2), toonMaterial({ color: ENV.asphalt })),
  "ground",
);
floor.receiveShadow = true;
scene.add(floor);
const camera = new PerspectiveCamera(35, 1, 0.1, 2000);
const turntable = new Group();
scene.add(turntable);
let cars: CarVisual[] = [];
let radius = 5;

function setup(): void {
  renderer?.dispose();
  renderer?.domElement.remove();
  const preset = QUALITY_PRESETS[quality];
  renderer = new WebGLRenderer({ antialias: preset.antialias });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NoToneMapping;
  renderer.shadowMap.enabled = preset.shadows;
  renderer.shadowMap.type = BasicShadowMap;
  const ratio = Math.min(window.devicePixelRatio, preset.maxPixelRatio);
  renderer.setPixelRatio(ratio);
  renderer.setSize(window.innerWidth, window.innerHeight);
  setOutlinePreset(quality === "low");
  setOutlineViewport(window.innerWidth * ratio, window.innerHeight * ratio, ratio);
  app?.prepend(renderer.domElement);
  sun.castShadow = preset.shadows;
  sun.shadow.mapSize.set(2048, 2048);
  kit?.dispose();
  openKit?.dispose();
  for (const k of Object.values(gtKits)) k?.dispose();
  kit = new CarKit(models.car, preset, look.atlas);
  openKit = new CarKit(models.openCar, preset, look.atlas, "open");
  gtKits = Object.fromEntries(
    GT_MAKE_IDS.map((m) => [
      m,
      new CarKit(carModelFor(models, "gt", m), preset, look.atlas, "gt", m),
    ]),
  );
  show(current);
}

function show(name: string): void {
  current = name;
  turntable.clear();
  cars = [];
  const castShadows = (o: Object3D) =>
    o.traverse((n) => {
      (n as Mesh).castShadow = true;
    });
  if (name.startsWith("gt ")) {
    showGt(name);
  } else if (name.startsWith("car") || name.startsWith("open car")) {
    const open = name.startsWith("open");
    const carClass = open ? "open" : "stock";
    const level = name.replace(/^open /, "");
    const liveries =
      level === "car liveries"
        ? [
            liveryFor(0, true, undefined, carClass),
            ...aiLiveriesFor(carClass).map((_, i) => liveryFor(i, false, undefined, carClass)),
          ]
        : [liveryFor(6, false, undefined, carClass)];
    liveries.forEach((livery, i) => {
      const car = (open ? openKit : kit).create(livery, level !== "car far");
      if (level === "car far") {
        // Force the far level by putting its switch distance at 0.
        car.root.traverse((n) => {
          const lod = n as { isLOD?: boolean; levels?: { distance: number }[] };
          const far = lod.levels?.[1];
          if (lod.isLOD && far) far.distance = 0.01;
        });
      }
      const columns = 4;
      car.root.position.set(
        (i % columns) * 2.6 - (Math.min(liveries.length, columns) - 1) * 1.3,
        0,
        Math.floor(i / columns) * 5.5,
      );
      turntable.add(car.root);
      cars.push(car);
    });
  } else {
    const source = models.venue.getObjectByName(name);
    if (source) {
      const baked = bake(source, {
        include: (m) => !/face|sign/.test(m),
        colour: (m, material) => propColour(m, material as MeshStandardMaterial, PARKLAND_PROPS),
      });
      const group = new Group();
      if (baked)
        group.add(
          tag(
            new Mesh(withHull(baked.geometry), toonMaterial({ vertexColors: true, outline: true })),
            "object",
          ),
        );
      // Textured parts (signs) keep their own materials in the viewer.
      source.traverse((n) => {
        const mesh = n as Mesh;
        const m = mesh.material as { name?: string } | undefined;
        if (mesh.isMesh && m?.name && /face|sign/.test(m.name)) {
          const copy = mesh.clone();
          mesh.updateWorldMatrix(true, false);
          copy.applyMatrix4(mesh.matrixWorld);
          group.add(copy);
        }
      });
      castShadows(group);
      turntable.add(group);
    }
  }
  const box = new Box3().setFromObject(turntable);
  const size = box.getSize(new Vector3());
  radius = Math.max(2.5, size.length() * 0.62);
  updatePanel(size);
}

/**
 * SRL GT models (prompt 17): one make near or far, the four makes side by side in their works
 * liveries, or every GT livery (the player's, the twelve AI schemes and the four works
 * schemes) across the makes.
 */
function showGt(name: string): void {
  const entries: { make: GtMakeId; livery: ReturnType<typeof liveryFor> }[] = [];
  let far = false;
  if (name === "gt makes") {
    for (const m of GT_MAKE_IDS)
      entries.push({ make: m, livery: liveryFor(0, false, "7", "gt", m, true) });
  } else if (name === "gt liveries") {
    const makeAt = (i: number) => GT_MAKE_IDS[i % GT_MAKE_IDS.length] ?? "cft";
    entries.push({ make: makeAt(0), livery: liveryFor(0, true, undefined, "gt") });
    aiLiveriesFor("gt").forEach((_, i) => {
      entries.push({ make: makeAt(i + 1), livery: liveryFor(i, false, String(i + 1), "gt") });
    });
    for (const m of GT_MAKE_IDS)
      entries.push({ make: m, livery: liveryFor(0, false, "1", "gt", m, true) });
  } else {
    const [, make, level] = name.split(" ");
    far = level === "far";
    entries.push({ make: make as GtMakeId, livery: liveryFor(2, false, "7", "gt") });
  }
  entries.forEach(({ make, livery }, i) => {
    const car = gtKits[make]?.create(livery, !far);
    if (!car) return;
    if (far) {
      car.root.traverse((n) => {
        const lod = n as { isLOD?: boolean; levels?: { distance: number }[] };
        const level = lod.levels?.[1];
        if (lod.isLOD && level) level.distance = 0.01;
      });
    }
    // Side by side across (the cars point along x), rows of four one car length apart.
    const columns = 4;
    car.root.position.set(
      Math.floor(i / columns) * 6,
      0,
      (i % columns) * 2.8 - (Math.min(entries.length, columns) - 1) * 1.4,
    );
    turntable.add(car.root);
    cars.push(car);
  });
}

/** Triangles in the shown model(s) themselves, not counting the shadow pass. */
function modelTriangles(): number {
  let count = 0;
  turntable.traverse((node) => {
    const mesh = node as Mesh;
    if (!mesh.isMesh) return;
    const g = mesh.geometry;
    const n = (g.index ? g.index.count : g.getAttribute("position").count) / 3;
    count += n * ((mesh as InstancedMesh).isInstancedMesh ? (mesh as InstancedMesh).count : 1);
  });
  return count;
}

function stat(): { triangles: number; calls: number } {
  return { triangles: renderer.info.render.triangles, calls: renderer.info.render.calls };
}

function updatePanel(size: Vector3): void {
  panel.replaceChildren();
  const select = document.createElement("select");
  for (const n of modelNames) select.append(new Option(n, n, false, n === current));
  select.addEventListener("change", () => show(select.value));
  const q = document.createElement("div");
  q.style.margin = "8px 0";
  for (const value of QUALITY_CHOICES) {
    const b = document.createElement("button");
    b.textContent = value === "low" ? "Low" : "High";
    b.style.cssText = `margin-right:6px;padding:3px 10px;${value === quality ? "background:var(--ui-accent);color:var(--ui-text-on-light)" : ""}`;
    b.addEventListener("click", () => {
      quality = value;
      setup();
    });
    q.append(b);
  }
  const info = document.createElement("div");
  info.id = "viewer-info";
  info.dataset.size = `${size.x.toFixed(2)} × ${size.y.toFixed(2)} × ${size.z.toFixed(2)}`;
  info.dataset.model = String(modelTriangles());
  panel.append(select, q, info);
}

let angle = Number(params.get("angle") ?? 0.7) || 0.7;
/** Camera distance multiplier (`&zoom=`, default 1). */
const zoom = Number(params.get("zoom") ?? 1) || 1;
let last = performance.now();
function frame(): void {
  const now = performance.now();
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (spin) angle += dt * SPIN_SPEED;
  const height = radius * 0.38;
  const r = radius * zoom;
  camera.position.set(Math.cos(angle) * r, height * zoom, Math.sin(angle) * r);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  const box = new Box3().setFromObject(turntable);
  camera.lookAt(box.getCenter(new Vector3()));
  // Wheels spin and the front wheels steer back and forth, as on track.
  const t = now / 1000;
  for (const car of cars) car.animate({ speed: 12, heading: Math.sin(t * 0.8) * 0.6 }, dt);
  renderer.render(scene, camera);
  const s = stat();
  const info = document.getElementById("viewer-info");
  if (info) {
    info.textContent =
      `${current} · ${quality} — model ${info.dataset.model} triangles; ` +
      `per frame ${s.triangles} triangles, ${s.calls} draw calls (shadow pass included) · ` +
      `size ${info.dataset.size} m`;
  }
  requestAnimationFrame(frame);
}

window.addEventListener("resize", () => {
  renderer.setSize(window.innerWidth, window.innerHeight);
  const ratio = renderer.getPixelRatio();
  setOutlineViewport(window.innerWidth * ratio, window.innerHeight * ratio, ratio);
});
setup();
document.title = "Model viewer";
requestAnimationFrame(frame);
