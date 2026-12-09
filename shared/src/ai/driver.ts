/**
 * AI driver (docs/game-design/ai-opponents.md, ADR 0007). Pure and seeded: the next input
 * depends only on the arguments (the race as the AI sees it, its own memory, its skill and
 * the track). It drives with the same car and physics as the player and outputs analogue
 * input directly (no keyboard smoothing).
 *
 * Every step: steer by pure pursuit towards a point ahead on its target line; choose a
 * speed from what the car can take in the turns ahead (curvature, and the physics' own grip
 * model with banking) and
 * from the car in front; keep clear of cars alongside. Every `reactionSteps` steps (its
 * reaction delay) it decides on lanes, drafts and passes, and may start a small mistake.
 * Lanes come from the track width, so it works on any track the track system describes.
 *
 * Since prompt 09 the car can oversteer and spin. The AI brakes in a straight line and
 * never brakes or lifts harder in a turn than the rear tyres take (`plannedSpeed`,
 * `maxTurnDecel`); if it spins anyway (a mistake or contact) it brakes hard until the car
 * stops, then turns round and waits for a gap in traffic before rejoining.
 */
import {
  availableGrip,
  grassFraction,
  gripTurnSpeed,
  limitDecel,
  maxTurnDecel,
  steeringLimitSpeed,
  tractionThrottle,
} from "../car/physics.js";
import { plannedSpeed } from "../car/speed-plan.js";
import type { CarInput, CarParams, CarState } from "../car/types.js";
import {
  abs,
  atan2,
  clamp,
  cos,
  max,
  min,
  moveTowards,
  PI,
  sign,
  sin,
  sqrt,
  wrapAngle,
  wrapPositive,
} from "../math/index.js";
import type { TrackPoint } from "../race/laps.js";
import { FIXED_DT, STEPS_PER_SECOND } from "../sim/timestep.js";
import { bankingAt, curvatureAt, poseAt } from "../track/track.js";
import type { Track } from "../track/types.js";
import { Random } from "./random.js";
import type { AiSkill } from "./skill.js";

// --- Driving constants (the same for every difficulty) -----------------------------------
/** Lanes sit at -f, 0 and +f times the track's half-width. */
const LANE_FRACTION = 2 / 3;
/** How fast the AI moves its target line sideways, m/s (smooth lane changes). */
const LANE_CHANGE_RATE = 3;
/** Lateral distance kept from a car alongside, centre to centre, m. */
const SIDE_GAP = 2.7;
/** Keep the target line this far inside the track edges, m. */
const EDGE_MARGIN = 1.5;
/** Pure pursuit (same as the benchmark driver). */
const MIN_LOOKAHEAD = 12;
const LOOKAHEAD_SECONDS = 0.45;
const STEER_GAIN = 5;
/**
 * Deceleration assumed when planning the speed for a turn ahead, m/s², unless the track's
 * data says otherwise (`TrackDef.ai.planDecel`: a short oval's turns need a real brake).
 */
const PLAN_DECEL = 4;
/** How far ahead (m) and how finely the speed planner looks for turns. */
const PLAN_DISTANCE = 260;
const PLAN_STEP = 10;
/** Speed controller gains: throttle per m/s under target, brake per m/s over the margin. */
const THROTTLE_GAIN = 0.5;
const BRAKE_MARGIN = 1.5;
const BRAKE_GAIN = 0.15;
/** Cars further ahead than this are ignored, m. */
const SIGHT = 60;
/** A car within this sideways distance of my line is "in my path", m. */
const PATH_HALF_WIDTH = 2.4;
/**
 * Gap (m, rear to front) kept behind a car: in a draft on a straight, and otherwise. The
 * speed part leaves room to react to a car that lifts sharply (one that has just taken the
 * flag slows at ~20 m/s²); raised from 0.08 with the eased banking of prompt 05, which
 * changed how the pack bunches into the turns (target A3).
 */
const DRAFT_GAP = 2;
/**
 * No bump-drafting for this long after race step 0 (countdown included): while the
 * field is still bunched from the start, a touch can turn a car round (prompt 09) and
 * collect the cars behind it, so the AI keeps its following gap.
 */
