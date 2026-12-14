import { GT_MAKE_IDS } from "@game/shared";
import { describe, expect, it } from "vitest";
import {
  AI_MAX_DISTANCE,
  assignVoices,
  CROWD_BASE,
  crowdLevel,
  impactLevel,
  spatial,
  squealLevel,
  windLevel,
} from "./mix.js";
import {
  ENGINE_PROFILES,
  engineCutoff,
  engineProfileFor,
  engineRpm,
  firingHz,
  gearTopSpeed,
  nextGear,
} from "./profiles.js";

const TOP = 80;

/** Drives a profile from 0 to top speed at full throttle and back, gear by gear. */
function sweep(id: keyof typeof ENGINE_PROFILES) {
  const p = ENGINE_PROFILES[id];
  let gear = 1;
  const up: { v: number; gear: number; rpm: number }[] = [];
  for (let v = 0; v <= TOP; v += 0.25) {
    gear = nextGear(p, TOP, gear, v);
    up.push({ v, gear, rpm: engineRpm(p, TOP, gear, v, 1) });
  }
  const down: number[] = [];
  for (let v = TOP; v >= 0; v -= 0.25) {
    gear = nextGear(p, TOP, gear, v);
    down.push(gear);
  }
  return { p, up, down };
}

describe("engine profiles (prompt 18)", () => {
  it("gives every class and every SRL GT make its own engine", () => {
    expect(engineProfileFor("stock").id).toBe("stock");
    expect(engineProfileFor("open").id).toBe("open");
    const gt = GT_MAKE_IDS.map((m) => engineProfileFor("gt", m));
    expect(new Set(gt.map((p) => p.id)).size).toBe(4);
    // Each make's note differs: cylinders, redline or the oscillator mix.
    const keys = gt.map((p) => `${p.cylinders}/${p.redlineRpm}/${p.mix.sub}/${p.resonance}`);
    expect(new Set(keys).size).toBe(4);
  });

  it("revs up through every gear and drops at each upshift", () => {
    for (const id of Object.keys(ENGINE_PROFILES) as (keyof typeof ENGINE_PROFILES)[]) {
      const { p, up, down } = sweep(id);
      expect(up.at(-1)?.gear, id).toBe(p.gears);
      expect(up.at(-1)?.rpm, id).toBeGreaterThan(0.9 * p.redlineRpm);
      for (const r of up) expect(r.rpm).toBeLessThanOrEqual(p.redlineRpm);
      let shifts = 0;
      for (let i = 1; i < up.length; i++) {
        const a = up[i - 1];
        const b = up[i];
        if (!a || !b || b.gear === a.gear) continue;
        shifts++;
        // An upshift is heard: the revs fall by at least 15%.
        expect(b.rpm, `${id} shift to ${b.gear}`).toBeLessThan(0.85 * a.rpm);
      }
      expect(shifts, id).toBe(p.gears - 1);
      expect(down.at(-1), id).toBe(1);
    }
  });

  it("does not hunt between gears at a steady speed (hysteresis)", () => {
    const p = ENGINE_PROFILES.stock;
    const v = gearTopSpeed(p, TOP, 2);
    let gear = nextGear(p, TOP, 1, v + 0.1);
    expect(gear).toBe(3);
    for (const wobble of [-0.5, 0.3, -0.8, 0.6]) {
      gear = nextGear(p, TOP, gear, v + wobble);
      expect(gear).toBe(3);
    }
  });

  it("idles at a standstill, revs with the throttle in first, and maps rpm to pitch", () => {
    const p = ENGINE_PROFILES["gt-cft"];
    expect(engineRpm(p, TOP, 1, 0, 0)).toBe(p.idleRpm);
    expect(engineRpm(p, TOP, 1, 0, 1)).toBeGreaterThan(3 * p.idleRpm);
    // A V8 at 6000 rpm fires 400 times a second.
    expect(firingHz(p, 6000)).toBe(400);
    expect(engineCutoff(p, p.redlineRpm, 1)).toBeCloseTo(p.cutoff.open);
    expect(engineCutoff(p, p.idleRpm, 0)).toBeCloseTo(p.cutoff.closed);
    expect(engineCutoff(p, 5000, 1)).toBeGreaterThan(engineCutoff(p, 5000, 0));
  });
});

