/**
 * Tyre smoke and skid marks (prompt 09): a small visual cue when a car's tyres slide.
 * Both are pooled ring buffers of instanced meshes (two draw calls for the whole field),
 * smaller on Low quality.
 * - Smoke: flat, unlit puffs (category `fx`: no outline), pale warm grey, that swell and
 *   rise, then shrink away. No transparency: they pop in and out like toon smoke.
 * - Skid marks: thin dark strips laid on the surface behind the rear wheels (category
 *   `decal`: toon shaded, no outline), kept until the pool wraps round.
 */
import {
  type Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  type Object3D,
  PlaneGeometry,
  Quaternion,
  type Scene,
  Vector3,
} from "three";
import { blend, SWATCH, shade, tint } from "../theme/tokens.js";
import { tag, toonMaterial, unlitMaterial } from "./toon.js";

/** Sideways sliding speed at which the tyres start to mark and smoke, m/s. */
export const SLIDE_FX_SPEED = 2.5;
/** At this sliding speed the effect is at full strength, m/s. */
const SLIDE_FX_FULL = 8;
/** Puffs per second per car at full strength (Low: a third). */
const SMOKE_RATE = 24;
const SMOKE_LIFE = 0.9;
const SMOKE_RISE = 0.7;
const SMOKE_START_SIZE = 0.35;
const SMOKE_END_SIZE = 1.5;
/** A new skid segment every this many metres of wheel travel. */
const SKID_STEP = 0.5;
const SKID_WIDTH = 0.28;
/** Rear wheels in the car body's frame (x forward, z right), m: the stock car's by default;
 * setWheels changes them for another car class. */
const REAR_AXLE = -1.35;
const WHEEL_HALF_TRACK = 0.8;
const SKID_LIFT = 0.04;

/** How strongly a car slides, 0..1, from its sideways speed (m/s). */
export function slideStrength(lateralSpeed: number): number {
  const s = (Math.abs(lateralSpeed) - SLIDE_FX_SPEED) / (SLIDE_FX_FULL - SLIDE_FX_SPEED);
  return Math.max(0, Math.min(1, s));
}

interface Puff {
  readonly position: Vector3;
  age: number;
}

interface WheelTrail {
  readonly last: [Vector3, Vector3];
  marking: boolean;
  smokeDebt: number;
}

const HIDDEN = new Matrix4().makeScale(0, 0, 0);

export class TyreEffects {
  private readonly smoke: InstancedMesh;
  private readonly skids: InstancedMesh;
  private readonly puffs: Puff[] = [];
  private nextPuff = 0;
  private nextSkid = 0;
  private readonly trails = new Map<number, WheelTrail>();
  private readonly matrix = new Matrix4();
  private readonly quaternion = new Quaternion();
  private readonly scale = new Vector3();
  private readonly wheel = new Vector3();
  private readonly mid = new Vector3();
  private readonly along = new Vector3();
  private readonly up = new Vector3();
  private readonly side = new Vector3();
  private readonly normal = new Vector3();
  private readonly basis = new Matrix4();
  private rearAxle = REAR_AXLE;
  private halfTrack = WHEEL_HALF_TRACK;