const START_SETTLE_STEPS = 45 * STEPS_PER_SECOND;
const FOLLOW_GAP = 6;
const FOLLOW_GAP_PER_SPEED = 0.1;
/** Speed change per metre of gap error when following, 1/s. */
const FOLLOW_GAIN = 0.6;
/** A draft is "on offer" when a car is this close ahead on a straight, m. */
const DRAFT_SEEK = 40;
/** Pull out to pass when this close behind (m) ... */
const PASS_GAP = 10;
/** ... with at least this much straight left (m) ... */
const PASS_MIN_STRAIGHT = 80;
/** ... and give the pass up if not alongside this far before the turn, m. */
const PASS_ABORT_STRAIGHT = 40;
/** A lane is free if nobody is within this sideways distance of it ... */
const LANE_CLEAR_HALF_WIDTH = 3;
/** ... from this far behind to this far ahead, m. */
const LANE_CLEAR_BEHIND = 8;
const LANE_CLEAR_AHEAD = 30;
/** Speed above which an AI starts using its preferred lane after the start, m/s. */
const SETTLED_SPEED = 35;
/**
 * A car ahead slower than this (stopped after a spin, or never started) is an obstacle:
 * the AI steers into a lane clear of it and creeps past at `CREEP_SPEED`, m/s, instead of
 * following it to a standstill (a stopped car cannot steer round anything).
 */
const OBSTACLE_SPEED = 3;
const CREEP_SPEED = 6;
/** Mistakes. */
const LATE_LIFT_GRIP_BONUS = 0.035;
const WIDE_OFFSET = 1.5;
const MISTAKE_SECONDS = { lateLift: 2, wide: 2.5, noDraft: 5 } as const;
/** Recovery: facing more than this away from the track direction counts as wrong way. */
const WRONG_WAY_ANGLE = (100 * PI) / 180;
const WRONG_WAY_THROTTLE = 0.5;
/** Turning round from (nearly) stopped, the AI uses more throttle (grass slows it). */
const TURN_ROUND_THROTTLE = 1;
const TURN_ROUND_SPEED = 6;
/** Share of `maxTurnDecel` the AI uses when braking or lifting in a turn. */
const TURN_DECEL_MARGIN = 0.8;
/** Share of the rear grip the AI lets the drive force use at low speed (`tractionThrottle`). */
const TRACTION_MARGIN = 0.8;
/**
 * Traction control by feel: while the car runs straight (slip angle under this) the AI may
 * use more throttle than `tractionThrottle` allows, fading to that limit as the slip grows.
 * Without it a car on the grass, where the rear grip is barely above the grass drag, could
 * not pull away. The slip is measured against at least `TRACTION_SLIP_SPEED`, so the
 * small sideways creep of a nearly stopped car does not count as a slide.
 */
const TRACTION_SLIP = (8 * PI) / 180;
const TRACTION_SLIP_SPEED = 10;
/**
 * A slide wider than this (nose against the direction of travel) is a spin: the AI brakes
 * hard ("both feet in") until the car is slow, then recovers. Smaller slides it catches by
 * steering (pure pursuit plus the car's caster).
 */
const SPIN_SLIP = (35 * PI) / 180;
const SPIN_END_SPEED = 4;
/** Before rejoining from (nearly) stopped, wait while a car is this close behind, m ... */
const REJOIN_CLEAR_BEHIND = 60;
/** ... and coming faster than this, m/s. */
const REJOIN_TRAFFIC_SPEED = 15;
/** Nearly stopped for this long (steps) while racing = stuck: reverse for a moment. */
const STUCK_SPEED = 2;
const STUCK_STEPS = 90;
const REVERSE_STEPS = 50;

export type AiMode = "follow" | "draft" | "pass";
export type AiMistake = "none" | "lateLift" | "wide" | "noDraft";

