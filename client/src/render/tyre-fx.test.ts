import { Group, Scene } from "three";
import { describe, expect, it } from "vitest";
import { checkCategories } from "./toon.js";
import { slideStrength, TyreEffects } from "./tyre-fx.js";

const FRAME = 1 / 60;

function sliding(fx: TyreEffects, lateralSpeed: number, frames: number): void {
  const body = new Group();
  for (let i = 0; i < frames; i++) {
    body.position.x += 0.5; // 30 m/s
    fx.emit(0, body, lateralSpeed, FRAME);
    fx.finish(FRAME);
  }
}

describe("tyre smoke and skid marks", () => {
  it("start past a sideways speed of 2.5 m/s and grow to full at 8 m/s", () => {
    expect(slideStrength(1)).toBe(0);
    expect(slideStrength(-2.5)).toBe(0);
    expect(slideStrength(5)).toBeGreaterThan(0);
    expect(slideStrength(-8)).toBe(1);
  });

  it("nothing while the tyres grip; puffs and marks while they slide", () => {
    const fx = new TyreEffects(new Scene(), 16, 50);
    sliding(fx, 1, 60);
    expect(fx.livePuffs).toBe(0);
    expect(fx.skidsLaid).toBe(0);
    sliding(fx, 10, 30);
    expect(fx.livePuffs).toBeGreaterThan(0);
    expect(fx.livePuffs).toBeLessThanOrEqual(16);
    expect(fx.skidsLaid).toBeGreaterThan(10);
  });

  it("smoke dies away after the slide; the pool never grows", () => {
    const fx = new TyreEffects(new Scene(), 8, 20);
    sliding(fx, 10, 600);
    expect(fx.livePuffs).toBeLessThanOrEqual(8);
    sliding(fx, 0, 120);
    expect(fx.livePuffs).toBe(0);
  });

  it("follows the outline categories (smoke fx, marks decal)", () => {
    const scene = new Scene();
    new TyreEffects(scene, 8, 20);
    expect(checkCategories(scene)).toEqual([]);
  });
});
