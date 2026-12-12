import { describe, expect, it } from "vitest";
import type { CarState } from "../car/types.js";
import { FRESH_TYRES } from "../car/tyres.js";
import { DEFAULT_RACE_CONFIG, type RaceConfig, resolveRaceConfig } from "../race/config.js";
import { COUNTDOWN_STEPS, createRace, type RaceState, stepRace } from "../race/race.js";
import { poseAt, projectToTrack } from "../track/track.js";
import { createAiMemory, laneOffsets } from "./driver.js";
import { deriveSeed, nextRandom, Random } from "./random.js";
import { AI_DIFFICULTIES, AI_SKILLS, type AiSkill } from "./skill.js";

const config: RaceConfig = { ...DEFAULT_RACE_CONFIG, opponents: 0, laps: 3 };
const { track, params } = resolveRaceConfig(config);

describe("random", () => {
  it("is deterministic and stays in [0, 1)", () => {
    const a = new Random(42);
    const b = new Random(42);
    for (let i = 0; i < 1000; i++) {
      const v = a.next();
      expect(v).toBe(b.next());
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it("is pure: the same state gives the same value", () => {
    expect(nextRandom(7)).toEqual(nextRandom(7));
    expect(nextRandom(7).value).not.toBe(nextRandom(8).value);
  });

  it("is roughly uniform", () => {
    const r = new Random(1);
    const buckets = new Array<number>(10).fill(0);
    for (let i = 0; i < 10000; i++) {
      const k = r.int(10);
      buckets[k] = (buckets[k] ?? 0) + 1;
    }
    for (const b of buckets) expect(b).toBeGreaterThan(800);
  });

  it("derives different streams per car", () => {
    const seeds = new Set(Array.from({ length: 12 }, (_, i) => deriveSeed(1, i)));
    expect(seeds.size).toBe(12);
    expect(deriveSeed(1, 0)).toBe(deriveSeed(1, 0));
    expect(deriveSeed(1, 0)).not.toBe(deriveSeed(2, 0));
  });
});

describe("AI setup", () => {
  it("takes its lanes from the track width", () => {
    const lanes = laneOffsets(track);
    expect(lanes).toHaveLength(3);
    expect(lanes[1]).toBe(0);
    expect(lanes[0]).toBeCloseTo(-(lanes[2] ?? 0));
    expect(lanes[2]).toBeLessThan(track.halfWidth);
  });

  it("picks a preferred lane from its seed", () => {
    const preferred = (skill: AiSkill) =>
      Array.from(
        { length: 40 },
        (_, i) => createAiMemory(deriveSeed(5, i), 0, track, skill).preferredLane,
      );
    expect(new Set(preferred(AI_SKILLS.easy)).size).toBe(3);
    expect(createAiMemory(9, 0, track, AI_SKILLS.medium)).toEqual(
      createAiMemory(9, 0, track, AI_SKILLS.medium),
    );
    // Line choice: the better driver favours the inside lane (the shortest way round).
    const inside = laneOffsets(track)[0];
    const share = (skill: AiSkill) => preferred(skill).filter((l) => l === inside).length;
    expect(share(AI_SKILLS.medium)).toBeGreaterThan(share(AI_SKILLS.easy));
    expect(share({ ...AI_SKILLS.easy, insideLaneChance: 1 })).toBe(40);
  });

  it("has a skill table for Easy and Medium only, Medium the better driver", () => {
    expect(AI_DIFFICULTIES).toEqual(["easy", "medium"]);
    const { easy, medium } = AI_SKILLS;
    expect(medium.lineWander).toBeLessThan(easy.lineWander);
    expect(medium.reactionSteps).toBeLessThan(easy.reactionSteps);
    expect(medium.gripUse).toBeGreaterThan(easy.gripUse);
    expect(medium.draftUse).toBeGreaterThan(easy.draftUse);
    expect(medium.mistakesPerMinute).toBeLessThan(easy.mistakesPerMinute);
    // Never past the grip limit.
    expect(medium.gripUse).toBeLessThanOrEqual(1);
  });
});

/** A lone Medium AI car, after "go", placed in `car`. */
function aloneWith(place: (race: RaceState) => CarState): RaceState {
  let race = createRace(config, track, ["medium"]);
  for (let i = 0; i < COUNTDOWN_STEPS; i++) race = stepRace(race, [], track, params);
  const [first] = race.cars;
  if (!first) throw new Error("no car");
  return { ...race, cars: [{ ...first, car: place(race) }] };
}

function carAt(s: number, lateral: number, headingOffset: number): CarState {
  const pose = poseAt(track, s);
  const heading = pose.heading + headingOffset;
  return {
    x: pose.x + Math.sin(pose.heading) * lateral,
    y: pose.y - Math.cos(pose.heading) * lateral,
    heading,
    speed: 0,
    lateralSpeed: 0,
    vx: 0,
    vy: 0,
    yawRate: 0,
    surface: 0,
    wallContact: false,
    tyreWear: FRESH_TYRES,
    brake: 0,
    reverseHold: 0,
    wheelSlip: { front: 0, rear: 0 },
  } as CarState;
}

/** Steps until the car is on the track, pointing the right way and doing 20 m/s, s. */
function secondsToRecover(race: RaceState, limitSeconds = 20): number {
  let r = race;
  for (let i = 0; i < limitSeconds * 60; i++) {
    r = stepRace(r, [], track, params);
    const car = r.cars[0]?.car as CarState;
    const p = projectToTrack(track, car.x, car.y);
    const facing = Math.abs(
      Math.atan2(Math.sin(car.heading - p.heading), Math.cos(car.heading - p.heading)),
    );
    if (Math.abs(p.lateral) < track.halfWidth - 1 && facing < 0.3 && car.speed > 20) return i / 60;
  }
  return Number.POSITIVE_INFINITY;
}

describe("AI recovery", () => {
  it("turns round when facing the wrong way", () => {
    expect(secondsToRecover(aloneWith(() => carAt(100, 0, Math.PI)))).toBeLessThan(12);
  });
  it("comes back from the infield grass", () => {
    expect(secondsToRecover(aloneWith(() => carAt(300, -15, 0.5)))).toBeLessThan(8);
  });
  it("gets off the wall when stopped against it, nose in", () => {
    expect(secondsToRecover(aloneWith(() => carAt(900, 8, -1.2)))).toBeLessThan(12);
  });
  it("gets going again when stopped sideways in a turn", () => {
    expect(secondsToRecover(aloneWith(() => carAt(400, 2, Math.PI / 2)))).toBeLessThan(12);
  });
});