export interface AiMemory {
  /** Random-generator state (see ./random.ts). */
  readonly rng: number;
  /** Lateral offset of the lane this AI likes to drive in. */
  readonly preferredLane: number;
  /** Lateral offset it is heading for (lane, draft line or passing lane). */
  readonly plan: number;
  /** Current, smoothed lateral target. */
  readonly target: number;
  /** Wander around the line (line accuracy) and where it is drifting to. */
  readonly wander: number;
  readonly wanderGoal: number;
  readonly mode: AiMode;
  /** Car being passed (index), or -1. */
  readonly passTarget: number;
  readonly nextDecision: number;
  readonly mistake: AiMistake;
  readonly mistakeUntil: number;
  readonly slowSteps: number;
  readonly reverseUntil: number;
}

/** What the AI sees of one car. */
export interface AiCarView {
  readonly car: CarState;
  readonly point: TrackPoint;
}

export function laneOffsets(track: Track): readonly number[] {
  const f = track.halfWidth * LANE_FRACTION;
  return [-f, 0, f];
}

export function createAiMemory(
  seed: number,
  startLateral: number,
  track: Track,
  skill: AiSkill,
): AiMemory {
  const rng = new Random(seed);
  const lanes = laneOffsets(track);
  const anyLane = lanes[rng.int(lanes.length)] ?? 0;
  const preferredLane = rng.chance(skill.insideLaneChance) ? (lanes[0] ?? 0) : anyLane;
  return {
    rng: rng.state,
    preferredLane,
    plan: startLateral,
    target: startLateral,
    wander: 0,
    wanderGoal: 0,
    mode: "follow",
    passTarget: -1,
    nextDecision: 0,
    mistake: "none",
    mistakeUntil: 0,
    slowSteps: 0,
    reverseUntil: 0,
  };
}

function wrapSigned(value: number, length: number): number {
  return wrapPositive(value + length / 2, length) - length / 2;
}

/**
 * Distance (m) to the next turn ahead; 0 if already in one. A bend gentler than the
 * track's `ai.straightCurvature` (a tri-oval kink taken flat out) counts as straight.
 */
function straightLeft(track: Track, s: number): number {
  const straight = track.def.ai?.straightCurvature ?? 0;
  for (let d = 0; d <= PLAN_DISTANCE * 2; d += PLAN_STEP) {
    if (abs(curvatureAt(track, s + d)) > straight) return d;
  }
  return PLAN_DISTANCE * 2;
}

/**
 * Fastest speed (m/s) the AI will take at track distance s on lateral line `lat`: the
 * speed at which the grip the physics gives (`availableGrip`, banking included) exactly
 * holds that line's curvature, or the speed at which full steering lock still turns that
 * tight (`steeringLimitSpeed`, which binds only on tight turns such as a short oval's),
 * whichever is lower, times `use`. Works on spirals too (their curvature is smaller, so
 * the speed is higher).
 */
function cornerSpeed(track: Track, params: CarParams, s: number, lat: number, use: number) {
  const k = curvatureAt(track, s);
  if (k === 0) return Number.POSITIVE_INFINITY;
  const radius = max(1, 1 / abs(k) + sign(k) * lat);
  // Banking helps only when turning towards the low side (left turns, as in the physics).
  const grip = availableGrip(params, bankingAt(track, s), k > 0 ? 1 : 0, 0);
  return min(gripTurnSpeed(params, grip, radius), steeringLimitSpeed(params, radius)) * use;
}

interface Ahead {
  readonly index: number;
  /** Rear-to-front gap, m. */
  readonly gap: number;
  readonly view: AiCarView;
}

/**
 * One AI decision and input for car `self`. `step` is the race step being computed.
 * Returns the input and the AI's new memory.
 */
