import {
  PROVING_OVAL_DATA,
  surfacePose,
  TRACK_DATA,
  type Track,
  type TrackData,
} from "@game/shared";
import {
  AmbientLight,
  BasicShadowMap,
  Color,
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
import { ENVIRONMENTS, type EnvironmentColours, GHOST, LIGHT } from "../theme/tokens.js";
import { disposeTree } from "./bake.js";
import { CarKit, type CarVisual, liveryFor } from "./car-model.js";
import { type CarShape, carShape } from "./car-motion.js";
import { ChaseCamera } from "./chase-camera.js";
import { prepareNumbers } from "./decals.js";
import { KitCache } from "./kit-cache.js";
import type { GameModels } from "./models.js";
import { DEFAULT_PLAYER_STYLE, type PlayerStyle } from "./player-look.js";
import { QUALITY_PRESETS, type Quality, type QualityPreset } from "./quality.js";
import { buildRoadVenue } from "./road-venue.js";
import type { SignageStyle, TimingTower, TowerInfo } from "./signage.js";
import { buildHills, buildSkyDome } from "./sky.js";
import { MenuStage } from "./stage.js";
import { setAnisotropy } from "./textures.js";
import { lightIntensities, setOutlinePreset, setOutlineViewport } from "./toon.js";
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
  /** The stock car kit for the parked cars, if one exists already. */
  sharedKit?: CarKit,
): World {
  const group = new Group();
  // The venue's theme comes with the track's data.
  const data = trackData ?? TRACK_DATA[track.def.id] ?? PROVING_OVAL_DATA;
  const env = ENVIRONMENTS[data.venue.environment];
  const sky = buildSkyDome(SKY_RADIUS, SUN_DIRECTION, env);
  const kit = sharedKit ?? new CarKit(models.car, preset, look.atlas);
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

/**
 * What outlives a change of track (prompt 22): the WebGL renderer, the car kits and the menu
 * stage of one graphics preset. Changing the track swaps only the venue's scene, so the menus
 * never lose their picture and no shader is built twice.
 */
export class Graphics {
  readonly renderer: WebGLRenderer;
  readonly preset: QualityPreset;
  readonly kits: KitCache;
  private menuStage: MenuStage | undefined;

  constructor(
    container: HTMLElement,
    readonly models: GameModels,
    readonly quality: Quality,
    readonly look: LookAssets,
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
    this.kits = new KitCache(models, preset, look.atlas);
  }

  /** The 3D stage behind the menus, built on first use (tools without menus never pay). */
  get stage(): MenuStage {
    this.menuStage ??= new MenuStage(this.models, this.kits, this.preset, this.look.signage);
    return this.menuStage;
  }

  /** The stage, if it has been built. */
  get builtStage(): MenuStage | undefined {
    return this.menuStage;
  }

  dispose(): void {
    this.menuStage?.dispose();
    this.kits.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}

/** Owns the scene, cars, lighting and camera of one track for one quality preset. */
export class GameRenderer {
  readonly renderer: WebGLRenderer;
  readonly preset: QualityPreset;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, NEAR, FAR);
  private readonly chase = new ChaseCamera(this.camera);
  private readonly kits: KitCache;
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
  /** The player's garage look (prompt 21 part B). */
  private style: PlayerStyle = DEFAULT_PLAYER_STYLE;
  /** The cars show (not on the track page, which is about the place). */
  showCars = true;
  /** Draw the menu stage (prompt 22) in place of the venue. */
  onStage = false;
  readonly graphics: Graphics;
  private readonly ownsGraphics: boolean;
  /** The time trial's ghost car (prompt 21 part D) and where it is this frame. */
  private ghost: CarVisual | undefined;
  private ghostPose: CarPose | undefined;
  private ghostMaterial: MeshBasicMaterial | undefined;

  constructor(
    private readonly track: Track,
    container: HTMLElement,
    models: GameModels,
    readonly quality: Quality,
    private readonly look: LookAssets,
    trackData?: TrackData,
    /** Kept from the last track; without it the renderer makes (and frees) its own. */
    graphics?: Graphics,
  ) {
    this.ownsGraphics = graphics === undefined;
    this.graphics = graphics ?? new Graphics(container, models, quality, look);
    this.renderer = this.graphics.renderer;
    this.kits = this.graphics.kits;
    const { preset } = this.graphics;
    this.preset = preset;
    const world = buildWorld(track, models, preset, look, trackData, this.kits.kit("stock"));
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
   * The player's look from the garage (prompt 21 part B). Takes effect at the next `setCars`
   * and `setGhost`.
   */
  setPlayerStyle(style: PlayerStyle): void {
    this.style = style;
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
    const kit = this.kits.kit(carClass, playerLook?.make);
    this.shape = kit.shape;
    this.tyres.setWheels(kit.shape.rearAxle, kit.shape.halfTrack);
    const style = this.style;
    const atlas = this.kits.playerAtlas(style);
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
      const car = this.kits
        .kit(carClass, look.make)
        .create(livery, player, player ? atlas : undefined);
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
    const ghost = this.kits.kit(carClass, make).create(livery, true);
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
    this.graphics.builtStage?.resize(this.camera.aspect);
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
    if (this.onStage) {
      const { stage } = this.graphics;
      stage.update(frameSeconds);
      this.renderer.render(stage.scene, stage.camera);
      return;
    }
    poses.forEach((pose, i) => {
      const car = this.cars[i];
      if (car === undefined) return;
      car.root.visible = this.showCars;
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
    // The cars share their kits' geometry with the menu stage: only their own parts go.
    for (const car of this.cars) {
      this.scene.remove(car.root);
      car.dispose();
    }
    if (this.ghost) this.scene.remove(this.ghost.root);
    this.ghost?.dispose();
    this.ghostMaterial?.dispose();
    disposeTree(this.scene);
    for (const t of this.textures) t.dispose();
    if (this.ownsGraphics) this.graphics.dispose();
  }
}
