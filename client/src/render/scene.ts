import { surfacePose, type Track } from "@game/shared";
import {
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  NeutralToneMapping,
  type Object3D,
  PCFShadowMap,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  type Texture,
  Vector3,
  WebGLRenderer,
} from "three";
import type { CarPose } from "../game/interpolate.js";
import type { Viewport } from "../platform/platform.js";
import { disposeTree } from "./bake.js";
import { CarKit, type CarVisual, liveryFor } from "./car-model.js";
import { WHEEL_HALF_TRACK, WHEELBASE } from "./car-motion.js";
import { ChaseCamera } from "./chase-camera.js";
import type { GameModels } from "./models.js";
import { AI_CAR_COLOURS, PALETTE } from "./palette.js";
import { QUALITY_PRESETS, type Quality, type QualityPreset } from "./quality.js";
import { buildHills, buildSkyDome } from "./sky.js";
import { setAnisotropy } from "./textures.js";
import { buildTrackMeshes } from "./track-mesh.js";
import { buildVenue } from "./venue.js";
import { toWorld } from "./world.js";

const FIELD_OF_VIEW = 65;
const NEAR = 0.3;
const FAR = 3400;
const FOG_NEAR = 450;
const FOG_FAR = 3000;
const SKY_RADIUS = 3000;
const SUN_INTENSITY = 2.6;
const HEMI_INTENSITY = 1.15;
/** Direction towards the sun (Three.js axes). */
const SUN_DIRECTION = new Vector3(-0.45, 0.78, 0.43).normalize();
/** Half size of the shadow area that follows the camera, m. */
const SHADOW_EXTENT = 55;
/** Camera shake on contact: start amplitude (m) and how fast it fades (1/s). */
const SHAKE_AMPLITUDE = 0.12;
const SHAKE_DECAY = 7;

/** What the renderer needs to know about each car of a race. */
export interface CarLook {
  /** Number on doors, roof and tail (AI cars), or undefined for the player's car. */
  readonly number: number | undefined;
}

/** A fixed camera (screenshots, model checks) instead of the chase camera. */
export interface CameraView {
  readonly position: readonly number[];
  readonly target: readonly number[];
}

export interface RenderStats {
  readonly drawCalls: number;
  readonly triangles: number;
  readonly textureBytes: number;
  readonly geometries: number;
  readonly textures: number;
}

/** Owns the Three.js renderer, scene, cars, lighting and camera for one quality preset. */
export class GameRenderer {
  readonly renderer: WebGLRenderer;
  readonly preset: QualityPreset;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, NEAR, FAR);
  private readonly chase = new ChaseCamera(this.camera);
  private readonly kit: CarKit;
  private readonly sun: DirectionalLight;
  private readonly sky;
  private readonly textures: Texture[] = [];
  private cars: CarVisual[] = [];
  private readonly carPosition = new Vector3();
  private shake = 0;
  private shakeTime = 0;
  private cameraOverride: CameraView | undefined;
  /** World position and heading of the followed car (for tests and screenshots). */
  readonly followed = { x: 0, y: 0, z: 0, heading: 0 };

  constructor(
    private readonly track: Track,
    container: HTMLElement,
    models: GameModels,
    readonly quality: Quality,
  ) {
    const preset = QUALITY_PRESETS[quality];
    this.preset = preset;
    // Three.js's WebGLRenderer uses WebGL 2 (ADR 0002).
    this.renderer = new WebGLRenderer({
      antialias: preset.antialias,
      powerPreference: "high-performance",
    });
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = preset.shadows;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.domElement.dataset.quality = quality;
    container.prepend(this.renderer.domElement);

    this.scene.background = new Color(PALETTE.skyHorizon);
    this.scene.fog = new Fog(PALETTE.skyHorizon, FOG_NEAR, FOG_FAR);
    this.scene.add(new HemisphereLight(PALETTE.skyLight, PALETTE.groundLight, HEMI_INTENSITY));
    this.sun = new DirectionalLight(PALETTE.sun, SUN_INTENSITY);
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

    this.sky = buildSkyDome(SKY_RADIUS, SUN_DIRECTION);
    this.scene.add(this.sky, buildHills());
    this.kit = new CarKit(models.car, preset);
    const trackMeshes = buildTrackMeshes(track, preset);
    const venue = buildVenue(track, models.venue, this.kit, preset);
    this.scene.add(trackMeshes.group, venue.group);
    this.textures.push(...trackMeshes.textures, ...venue.textures);
    setAnisotropy(
      trackMeshes.textures,
      Math.min(preset.anisotropy, this.renderer.capabilities.getMaxAnisotropy()),
    );
  }

  /**
   * Sets up the cars of a new race: the player's car in the player colour, AI cars in the
   * AI colours (in grid order) with their numbers.
   */
  setCars(looks: readonly CarLook[]): void {
    for (const car of this.cars) {
      this.scene.remove(car.root);
      car.dispose();
    }
    let ai = 0;
    this.cars = looks.map((look) => {
      const player = look.number === undefined;
      const paint = player
        ? PALETTE.carBody
        : (AI_CAR_COLOURS[ai++ % AI_CAR_COLOURS.length] ?? PALETTE.carBody);
      const car = this.kit.create(liveryFor(paint, look.number), player);
      this.scene.add(car.root);
      return car;
    });
  }

  resize(viewport: Viewport): void {
    this.renderer.setPixelRatio(Math.min(viewport.pixelRatio, this.preset.maxPixelRatio));
    this.renderer.setSize(viewport.width, viewport.height);
    this.camera.aspect = viewport.width / Math.max(1, viewport.height);
    this.camera.updateProjectionMatrix();
  }

  /** A small, purely visual camera shake (contact with a car or the wall). */
  bump(strength = 1): void {
    this.shake = Math.max(this.shake, SHAKE_AMPLITUDE * strength);
  }

  setCameraOverride(view: CameraView | undefined): void {
    this.cameraOverride = view;
  }

  /** Draws every car at its pose; the camera follows car `follow` (the player). */
  render(poses: readonly CarPose[], follow: number, frameSeconds: number): void {
    poses.forEach((pose, i) => {
      const car = this.cars[i];
      if (car === undefined) return;
      const roll = this.placeCar(car, pose);
      car.animate(pose, frameSeconds);
      if (i === follow) {
        this.chase.update(car.root.position, pose.heading, frameSeconds, roll);
        const p = car.root.position;
        Object.assign(this.followed, { x: p.x, y: p.y, z: p.z, heading: pose.heading });
      }
    });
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
      WHEEL_HALF_TRACK,
      WHEELBASE / 2,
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
    this.kit.dispose();
    disposeTree(this.scene);
    for (const t of this.textures) t.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