export function aiStep(
  self: number,
  cars: readonly AiCarView[],
  memory: AiMemory,
  skill: AiSkill,
  track: Track,
  params: CarParams,
  step: number,
): { readonly input: CarInput; readonly memory: AiMemory } {
  const me = cars[self] as AiCarView;
  const { car, point } = me;
  const rng = new Random(memory.rng);
  const length = 2 * params.halfLength;
  const speed = car.speed;
  const edge = track.halfWidth - EDGE_MARGIN;
  const lanes = laneOffsets(track);
  const straight = straightLeft(track, point.s);

  // --- What is around ---------------------------------------------------------------------
  let ahead: Ahead | undefined;
  let minLat = -edge;
  let maxLat = edge;
  const rel = cars.map((c) => wrapSigned(c.point.s - point.s, track.length));
  for (let j = 0; j < cars.length; j++) {
    if (j === self) continue;
    const other = cars[j] as AiCarView;
    const ds = rel[j] ?? 0;
    const lat = other.point.lateral;
    if (abs(ds) < length + 1.5 && abs(lat - point.lateral) < SIDE_GAP + 1.5) {
      // Alongside: never steer into it; leave room.
      if (lat > point.lateral) maxLat = min(maxLat, lat - SIDE_GAP);
      else minLat = max(minLat, lat + SIDE_GAP);
    }
    if (ds > 0 && ds < SIGHT && abs(lat - memory.target) < PATH_HALF_WIDTH * 2.5) {
      const gap = ds - length;
      if (ahead === undefined || gap < ahead.gap) ahead = { index: j, gap, view: other };
    }
  }
  const laneFree = (lane: number, ignore: number) =>
    cars.every((c, j) => {
      if (j === self || j === ignore) return true;
      const ds = rel[j] ?? 0;
      return (
        abs(c.point.lateral - lane) >= LANE_CLEAR_HALF_WIDTH ||
        ds < -LANE_CLEAR_BEHIND ||
        ds > LANE_CLEAR_AHEAD
      );
    });

  // --- Decisions (every reactionSteps) ------------------------------------------------------
  let {
    preferredLane,
    plan,
    mode,
    passTarget,
    nextDecision,
    mistake,
    mistakeUntil,
    wanderGoal,
    slowSteps,
    reverseUntil,
  } = memory;
  if (mistake !== "none" && step >= mistakeUntil) mistake = "none";
  if (step >= nextDecision) {
    nextDecision = step + skill.reactionSteps;
    wanderGoal = rng.range(-1, 1) * skill.lineWander;
    if (
      mistake === "none" &&
      rng.chance((skill.mistakesPerMinute * skill.reactionSteps) / (60 * STEPS_PER_SECOND))
    ) {
      const kinds = ["lateLift", "wide", "noDraft"] as const;
      mistake = kinds[rng.int(kinds.length)] ?? "none";
      mistakeUntil = step + (mistake === "none" ? 0 : MISTAKE_SECONDS[mistake] * STEPS_PER_SECOND);
    }

    const target = passTarget >= 0 ? cars[passTarget] : undefined;
    if (mode === "pass" && target !== undefined) {
      const dsT = rel[passTarget] ?? 0;
      if (dsT < -length) {
        // Pass done: stay in the new lane for now.
        mode = "follow";
        passTarget = -1;
        preferredLane = nearestLane(lanes, plan);
      } else if ((straight < PASS_ABORT_STRAIGHT && dsT > 0) || !laneFree(plan, passTarget)) {
        // It is not going to work: tuck back in behind.
        mode = "follow";
        passTarget = -1;
        plan = target.point.lateral;
      }
    } else if (straight > 0 && ahead !== undefined && ahead.gap < DRAFT_SEEK) {
      const closing = speed - ahead.view.car.speed;
      const wantsDraft = mistake !== "noDraft" && (mode === "draft" || rng.chance(skill.draftUse));
      if (wantsDraft) {
        mode = "draft";
        plan = ahead.view.point.lateral;
      }
      const hasRun = mode === "draft" || closing > 0.5;
      if (hasRun && ahead.gap < PASS_GAP && straight > PASS_MIN_STRAIGHT) {
        const options = lanes
          .filter((lane) => abs(lane - ahead.view.point.lateral) > LANE_CLEAR_HALF_WIDTH)
          .filter((lane) => laneFree(lane, ahead.index))
          .sort((a, b) => abs(a - point.lateral) - abs(b - point.lateral));
        const lane = options[0];
        if (lane !== undefined) {
          mode = "pass";
          passTarget = ahead.index;
          plan = lane;
        }
      }
    } else if (straight > 0) {
      mode = "follow";
      passTarget = -1;
      if (speed > SETTLED_SPEED && laneFree(preferredLane, -1)) plan = preferredLane;
    }
  }

  // A stopped car in the way: pick the nearest lane clear of it, now (not at the next
  // decision), and creep past.
  const obstacle =
    ahead !== undefined && abs(ahead.view.car.speed) < OBSTACLE_SPEED ? ahead : undefined;
  if (obstacle !== undefined) {
    const lane = lanes
      .filter((l) => abs(l - obstacle.view.point.lateral) > LANE_CLEAR_HALF_WIDTH)
      .sort((a, b) => abs(a - point.lateral) - abs(b - point.lateral))[0];
    if (lane !== undefined) {
      plan = lane;
      mode = "follow";
      passTarget = -1;
    }
  }

  // --- Line -----------------------------------------------------------------------------------
  const wander = moveTowards(memory.wander, wanderGoal, skill.lineWander * FIXED_DT);
  const inTurn = curvatureAt(track, point.s) !== 0;
  const wide = mistake === "wide" && inTurn ? WIDE_OFFSET : 0;
  let target = moveTowards(memory.target, clamp(plan, -edge, edge), LANE_CHANGE_RATE * FIXED_DT);
  const line =
    minLat <= maxLat ? clamp(target + wander + wide, minLat, maxLat) : (minLat + maxLat) / 2;
  if (minLat <= maxLat) target = clamp(target, minLat, maxLat);

  // --- Speed ----------------------------------------------------------------------------------
  const use = skill.gripUse + (mistake === "lateLift" ? LATE_LIFT_GRIP_BONUS : 0);
  const planDecel = track.def.ai?.planDecel ?? PLAN_DECEL;
  const turnCap = skill.turnSpeedShare * params.topSpeed;
  let desired = plannedSpeed(
    params,
    (d) => {
      const v = cornerSpeed(track, params, point.s + d, line, 1);
      // A driver short of commitment lifts in every turn, even one it could take flat out.
      return skill.turnSpeedShare < 1 && v !== Number.POSITIVE_INFINITY ? min(v, turnCap / use) : v;
    },
    use,
    planDecel,
    TURN_DECEL_MARGIN,
    PLAN_DISTANCE,
    PLAN_STEP,
  );
  const aheadLat = ahead?.view.point.lateral ?? 0;
  // In its path: near the line it drives or where it is; once up to speed, also a car in
  // the lane it is heading for (prompt 09: moving over into a slowing car's lane in a turn
  // caused contact spins). Not while passing: the passing lane was picked clear.
  const inPath =
    abs(aheadLat - line) < PATH_HALF_WIDTH ||
    abs(aheadLat - point.lateral) < PATH_HALF_WIDTH ||
    (mode !== "pass" && speed > SETTLED_SPEED && abs(aheadLat - plan) < PATH_HALF_WIDTH);
  if (ahead !== undefined && inPath) {
    const bumpDraft = straight > 0 && mode !== "follow" && step >= START_SETTLE_STEPS;
    const keep = bumpDraft ? DRAFT_GAP : FOLLOW_GAP + FOLLOW_GAP_PER_SPEED * speed;
    const follow = ahead.view.car.speed + (ahead.gap - keep) * FOLLOW_GAIN;
    desired = min(desired, obstacle !== undefined ? max(follow, CREEP_SPEED) : follow);
  }

  // --- Recovery -------------------------------------------------------------------------------
  const trackHeading = poseAt(track, point.s).heading;
  const facing = wrapAngle(trackHeading - car.heading);
  slowSteps = abs(speed) < STUCK_SPEED ? slowSteps + 1 : 0;
  if (slowSteps > STUCK_STEPS) {
    reverseUntil = step + REVERSE_STEPS;
    slowSteps = 0;
  }

  const slip = atan2(car.lateralSpeed, abs(speed));
  const moving = sqrt(speed * speed + car.lateralSpeed * car.lateralSpeed);
  const spinning = abs(slip) > SPIN_SLIP && moving > SPIN_END_SPEED;
  // Nearly stopped (after a spin, or stuck): rejoin only when no car is coming up behind.
  const trafficBehind =
    moving < TURN_ROUND_SPEED &&
    cars.some((c, j) => {
      if (j === self) return false;
      const ds = rel[j] ?? 0;
      return ds < 0 && ds > -REJOIN_CLEAR_BEHIND && c.car.speed > REJOIN_TRAFFIC_SPEED;
    });

  // Never more throttle than the rear tyres put down (power oversteer at low speed).
  const surfaceGrip = availableGrip(
    params,
    bankingAt(track, point.s),
    car.yawRate > 0 ? 1 : 0,
    grassFraction(point.lateral, track, params),
    speed,
  );
  const lateralShare = abs(car.yawRate * speed) / surfaceGrip;
  const slipFeel = abs(atan2(car.lateralSpeed, max(abs(speed), TRACTION_SLIP_SPEED)));
  const maxThrottle = max(
    tractionThrottle(params, speed, surfaceGrip, lateralShare, TRACTION_MARGIN),
    min(1, 1 - slipFeel / TRACTION_SLIP),
  );

  let input: CarInput;
  if (spinning) {
    // Both feet in: brake until the car is slow, steering into the slide.
    input = { steer: clamp(sign(slip) * sign(speed), -1, 1), throttle: 0, brake: 1 };
  } else if (trafficBehind && (abs(facing) > WRONG_WAY_ANGLE || slowSteps > 0)) {
    // Stay put (brake held at a standstill would reverse, so just no throttle) until clear.
    input = { steer: 0, throttle: 0, brake: abs(speed) > NO_BRAKE_SPEED ? 1 : 0 };
  } else if (step < reverseUntil) {
    // Back out: reversing flips the steering, so steer away from the track direction.
    input = { steer: facing > 0 ? 1 : -1, throttle: 0, brake: 1 };
  } else if (abs(facing) > WRONG_WAY_ANGLE) {
    const throttle = abs(speed) < TURN_ROUND_SPEED ? TURN_ROUND_THROTTLE : WRONG_WAY_THROTTLE;
    input = { steer: facing > 0 ? -1 : 1, throttle: min(throttle, maxThrottle), brake: 0 };
  } else {
    // Within the limit: never brake or lift harder in a turn than the rear tyres take.
    const maxDecel = maxTurnDecel(params, lateralShare) * TURN_DECEL_MARGIN;
    const pedals = limitDecel(params, speed, speedControl(speed, desired), maxDecel);
    input = {
      steer: pursuitSteer(car, point, line, track),
      throttle: min(pedals.throttle, maxThrottle),
      brake: pedals.brake,
    };
  }

  return {
    input,
    memory: {
      rng: rng.state,
      preferredLane,
      plan,
      target,
      wander,
      wanderGoal,
      mode,
      passTarget,
      nextDecision,
      mistake,
      mistakeUntil,
      slowSteps,
      reverseUntil,
    },
  };
}

