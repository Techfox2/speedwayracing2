import {
  type GtMakeId,
  PROVING_OVAL_DATA,
  surfacePose,
  TRACK_DATA,
  type Track,
  type TrackData,
} from "@game/shared";
import {
  AmbientLight,
  BasicShadowMap,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  Fog,
  FrontSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  NoToneMapping,
  type Object3D,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  type Texture,
  Vector3,
  WebGLRenderer,
} from "three";
import type { CarPose } from "../game/interpolate.js";
import type { Viewport } from "../platform/platform.js";
import { ENVIRONMENTS, type EnvironmentColours, GARAGE, GHOST, LIGHT } from "../theme/tokens.js";
import { disposeTree } from "./bake.js";
import { CarKit, type CarVisual, liveryFor } from "./car-model.js";
import { type CarShape, carShape } from "./car-motion.js";
import { ChaseCamera } from "./chase-camera.js";
import { prepareNumbers } from "./decals.js";
import { carModelFor, DEFAULT_GT_MAKE, type GameModels } from "./models.js";
import {
  DEFAULT_PLAYER_STYLE,
  needsOwnAtlas,
  type PlayerStyle,
  playerAtlasKey,
  playerAtlasTexture,
} from "./player-look.js";
import { QUALITY_PRESETS, type Quality, type QualityPreset } from "./quality.js";
import { buildRoadVenue } from "./road-venue.js";
import type { SignageStyle, TimingTower, TowerInfo } from "./signage.js";
import { buildHills, buildSkyDome } from "./sky.js";
import { setAnisotropy } from "./textures.js";
import { lightIntensities, setOutlinePreset, setOutlineViewport, toonMaterial } from "./toon.js";
import { buildTrackMeshes } from "./track-mesh.js";
import { TyreEffects } from "./tyre-fx.js";
import { buildVenue } from "./venue.js";
import { venueLayout } from "./venue-layout.js";
import { toWorld } from "./world.js";

const FIELD_OF_VIEW = 65;
const NEAR = 0.3;
const FAR = 3400;
const FOG_NEAR = 450;
const FOG_FAR = 3000;
const SKY_RADIUS = 3000;
/** Direction towards the sun (Three.js axes), from the theme. */
const SUN_DIRECTION = new Vector3(...LIGHT.sunDirection).normalize();
/** Half size of the shadow area that follows the camera, m. */
const SHADOW_EXTENT = 40;
/** Camera shake on contact: start amplitude (m) and how fast it fades (1/s). */
const SHAKE_AMPLITUDE = 0.12;
const SHAKE_DECAY = 7;

/** What the renderer needs to know about each car of a race. */
export interface CarLook {
  /** Number on doors, roof and tail (AI cars), or undefined for the player's car. */
  readonly number: number | undefined;
  /**
   * The AI livery (index into the series' liveries); by default the next one in grid order.
   * A championship driver keeps its own all season (prompt 16).
   */
  readonly livery?: number;
  /** SRL GT (prompt 17): the car's make (its model and decals). */
  readonly make?: string;
  /** SRL GT: the car wears its make's works livery. */
  readonly works?: boolean;
}

/** A fixed camera (screenshots, model checks) instead of the chase camera. */
export interface CameraView {
  readonly position: readonly number[];
  readonly target: readonly number[];
}

/** Things drawn in the chosen look: the decal atlas (fonts loaded) and the signage style. */
export interface LookAssets {
  readonly atlas: Texture;
  readonly signage: SignageStyle;
}

export interface RenderStats {
  readonly drawCalls: number;
  readonly triangles: number;
  readonly textureBytes: number;
  readonly geometries: number;
  readonly textures: number;
}

/** Everything static in the scene (no lights, no cars): sky, hills, track and venue. */
export interface World {
  readonly group: Group;
  readonly sky: Mesh;
  readonly kit: CarKit;
  /** The venue's environment colours (sky, haze, ground). */
  readonly env: EnvironmentColours;
  /** The timing tower's display. */
  readonly tower: TimingTower;
  readonly textures: readonly Texture[];
}

