import { bankingAt, projectToTrack, surfaceHeight, type Track } from "@game/shared";
import {
  AmbientLight,
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from "three";
import type { CarPose } from "../game/interpolate.js";
import type { Viewport } from "../platform/platform.js";
import { buildCarMesh } from "./car-mesh.js";
import { ChaseCamera } from "./chase-camera.js";
import { PALETTE } from "./palette.js";
import { buildScenery } from "./scenery.js";
import { buildTrackMeshes } from "./track-mesh.js";
import { toWorld } from "./world.js";

const FIELD_OF_VIEW = 65;
const NEAR = 0.5;
const FAR = 2500;
const FOG_NEAR = 400;
const FOG_FAR = 1800;
const SUN_INTENSITY = 2.2;
const HEMI_INTENSITY = 1.1;
const AMBIENT_INTENSITY = 0.25;

/** Owns the Three.js renderer, scene, car mesh and camera. */
export class GameRenderer {
  readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, NEAR, FAR);
  private readonly chase = new ChaseCamera(this.camera);
  private readonly car = buildCarMesh();
  private readonly carPosition = new Vector3();

  constructor(
    private readonly track: Track,
    container: HTMLElement,
  ) {
    // Three.js's WebGLRenderer uses WebGL 2 (ADR 0002).
    this.renderer = new WebGLRenderer({ antialias: true });
    container.appendChild(this.renderer.domElement);

    this.scene.background = new Color(PALETTE.sky);
    this.scene.fog = new Fog(PALETTE.fog, FOG_NEAR, FOG_FAR);
    this.scene.add(new HemisphereLight(PALETTE.skyLight, PALETTE.groundLight, HEMI_INTENSITY));
    this.scene.add(new AmbientLight(0xffffff, AMBIENT_INTENSITY));
    const sun = new DirectionalLight(PALETTE.sun, SUN_INTENSITY);
    sun.position.set(-300, 500, 200);
    this.scene.add(sun);

    this.scene.add(buildScenery(track));
    this.scene.add(buildTrackMeshes(track));
    this.car.body.rotation.order = "YXZ";
    this.scene.add(this.car.root);
  }

  resize(viewport: Viewport): void {
    this.renderer.setPixelRatio(viewport.pixelRatio);
    this.renderer.setSize(viewport.width, viewport.height);
    this.camera.aspect = viewport.width / Math.max(1, viewport.height);
    this.camera.updateProjectionMatrix();
  }

  render(pose: CarPose, frameSeconds: number): void {
    const projection = projectToTrack(this.track, pose.x, pose.y);
    const onTrack = Math.abs(projection.lateral) <= this.track.halfWidth;
    const height = surfaceHeight(this.track, projection.s, projection.lateral);
    toWorld(pose.x, pose.y, height, this.carPosition);
    this.car.root.position.copy(this.carPosition);
    this.car.root.rotation.y = pose.heading;

    // Tilt the body to sit on the banked surface: roll from the slope across the car,
    // pitch from the slope along it. The surface rises towards the track's right side.
    const bank = onTrack || projection.lateral > 0 ? bankingAt(this.track, projection.s) : 0;
    const relative = pose.heading - projection.heading;
    this.car.body.rotation.x = -bank * Math.cos(relative);
    this.car.body.rotation.z = -bank * Math.sin(relative);

    this.chase.update(this.carPosition, pose.heading, frameSeconds);
    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.renderer.dispose();
  }
}