function nearestLane(lanes: readonly number[], lateral: number): number {
  let best = lanes[0] ?? 0;
  for (const lane of lanes) if (abs(lane - lateral) < abs(best - lateral)) best = lane;
  return best;
}

function pursuitSteer(car: CarState, point: TrackPoint, lateral: number, track: Track): number {
  const lookahead = max(MIN_LOOKAHEAD, abs(car.speed) * LOOKAHEAD_SECONDS);
  const ahead = poseAt(track, point.s + lookahead);
  const tx = ahead.x + sin(ahead.heading) * lateral;
  const ty = ahead.y - cos(ahead.heading) * lateral;
  const error = wrapAngle(atan2(ty - car.y, tx - car.x) - car.heading);
  return clamp(-STEER_GAIN * error, -1, 1);
}

/** Below this speed the AI never brakes (braking when stopped would reverse), m/s. */
const NO_BRAKE_SPEED = 1;

function speedControl(speed: number, desired: number): { throttle: number; brake: number } {
  const want = max(0, desired);
  return {
    throttle: clamp(1 + (want - speed) * THROTTLE_GAIN, 0, 1),
    brake: speed < NO_BRAKE_SPEED ? 0 : clamp((speed - want - BRAKE_MARGIN) * BRAKE_GAIN, 0, 1),
  };
}