/**
 * Builds the world for a preset and look (also used by the consistency test). `data` is the
 * track's data when it is not in the game's list (the track editor); otherwise it is looked
 * up by the track's own id.
 */
export function buildWorld(
  track: Track,
  models: GameModels,
  preset: QualityPreset,
  look: LookAssets,
  trackData?: TrackData,
): World {
  const group = new Group();
  // The venue's theme comes with the track's data.
  const data = trackData ?? TRACK_DATA[track.def.id] ?? PROVING_OVAL_DATA;
  const env = ENVIRONMENTS[data.venue.environment];
  const sky = buildSkyDome(SKY_RADIUS, SUN_DIRECTION, env);
  const kit = new CarKit(models.car, preset, look.atlas);
  const trackMeshes = buildTrackMeshes(track, preset, env);
  group.add(sky, trackMeshes.group);
  if (track.def.road) {
    const venue = buildRoadVenue(track, data, models.venue, kit, preset, look.signage, env);
    group.add(buildHills(venue.layout.hillsInner, env), venue.group);
    return {
      group,
      sky,
      kit,
      env,
      tower: venue.tower,
      textures: [...trackMeshes.textures, ...venue.textures],
    };
  }
  const layout = venueLayout(track, data);
  const venue = buildVenue(track, data, models.venue, kit, preset, look.signage, env);
  group.add(buildHills(layout.hillsInner, env, layout.shoreY), venue.group);
  return {
    group,
    sky,
    kit,
    env,
    tower: venue.tower,
    textures: [...trackMeshes.textures, ...venue.textures],
  };
}

/** Highest drawing resolution, × the window's CSS pixels (render scale 200% on Ultra at 2×). */
const MAX_RENDER_RATIO = 4;