  constructor(
    scene: Scene,
    smokeCount: number,
    skidCount: number,
    private readonly smokeRateShare = 1,
  ) {
    this.smoke = new InstancedMesh(
      new IcosahedronGeometry(0.5, 1),
      unlitMaterial({ color: blend(SWATCH.warmGrey, tint(SWATCH.warmGrey, 0.6), 0.5) }),
      Math.max(1, smokeCount),
    );
    this.smoke.name = "tyre-smoke";
    this.smoke.frustumCulled = false;
    this.skids = new InstancedMesh(
      new PlaneGeometry(1, SKID_WIDTH).rotateX(-Math.PI / 2),
      toonMaterial({
        color: shade(SWATCH.warmGrey, 0.85),
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
      Math.max(1, skidCount),
    );
    this.skids.name = "skid-marks";
    this.skids.frustumCulled = false;
    for (let i = 0; i < this.smoke.count; i++) {
      this.smoke.setMatrixAt(i, HIDDEN);
      this.puffs.push({ position: new Vector3(), age: Number.POSITIVE_INFINITY });
    }
    for (let i = 0; i < this.skids.count; i++) this.skids.setMatrixAt(i, HIDDEN);
    scene.add(tag(this.smoke, "fx"), tag(this.skids, "decal"));
  }

  /** Where the rear wheels are on the cars of this race (body frame, m). */
  setWheels(rearAxle: number, halfTrack: number): void {
    this.rearAxle = rearAxle;
    this.halfTrack = halfTrack;
  }

  /** The meshes, for tests and stats. */
  get meshes(): readonly Object3D[] {
    return [this.smoke, this.skids];
  }

  /**
   * Emits for car `id` (its body group, already placed this frame) sliding at
   * `lateralSpeed` m/s, then ages every puff. Call once per car per frame, then `finish`.
   */
  emit(id: number, body: Group, lateralSpeed: number, frameSeconds: number): void {
    const strength = slideStrength(lateralSpeed);
    let trail = this.trails.get(id);
    if (!trail) {
      trail = { last: [new Vector3(), new Vector3()], marking: false, smokeDebt: 0 };
      this.trails.set(id, trail);
    }
    if (strength <= 0) {
      trail.marking = false;
      return;
    }
    body.updateWorldMatrix(true, false);
    this.up.set(0, 1, 0).transformDirection(body.matrixWorld);
    for (let w = 0; w < 2; w++) {
      this.wheel.set(this.rearAxle, SKID_LIFT, w === 0 ? -this.halfTrack : this.halfTrack);
      body.localToWorld(this.wheel);
      const last = trail.last[w] as Vector3;
      if (!trail.marking) last.copy(this.wheel);
      else if (last.distanceTo(this.wheel) >= SKID_STEP) {
        this.addSkid(last, this.wheel);
        last.copy(this.wheel);
      }
    }
    trail.marking = true;
    trail.smokeDebt += SMOKE_RATE * this.smokeRateShare * strength * frameSeconds;
    while (trail.smokeDebt >= 1) {
      trail.smokeDebt -= 1;
      const w = this.nextPuff % 2 === 0 ? -this.halfTrack : this.halfTrack;
      this.wheel.set(this.rearAxle, 0.3, w);
      body.localToWorld(this.wheel);
      const puff = this.puffs[this.nextPuff] as Puff;
      puff.position.copy(this.wheel);
      puff.age = 0;
      this.nextPuff = (this.nextPuff + 1) % this.puffs.length;
    }
  }

  /** Ages and redraws the smoke. Call once per frame after every `emit`. */
  finish(frameSeconds: number): void {
    this.puffs.forEach((puff, i) => {
      if (puff.age >= SMOKE_LIFE) return;
      puff.age += frameSeconds;
      if (puff.age >= SMOKE_LIFE) {
        this.smoke.setMatrixAt(i, HIDDEN);
        return;
      }
      const t = puff.age / SMOKE_LIFE;
      // Swell quickly, then shrink away over the last third.
      const grow = SMOKE_START_SIZE + (SMOKE_END_SIZE - SMOKE_START_SIZE) * Math.sqrt(t);
      const size = t < 2 / 3 ? grow : grow * (1 - t) * 3;
      puff.position.y += SMOKE_RISE * frameSeconds;
      this.matrix.compose(puff.position, this.quaternion.identity(), this.scale.setScalar(size));
      this.smoke.setMatrixAt(i, this.matrix);
    });
    this.smoke.instanceMatrix.needsUpdate = true;
  }

  /** Puffs alive now (for tests). */
  get livePuffs(): number {
    return this.puffs.filter((p) => p.age < SMOKE_LIFE).length;
  }

  /** Skid segments laid so far (the pool keeps the latest `skidCount`), for tests. */
  get skidsLaid(): number {
    return this.nextSkid;
  }

  private addSkid(from: Vector3, to: Vector3): void {
    this.mid.addVectors(from, to).multiplyScalar(0.5);
    this.along.subVectors(to, from);
    const length = this.along.length();
    this.along.divideScalar(length);
    this.side.crossVectors(this.along, this.up).normalize();
    this.normal.crossVectors(this.side, this.along).normalize();
    this.basis.makeBasis(this.along, this.normal, this.side);
    this.quaternion.setFromRotationMatrix(this.basis);
    this.matrix.compose(this.mid, this.quaternion, this.scale.set(length + 0.05, 1, 1));
    this.skids.setMatrixAt(this.nextSkid % this.skids.count, this.matrix);
    this.skids.instanceMatrix.needsUpdate = true;
    this.nextSkid++;
  }
}