describe("audio mix (prompt 18)", () => {
  const listener = { x: 0, y: 0, heading: 0, vx: 50, vy: 0 };

  it("pans by bearing, fades with distance and shifts pitch when closing", () => {
    // Heading +x: +y is the listener's left.
    const left = spatial(listener, { x: 0, y: 20, vx: 50, vy: 0 });
    expect(left.pan).toBeCloseTo(-1);
    const right = spatial(listener, { x: 0, y: -20, vx: 50, vy: 0 });
    expect(right.pan).toBeCloseTo(1);
    const near = spatial(listener, { x: 5, y: 0, vx: 50, vy: 0 });
    const far = spatial(listener, { x: 80, y: 0, vx: 50, vy: 0 });
    expect(near.gain).toBe(1);
    expect(far.gain).toBeCloseTo(0.1);
    // A car ahead coming back towards the listener sounds higher; one pulling away lower.
    expect(spatial(listener, { x: 40, y: 0, vx: 30, vy: 0 }).doppler).toBeGreaterThan(1);
    expect(spatial(listener, { x: 40, y: 0, vx: 70, vy: 0 }).doppler).toBeLessThan(1);
  });

  it("gives the voices to the nearest cars and keeps them without flapping", () => {
    const d = [0, 10, 30, 20, 200, 25];
    const first = assignVoices(d, 0, [-1, -1, -1]);
    expect([...first].sort()).toEqual([1, 3, 5]);
    // Car 2 comes a little nearer than car 5: car 5 keeps its slot (within the margin).
    const next = assignVoices([0, 10, 24, 20, 200, 25], 0, first);
    expect(next).toEqual(first);
    // Car 2 comes clearly nearer: it takes car 5's slot, the others stay put.
    const later = assignVoices([0, 10, 12, 20, 200, 40], 0, first);
    expect(later.filter((i, s) => i === first[s]).length).toBe(2);
    expect(later).toContain(2);
    // Never the player, never past the maximum distance.
    const none = assignVoices([0, AI_MAX_DISTANCE + 1], 0, [-1, -1]);
    expect(none).toEqual([-1, -1]);
  });

  it("squeals with the slip angle and locked wheels, not at a crawl", () => {
    const deg = Math.PI / 180;
    expect(squealLevel(1 * deg, 2 * deg, 40)).toBe(0);
    expect(squealLevel(2 * deg, 12 * deg, 40)).toBe(1);
    expect(squealLevel(6 * deg, 2 * deg, 40)).toBeGreaterThan(0);
    expect(squealLevel(20 * deg, 20 * deg, 2)).toBe(0);
    expect(squealLevel(0, 0, 30, -1, 0)).toBeGreaterThan(0.7);
  });

  it("raises the wind with speed and the crowd at the main grandstand", () => {
    expect(windLevel(40, 80)).toBeCloseTo(0.25);
    expect(windLevel(80, 80)).toBeCloseTo(1);
    expect(crowdLevel(0, 1000)).toBe(1);
    expect(crowdLevel(990, 1000)).toBeGreaterThan(0.9);
    expect(crowdLevel(500, 1000)).toBe(CROWD_BASE);
  });

  it("scales impacts by the speed they took out of the car", () => {
    expect(impactLevel(0.2)).toBe(0);
    expect(impactLevel(3)).toBeGreaterThan(0.25);
    expect(impactLevel(6)).toBeGreaterThan(impactLevel(3));
    expect(impactLevel(30)).toBe(1);
  });
});