/** Owns the Three.js renderer, scene, cars, lighting and camera for one quality preset. */
export class GameRenderer {
  readonly renderer: WebGLRenderer;
  readonly preset: QualityPreset;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, NEAR, FAR);
  private readonly chase = new ChaseCamera(this.camera);
  /** The stock car kit (also the venue's parked cars); other classes get their own. */
  private readonly kit: CarKit;
  private readonly classKits = new Map<string, CarKit>();
  /** Drawn size of the cars of the current race. */
  private shape: CarShape = carShape("stock");
  private readonly sun: DirectionalLight;
  private readonly sky: Mesh;
  private readonly tower: TimingTower;
  private readonly tyres: TyreEffects;
  private readonly textures: Texture[] = [];
  private cars: CarVisual[] = [];
  private readonly carPosition = new Vector3();
  private shake = 0;
  private shakeTime = 0;
  private cameraOverride: CameraView | undefined;
  /** World position and heading of the followed car (for tests and screenshots). */
  readonly followed = { x: 0, y: 0, z: 0, heading: 0 };
  /** The player's garage look (prompt 21 part B) and its own atlas copy, if it needs one. */
  private style: PlayerStyle = DEFAULT_PLAYER_STYLE;
  private playerAtlas: { key: string; texture: Texture } | undefined;
  /** The garage's turning stand, drawn in place of the race scene while it is open. */
  private showcase: Showcase | undefined;
  /** The time trial's ghost car (prompt 21 part D) and where it is this frame. */
  private ghost: CarVisual | undefined;
  private ghostPose: CarPose | undefined;
  private ghostMaterial: MeshBasicMaterial | undefined;

  constructor(
    private readonly track: Track,
    container: HTMLElement,
    private readonly models: GameModels,
    readonly quality: Quality,
    private readonly look: LookAssets,
    trackData?: TrackData,
  ) {
    const preset = QUALITY_PRESETS[quality];
    this.preset = preset;
    // Three.js's WebGLRenderer uses WebGL 2 (ADR 0002).
    this.renderer = new WebGLRenderer({
      antialias: preset.antialias,
      powerPreference: "high-performance",
    });
    this.renderer.outputColorSpace = SRGBColorSpace;
    // Flat colours: no tone mapping, so lit faces show the token colours exactly; hard-edged
    // shadows (BasicShadowMap, no filtering).
    this.renderer.toneMapping = NoToneMapping;
    this.renderer.shadowMap.enabled = preset.shadows;
    this.renderer.shadowMap.type = BasicShadowMap;
    setOutlinePreset(quality === "low");
    this.renderer.domElement.dataset.quality = quality;
    container.prepend(this.renderer.domElement);

    const world = buildWorld(track, models, preset, look, trackData);
    this.scene.background = new Color(world.env.haze);
    this.scene.fog = new Fog(world.env.haze, FOG_NEAR, FOG_FAR);
    const intensity = lightIntensities();
    this.scene.add(new AmbientLight(LIGHT.ambient, intensity.ambient));
    this.sun = new DirectionalLight(LIGHT.sun, intensity.sun);
    this.sun.position.copy(SUN_DIRECTION).multiplyScalar(400);
    if (preset.shadows) {
      this.sun.castShadow = true;
      this.sun.shadow.mapSize.set(preset.shadowMapSize, preset.shadowMapSize);
      const cam = this.sun.shadow.camera;
      cam.left = -SHADOW_EXTENT;
      cam.right = SHADOW_EXTENT;
      cam.top = SHADOW_EXTENT;
      cam.bottom = -SHADOW_EXTENT;
      cam.near = 10;
      cam.far = 800;
      this.sun.shadow.bias = -0.0004;
      this.sun.shadow.normalBias = 0.04;
    }
    this.scene.add(this.sun, this.sun.target);

    this.sky = world.sky;
    this.tower = world.tower;
    this.kit = world.kit;
    this.scene.add(world.group);
    this.tyres = new TyreEffects(
      this.scene,
      preset.tyreSmoke,
      preset.skidMarks,
      quality === "low" ? 1 / 3 : 1,
    );
    this.textures.push(...world.textures);
    setAnisotropy(
      world.textures,
      Math.min(preset.anisotropy, this.renderer.capabilities.getMaxAnisotropy()),
    );
  }

  /** Shows the live running order on the timing tower (redrawn only when it changes). */
  setTimingTower(info: TowerInfo): void {
    this.tower.update(info);
  }

  /** The scene (style board, consistency checks). */
  get root(): Scene {
    return this.scene;
  }

  /**
   * The car kit of car class `carClass` (id = series id), built on first use; for SRL GT one
   * per make (prompt 17).
   */
  private kitFor(carClass: string, make?: string): CarKit {
    const gtMake = carClass === "gt" ? ((make ?? DEFAULT_GT_MAKE) as GtMakeId) : undefined;
    if (carClass === this.kit.carClass && gtMake === undefined) return this.kit;
    const key = gtMake ? `gt:${gtMake}` : carClass;
    let kit = this.classKits.get(key);
    if (!kit) {
      kit = new CarKit(
        carModelFor(this.models, carClass, gtMake),
        this.preset,
        this.look.atlas,
        carClass,
        gtMake,
      );
      this.classKits.set(key, kit);
    }
    return kit;
  }

  /**
   * The player's look from the garage (prompt 21 part B). Takes effect at the next `setCars`
   * (and on the garage's stand at once).
   */
  setPlayerStyle(style: PlayerStyle): void {
    this.style = style;
    if (this.showcase) this.setShowcase(this.showcase.carClass, this.showcase.make);
  }

  /** The atlas the player's car samples: the shared one, or the player's own copy. */
  private playerAtlasFor(style: PlayerStyle): Texture | undefined {
    if (!needsOwnAtlas(style)) return undefined;
    const key = playerAtlasKey(style);
    if (this.playerAtlas?.key !== key) {
      this.playerAtlas?.texture.dispose();
      this.playerAtlas = { key, texture: playerAtlasTexture(this.look.atlas, style) };
    }
    return this.playerAtlas.texture;
  }

  /**
   * Sets up the cars of a new race in car class `carClass`: the player's car in the player's
   * garage look with its yellow 00 plate, AI cars in the class's AI liveries (in grid order,
   * never in the player's main colour) with their numbers.
   */
  setCars(looks: readonly CarLook[], carClass = "stock"): void {
    for (const car of this.cars) {
      this.scene.remove(car.root);
      car.dispose();
    }
    // Every AI number of this race in the atlas (championship rivals carry numbers past 15).
    prepareNumbers(
      this.look.atlas,
      looks.flatMap((l) => (l.number === undefined ? [] : [String(l.number)])),
    );
    // The tyre marks use the player's car's wheel layout (SRL GT's makes differ by a few cm).
    const playerLook = looks.find((l) => l.number === undefined) ?? looks[0];
    const kit = this.kitFor(carClass, playerLook?.make);
    this.shape = kit.shape;
    this.tyres.setWheels(kit.shape.rearAxle, kit.shape.halfTrack);
    const style = this.style;
    const atlas = this.playerAtlasFor(style);
    let ai = 0;
    this.cars = looks.map((look) => {
      const player = look.number === undefined;
      const livery = player
        ? liveryFor(0, true, undefined, carClass, undefined, false, style)
        : liveryFor(
            look.livery ?? ai,
            false,
            String(look.number),
            carClass,
            look.make,
            look.works === true,
            undefined,
            style.scheme.main,
          );
      if (!player) ai++;
      const car = this.kitFor(carClass, look.make).create(
        livery,
        player,
        player ? atlas : undefined,
      );
      this.scene.add(car.root);
      return car;
    });
  }

  /**
   * The time trial's ghost (prompt 21 part D): the player's car of `carClass` (and `make`),
   * drawn in one see-through colour with no outline (the hull's outline copy is turned
   * inside out, so a front-side material culls it), casting no shadow. Undefined removes it.
   */
  setGhost(carClass: string | undefined, make?: string): void {
    if (this.ghost) {
      this.scene.remove(this.ghost.root);
      this.ghost.dispose();
      this.ghost = undefined;
    }
    this.ghostPose = undefined;
    if (carClass === undefined) return;
    const livery = liveryFor(0, true, undefined, carClass, undefined, false, this.style);
    const ghost = this.kitFor(carClass, make).create(livery, true);
    this.ghostMaterial ??= new MeshBasicMaterial({
      color: GHOST.colour,
      transparent: true,
      opacity: GHOST.opacity,
      depthWrite: false,
      side: FrontSide,
    });
    const material = this.ghostMaterial;
    ghost.root.traverse((node) => {
      if (node instanceof Mesh) {
        node.material = material;
        node.castShadow = false;
        node.receiveShadow = false;
      }
    });
    ghost.root.visible = false;
    this.scene.add(ghost.root);
    this.ghost = ghost;
  }

  /** Where the ghost is this frame (undefined: not shown, e.g. after its lap ended). */
  setGhostPose(pose: CarPose | undefined): void {
    this.ghostPose = pose;
  }

  /** The ghost is drawn this frame (tests). */
  get ghostVisible(): boolean {
    return this.ghost?.root.visible === true;
  }

  /**
   * Opens the garage's stand (prompt 21 part B) with the player's car of `carClass` (and
   * `make` in SRL GT) in the current style, or closes it (undefined). While it is open,
   * `render` draws the stand in place of the race scene.
   */
  setShowcase(carClass: string | undefined, make?: string): void {
    const angle = this.showcase?.angle ?? SHOWCASE_START_ANGLE;
    this.showcase?.dispose();
    this.showcase = undefined;
    if (carClass === undefined) return;
    const kit = this.kitFor(carClass, make);
    const livery = liveryFor(0, true, undefined, carClass, undefined, false, this.style);
    const car = kit.create(livery, true, this.playerAtlasFor(this.style));
    this.showcase = new Showcase(car, carClass, make, angle, this.camera.aspect);
  }

  /** The stand's car turned to `angle` radians (tests and screenshots hold it still). */
  holdShowcase(angle: number | undefined): void {
    if (this.showcase) this.showcase.hold = angle;
  }

  /**
   * Sizes the canvas to the window. `scale` is the render scale of the Display settings
   * (prompt 20, 0.5..2): the drawing resolution is the window's pixel ratio (at most the
   * preset's), times the preset's supersampling (Ultra), times `scale`, at most
   * `MAX_RENDER_RATIO`. At 100% on Low and High it is the window's pixel ratio, as before.
   */
  resize(viewport: Viewport, scale = 1): void {
    const ratio = Math.min(
      MAX_RENDER_RATIO,
      Math.min(viewport.pixelRatio, this.preset.maxPixelRatio) * this.preset.supersample * scale,
    );
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(viewport.width, viewport.height);
    setOutlineViewport(viewport.width * ratio, viewport.height * ratio, ratio);
    this.camera.aspect = viewport.width / Math.max(1, viewport.height);
    this.camera.updateProjectionMatrix();
    this.showcase?.resize(this.camera.aspect);
  }

  /** A small, purely visual camera shake (contact with a car or the wall). */
  bump(strength = 1): void {
    this.shake = Math.max(this.shake, SHAKE_AMPLITUDE * strength);
  }

  /** World positions of every car (for tests and screenshots, in grid order). */
  carPositions(): { x: number; y: number; z: number }[] {
    return this.cars.map(({ root: { position: p } }) => ({ x: p.x, y: p.y, z: p.z }));
  }

  /** Wheel tread speeds and brake lights of car `index` as last drawn (for tests). */
  carWheels(index: number): ReturnType<CarVisual["wheelRolls"]> | undefined {
    return this.cars[index]?.wheelRolls();
  }

  /** The livery car `index` wears (tests: the garage's paint shows in the race). */
  carLivery(index: number): CarVisual["livery"] | undefined {
    return this.cars[index]?.livery;
  }

  /** The chase camera jumps behind the followed car on the next frame (no smoothing). */
  snapCamera(): void {
    this.chase.reset();
  }

  setCameraOverride(view: CameraView | undefined): void {
    this.cameraOverride = view;
  }

  /** Draws every car at its pose; the camera follows car `follow` (the player). */
  render(poses: readonly CarPose[], follow: number, frameSeconds: number): void {
    if (this.showcase) {
      this.showcase.update(frameSeconds);
      this.renderer.render(this.showcase.scene, this.showcase.camera);
      return;
    }
    poses.forEach((pose, i) => {
      const car = this.cars[i];
      if (car === undefined) return;
      const roll = this.placeCar(car, pose);
      car.animate(pose, frameSeconds);
      this.tyres.emit(i, car.body, pose.lateralSpeed, frameSeconds);
      if (i === follow) {
        this.chase.update(car.root.position, pose.heading, frameSeconds, roll, pose.vx, pose.vy);
        const p = car.root.position;
        Object.assign(this.followed, { x: p.x, y: p.y, z: p.z, heading: pose.heading });
      }
    });
    this.tyres.finish(frameSeconds);
    if (this.ghost) {
      const pose = this.ghostPose;
      this.ghost.root.visible = pose !== undefined;
      if (pose) {
        this.placeCar(this.ghost, pose);
        this.ghost.animate(pose, frameSeconds);
      }
    }
    if (this.shake > 0.001) {
      this.shakeTime += frameSeconds;
      const t = this.shakeTime * 47;
      this.camera.position.x += Math.sin(t) * this.shake;
      this.camera.position.y += Math.sin(t * 1.3 + 1) * this.shake * 0.6;
      this.shake *= Math.exp(-SHAKE_DECAY * frameSeconds);
    }
    const o = this.cameraOverride;
    if (o) {
      this.camera.position.set(o.position[0] ?? 0, o.position[1] ?? 0, o.position[2] ?? 0);
      this.camera.lookAt(o.target[0] ?? 0, o.target[1] ?? 0, o.target[2] ?? 0);
    }
    this.sky.position.copy(this.camera.position);
    if (this.preset.shadows) this.followShadow();
    this.renderer.render(this.scene, this.camera);
  }

  /** Keeps the sun's shadow area centred ahead of the camera, snapped to shadow texels. */
  private followShadow(): void {
    const focus = new Vector3();
    this.camera.getWorldDirection(focus);
    focus.multiplyScalar(SHADOW_EXTENT * 0.6).add(this.camera.position);
    focus.y = 0;
    const texel = (2 * SHADOW_EXTENT) / this.preset.shadowMapSize;
    focus.x = Math.round(focus.x / texel) * texel;
    focus.z = Math.round(focus.z / texel) * texel;
    this.sun.target.position.copy(focus);
    this.sun.position.copy(SUN_DIRECTION).multiplyScalar(400).add(focus);
  }

  /**
   * Puts the car on the ground: height, roll and pitch come from the shared surface under
   * its four wheels (`surfacePose`), the same surface the physics and the track mesh use,
   * so the car follows the banking, its eased transitions and the curved apron smoothly.
   * Returns the roll for the chase camera.
   */
  private placeCar(car: CarVisual, pose: CarPose): number {
    const ground = surfacePose(
      this.track,
      pose.x,
      pose.y,
      pose.heading,
      car.shape.halfTrack,
      car.shape.wheelbase / 2,
    );
    toWorld(pose.x, pose.y, ground.height, this.carPosition);
    car.root.position.copy(this.carPosition);
    car.root.rotation.y = pose.heading;
    // Body axes (rotation order YXZ): x runs along the car, so rotation.x is roll (negative
    // raises the right side) and rotation.z is pitch (positive raises the nose).
    car.body.rotation.x = -ground.roll;
    car.body.rotation.z = ground.pitch;
    return ground.roll;
  }

  /** The camera (tests: the e2e gap test turns pixels into view rays with it). */
  get viewCamera(): PerspectiveCamera {
    return this.camera;
  }

  /**
   * Draws the scene once from the fixed camera `view` (near plane `near`, m) and reads the
   * frame back: RGBA bytes, bottom row first. For tests only (the e2e gap test, prompt 19);
   * the next game frame draws as usual.
   */
  renderStill(
    view: CameraView,
    near = NEAR,
  ): { width: number; height: number; pixels: Uint8Array } {
    this.setCameraOverride(view);
    this.camera.near = near;
    this.camera.updateProjectionMatrix();
    this.camera.position.set(view.position[0] ?? 0, view.position[1] ?? 0, view.position[2] ?? 0);
    this.camera.lookAt(view.target[0] ?? 0, view.target[1] ?? 0, view.target[2] ?? 0);
    this.camera.updateMatrixWorld();
    this.sky.position.copy(this.camera.position);
    if (this.preset.shadows) this.followShadow();
    this.renderer.render(this.scene, this.camera);
    const gl = this.renderer.getContext();
    const width = gl.drawingBufferWidth;
    const height = gl.drawingBufferHeight;
    const pixels = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    this.camera.near = NEAR;
    this.camera.updateProjectionMatrix();
    return { width, height, pixels };
  }

  /** Draw calls and triangles of the last frame, and an estimate of texture memory. */
  stats(): RenderStats {
    const info = this.renderer.info;
    let textureBytes = 0;
    const seen = new Set<Texture>();
    this.scene.traverse((node: Object3D) => {
      const material = (node as { material?: Record<string, unknown> }).material;
      if (!material) return;
      for (const value of Object.values(material)) {
        const texture = value as Texture | null;
        if (texture && (texture as { isTexture?: boolean }).isTexture && !seen.has(texture)) {
          seen.add(texture);
          const image = texture.image as { width?: number; height?: number } | undefined;
          // RGBA8 plus a third for mipmaps.
          textureBytes += (image?.width ?? 0) * (image?.height ?? 0) * 4 * (4 / 3);
        }
      }
    });
    if (this.preset.shadows) textureBytes += this.preset.shadowMapSize ** 2 * 4;
    return {
      drawCalls: info.render.calls,
      triangles: info.render.triangles,
      textureBytes: Math.round(textureBytes),
      geometries: info.memory.geometries,
      textures: info.memory.textures,
    };
  }

  dispose(): void {
    for (const car of this.cars) car.dispose();
    this.ghost?.dispose();
    this.ghostMaterial?.dispose();
    this.showcase?.dispose();
    this.playerAtlas?.texture.dispose();
    this.kit.dispose();
    for (const kit of this.classKits.values()) kit.dispose();
    disposeTree(this.scene);
    for (const t of this.textures) t.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}

/** The stand's car starts three-quarters on, nose to the left of the picture. */
const SHOWCASE_START_ANGLE = -0.6;
/** Turns per second of the stand. */
const SHOWCASE_SPEED = 0.35;
/** The stand's radius, m. */
const STAND_RADIUS = 3.4;

/**
 * The garage's preview (prompt 21 part B): the player's car turning on a stand in front of a
 * plain backdrop, lit like the race scene (same toon bands and outline). The picture is
 * shifted right so the car sits beside the garage's panel.
 */
class Showcase {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(32, 1, 0.3, 200);
  /** Holds the car at this angle (tests and screenshots); undefined: it turns. */
  hold: number | undefined;
  private readonly owned: { dispose(): void }[] = [];

  constructor(
    private readonly car: CarVisual,
    readonly carClass: string,
    readonly make: string | undefined,
    public angle: number,
    aspect: number,
  ) {
    this.scene.background = new Color(GARAGE.backdrop);
    const intensity = lightIntensities();
    this.scene.add(new AmbientLight(LIGHT.ambient, intensity.ambient));
    const sun = new DirectionalLight(LIGHT.sun, intensity.sun);
    sun.position.copy(SUN_DIRECTION).multiplyScalar(20);
    this.scene.add(sun);
    const floorGeometry = new CircleGeometry(40, 48).rotateX(-Math.PI / 2);
    const floorMaterial = toonMaterial({ color: GARAGE.floor });
    const floor = new Mesh(floorGeometry, floorMaterial);
    floor.position.y = -0.18;
    const standGeometry = new CylinderGeometry(STAND_RADIUS, STAND_RADIUS, 0.16, 64);
    const standMaterial = toonMaterial({ color: GARAGE.stand });
    const stand = new Mesh(standGeometry, standMaterial);
    stand.position.y = -0.08;
    const rimGeometry = new CylinderGeometry(STAND_RADIUS + 0.12, STAND_RADIUS + 0.12, 0.1, 64);
    const rimMaterial = toonMaterial({ color: GARAGE.standRim });
    const rim = new Mesh(rimGeometry, rimMaterial);
    rim.position.y = -0.13;
    this.owned.push(floorGeometry, floorMaterial, standGeometry, standMaterial, rimGeometry);
    this.owned.push(rimMaterial);
    this.scene.add(floor, rim, stand, car.root);
    this.resize(aspect);
  }

  resize(aspect: number): void {
    const camera = this.camera;
    camera.aspect = aspect;
    // Wide windows: the car right of the panel; narrow ones: centred, a little further back.
    const wide = aspect >= 1.2;
    const distance = wide ? 10.5 : 13.5;
    camera.position.set(0, 2.6, distance);
    camera.lookAt(0, 0.55, 0);
    const width = 1000;
    const height = width / aspect;
    camera.setViewOffset(width, height, wide ? -width * 0.2 : 0, 0, width, height);
    camera.updateProjectionMatrix();
  }

  update(seconds: number): void {
    this.angle = this.hold ?? this.angle + SHOWCASE_SPEED * Math.min(seconds, 0.1);
    this.car.root.rotation.y = this.angle;
  }

  dispose(): void {
    this.car.dispose();
    for (const item of this.owned) item.dispose();
  }
}
