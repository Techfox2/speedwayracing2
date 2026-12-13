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
 * On a road course (`TrackDef.road`, prompt 14) it drives relative to the track's racing
 * line (./racing-line.ts): every lateral offset it reasons with (its lanes, its plan, the
 * cars around it) is measured from that line instead of the centreline, its corner speeds
 * come from the line's curvature, and it plans its braking with a share of what its class
 * allows that depends on its difficulty (`AiSkill.roadBrakeShare`). It keeps a longer gap
 * on the approach to a turn, starts a pass only with room to finish it before the braking
 * zone, calls off one not half done by then, and makes no passes in a turn: the lines of
 * cars side by side meet at the apex. On the ovals nothing changes.
 *
 * Road-course racecraft (prompt 15): close behind a car on the approach to a slow corner,
 * with too little straight left for a pass, it may pull alongside to out-brake it, on the
 * inside if there is room there at the turn (the racing line often runs along the inside
 * before a turn), else on the outside. Alongside on the inside by the braking zone, it is
 * committed: it goes on into the turn and brakes a little later than usual, within its own
 * grip (`AiSkill.lateBrake`); the car it passes leaves it room like any car alongside. On the
 * outside it must be done before the turn, as before. A car with an attacker close behind on
 * the approach covers the inside once (`AiSkill.defend`), never weaving, and through a turn
 * onto a long straight a follower leaves a little more room, for a run out of it
 * (`AiSkill.exitPass`).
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
  groundUnder,
  limitDecel,
  maxTurnDecel,
  steeringLimitSpeed,
  tractionThrottle,
} from "../car/physics.js";
import { plannedSpeed } from "../car/speed-plan.js";
import { type CarInput, type CarParams, type CarState, Surface } from "../car/types.js";
import { carWearGrip } from "../car/tyres.js";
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
import type { PitPhase } from "../race/pit.js";
import { FIXED_DT, STEPS_PER_SECOND } from "../sim/timestep.js";
import { halfWidthAt } from "../track/road.js";
import { bankingAt, curvatureAt, poseAt } from "../track/track.js";
import type { Track } from "../track/types.js";
import { pitApproachLateral, pitApproachSpeed, pitDriveInput, usesPitPlan } from "./pit-driver.js";
import { lineCornerSpeed, lineLateral, lineOffsetAt } from "./racing-line.js";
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
/** Finer plan steps on a road course, whose turns tighten within a few metres. */
const ROAD_PLAN_STEP = 4;
/** Speed controller gains: throttle per m/s under target, brake per m/s over the margin. */
const THROTTLE_GAIN = 0.5;
const BRAKE_MARGIN = 1.5;
const BRAKE_GAIN = 0.15;
/**
 * Road courses: their braking zones are short and steep, and the oval's soft brake lags its
 * plan by several m/s, arriving at the corner too fast (prompt 14). A firm brake keeps to it.
 */
const ROAD_BRAKE_MARGIN = 0.3;
const ROAD_BRAKE_GAIN = 1;
/** Throttle gain on a road course: off the throttle by the time the brakes come on. */
const ROAD_THROTTLE_GAIN = 2;
/**
 * Share of `maxTurnDecel` the road-course plan counts on where the line already turns:
 * less than the share the pedals may use, so the braking is done before the turn tightens.
 */
const ROAD_TURN_DECEL_MARGIN = 0.55;
/**
 * Most of its grip a driver uses on a road course. Road turns change radius and the car is
 * rarely exactly on its line, so a driver at the full oval share runs out of grip at full lock
 * mid-turn and spins on the throttle; this keeps a margin (Easy stays below it).
 */
export const ROAD_GRIP_USE_CAP = 0.93;
/**
 * Road courses (prompt 14): within this distance of a turn (or in one) plus the distance
 * braking for it takes, m, a car ahead is in the path within `ROAD_PATH_HALF_WIDTH` of the
 * line, and there is no bump-drafting: the following gap grows by `ROAD_FOLLOW_GAP_PER_SPEED` s.
 */
const ROAD_TURN_REACH = 120;
const ROAD_PATH_HALF_WIDTH = 3.6;
const ROAD_FOLLOW_GAP_PER_SPEED = 0.1;
/**
 * Road courses: a pass is started only with at least this much straight left, m, and one
 * not at least half done (the passer's centre past the other car's) within
 * `ROAD_PASS_ABORT_REACH` of the turn is called off. The lines meet at the apex, so two cars
 * side by side into a road-course turn touch (prompt 14, A3).
 */
const ROAD_PASS_MIN_STRAIGHT = 180;
const ROAD_PASS_ABORT_REACH = 120;
/**
 * Road-course racecraft (prompt 15). A corner is "slow" (worth out-braking someone into)
 * where the slowest point of its first `CORNER_LOOK` m is under `SLOW_CORNER_SHARE` of the
 * approach speed. A braking-zone pass starts from at most `BRAKING_PASS_GAP` m behind,
 * within `BRAKING_PASS_REACH` m of its normal braking point, on a line `BRAKING_PASS_OFFSET`
 * m to one side of the other car. Alongside means its nose at most `BRAKING_PASS_OVERLAP`
 * m behind the other car's tail. Out-braking, it plans with at most
 * `BRAKING_PASS_MAX_SHARE` of the car's braking.
 */
const SLOW_CORNER_SHARE = 0.8;
const CORNER_LOOK = 80;
const BRAKING_PASS_GAP = 10;
const BRAKING_PASS_REACH = 250;
const BRAKING_PASS_OFFSET = SIDE_GAP + 1.2;
const BRAKING_PASS_OVERLAP = 1;
const BRAKING_PASS_MAX_SHARE = 0.88;
/**
 * Pressing (prompt 16, open question #55): a road-course driver whose following has held it
 * more than `HELD_MARGIN` m/s under the speed it wanted for `PRESSING_STEPS` steps (the
 * count falls `HELD_DECAY` per step while it is free, and stops at `HELD_MAX_STEPS`) is
 * faster than the car ahead. It then keeps no extra gap into the braking zones, and tries
 * to out-brake it from up to `PRESSING_PASS_GAP` m behind, with at least
 * `PRESSING_PASS_CHANCE` at each decision, keeps a full exit run onto a long straight, and
 * calls off a pass later (`PRESSING_ABORT_REACH`). Its grip and braking stay its own.
 */
const HELD_MARGIN = 1;
const PRESSING_STEPS = 4 * STEPS_PER_SECOND;
const HELD_DECAY = 2;
const HELD_MAX_STEPS = 10 * STEPS_PER_SECOND;
const PRESSING_PASS_GAP = 18;
const PRESSING_PASS_CHANCE = 0.5;
/** Pressing, it calls off a pass not half done only this close to the turn, m, and takes a full exit run. */
const PRESSING_ABORT_REACH = 70;
/**
 * Light defending: an attacker within `DEFEND_GAP` m behind, at most `DEFEND_SLOWER` m/s
 * slower, makes it cover the inside by `DEFEND_STEP` m, once per approach, and only after
 * the start (`START_SETTLE_STEPS`): on lap 1 it kept the pack from sorting itself out.
 */
const DEFEND_GAP = 10;
const DEFEND_SLOWER = 2;
const DEFEND_STEP = 2;
/**
 * Exit run: through a turn onto a straight of at least `EXIT_STRAIGHT` m, a follower keeps
 * `EXIT_RUN_GAP_PER_SPEED` × `AiSkill.exitPass` s more gap per m/s.
 */
const EXIT_STRAIGHT = 300;
const EXIT_RUN_GAP_PER_SPEED = 0.12;
/** Road courses: it sees a car ahead as far away as braking at this share takes from its speed. */
const ROAD_SIGHT_BRAKE_SHARE = 0.5;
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
/**
 * Pull out to pass when this close behind (m), plus `PASS_GAP_PER_CLOSING` m per m/s of
 * closing speed up to `PASS_GAP_MAX` (a good run off the turn starts the pass earlier,
 * prompt 12) ...
 */
const PASS_GAP = 10;
const PASS_GAP_PER_CLOSING = 4;
const PASS_GAP_MAX = 22;
/**
 * ... with at least this much straight left (m), or this many seconds of it at the
 * current speed if that is less (a short oval's straights are short) ...
 */
const PASS_MIN_STRAIGHT = 80;
const PASS_MIN_STRAIGHT_SECONDS = 1.1;
/**
 * ... and give the pass up if still behind this far before the turn, m, unless it is
 * nearly alongside or committed and drawing alongside soon (`PASS_COMMIT_*`): then it goes
 * side by side through the turn in its lane (prompt 12: more overtakes).
 */
const PASS_ABORT_STRAIGHT = 40;
/**
 * In a turn, pull out alongside when no more than this far (m) beyond the following gap
 * behind and closing faster than this (m/s): a better line or run through the turn
 * (prompt 12).
 */
const TURN_PASS_GAP = 3;
const TURN_PASS_CLOSING = 0.5;
/**
 * Near the turn, a pass still behind goes on if at its closing speed it draws alongside
 * within this many seconds of the turn entry (prompt 12: commit to passes).
 */
const PASS_COMMIT_SECONDS = 1;
/** ... or if it is no more than this far behind (m, rear to front): it goes in alongside. */
const PASS_COMMIT_GAP = 3;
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
/** A stopped car in its lane is seen this far ahead, m, to change lanes in time. */
const OBSTACLE_SIGHT = 200;
/** Mistakes. */
const LATE_LIFT_GRIP_BONUS = 0.035;
const WIDE_OFFSET = 1.5;
/** A wide line stays this far inside the line's edge (`EDGE_MARGIN` from the track's), m. */
const WIDE_WALL_ROOM = 1;
const MISTAKE_SECONDS = { lateLift: 2, wide: 2.5, noDraft: 5 } as const;
/** Recovery: facing more than this away from the track direction counts as wrong way. */
const WRONG_WAY_ANGLE = (100 * PI) / 180;
/** Facing further round than this near an edge, it turns round away from the edge. */
const REVERSED_ANGLE = (150 * PI) / 180;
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
  /** Committed to the pass under way (`AiSkill.passCommit`, prompt 12). */
  readonly committed: boolean;
  /** Road courses: it has already covered the inside on this approach (prompt 15). */
  readonly defended: boolean;
  /**
   * This driver's own pace, between −`AiSkill.paceSpread` (on a road course
   * `roadPaceSpread`) and 0, rolled from its seed:
   * Easy drivers are not clones (prompt 12: an Easy field ran as a train nobody could
   * pass). Lowers its grip use and its turn commitment by that share; never raises them.
   */
  readonly pace: number;
  readonly nextDecision: number;
  readonly mistake: AiMistake;
  readonly mistakeUntil: number;
  readonly slowSteps: number;
  /**
   * Road courses (prompt 16, open question #55): how long it has been held up by the car
   * ahead, in steps (up while following slows it, down while not). A driver held up long
   * enough presses: closer into the braking zones and ready to out-brake from further back.
   */
  readonly heldSteps: number;
  readonly reverseUntil: number;
}

/** What the AI sees of one car. */
export interface AiCarView {
  readonly car: CarState;
  readonly point: TrackPoint;
  /** Its pit phase (../race/pit.ts), for the drivers in the pit lane; "out" if not given. */
  readonly pitPhase?: PitPhase;
}

export function laneOffsets(track: Track): readonly number[] {
  const f = track.halfWidth * LANE_FRACTION;
  return [-f, 0, f];
}

/** Lateral offset (m) measured from the racing line on a road course, else unchanged. */
function fromLine(track: Track, s: number, lateral: number): number {
  return track.def.road ? lateral - lineOffsetAt(track, s) : lateral;
}

export function createAiMemory(
  seed: number,
  startLateral: number,
  track: Track,
  skill: AiSkill,
  startS = 0,
  paceSeed?: number,
): AiMemory {
  const rng = new Random(seed);
  const lanes = laneOffsets(track);
  const anyLane = lanes[rng.int(lanes.length)] ?? 0;
  const inside = rng.chance(skill.insideLaneChance);
  // On a road course every driver prefers the racing line (lane 0 relative to it).
  const preferredLane = track.def.road ? 0 : inside ? (lanes[0] ?? 0) : anyLane;
  // The pace is drawn from the race's stream either way (so a race without pace seeds is
  // unchanged); a driver with its own pace seed (a championship driver, prompt 16) keeps the
  // pace that seed gives in every race.
  const rolled = rng.range(0, 1);
  const share = paceSeed === undefined ? rolled : new Random(paceSeed).range(0, 1);
  const pace = -share * (track.def.road ? skill.roadPaceSpread : skill.paceSpread);
  const start = fromLine(track, startS, startLateral);
  return {
    rng: rng.state,
    preferredLane,
    plan: start,
    target: start,
    wander: 0,
    wanderGoal: 0,
    mode: "follow",
    passTarget: -1,
    committed: false,
    defended: false,
    pace,
    nextDecision: 0,
    mistake: "none",
    mistakeUntil: 0,
    slowSteps: 0,
    heldSteps: 0,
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
 * the speed is higher). `wear` is the share of their grip the car's tyres still have
 * (`carWearGrip`, prompt 12), so the AI drives within the limit on worn tyres.
 */
function cornerSpeed(
  track: Track,
  params: CarParams,
  s: number,
  lat: number,
  use: number,
  wear: number,
) {
  if (track.def.road) return lineCornerSpeed(track, params, s, lat, use, wear);
  const k = curvatureAt(track, s);
  if (k === 0) return Number.POSITIVE_INFINITY;
  const radius = max(1, 1 / abs(k) + sign(k) * lat);
  // Banking helps only when turning towards the low side (left turns, as in the physics).
  const grip = availableGrip(params, bankingAt(track, s), k > 0 ? 1 : 0, 0) * wear;
  return min(gripTurnSpeed(params, grip, radius), steeringLimitSpeed(params, radius)) * use;
}

/** The cars as the AI reasons about them: on a road course, laterals from the racing line. */
function relativeViews(cars: readonly AiCarView[], track: Track): readonly AiCarView[] {
  if (!track.def.road) return cars;
  return cars.map((c) => ({
    car: c.car,
    point: { s: c.point.s, lateral: fromLine(track, c.point.s, c.point.lateral) },
  }));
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
  allCars: readonly AiCarView[],
  memory: AiMemory,
  skill: AiSkill,
  track: Track,
  params: CarParams,
  step: number,
  pit?: AiPitOrder,
): { readonly input: CarInput; readonly memory: AiMemory } {
  const road = track.def.road !== undefined;
  const absolutePoint = (allCars[self] as AiCarView).point;
  // In the pit lane, or on the way in (prompt 15): the pit-lane plan (./pit-driver.ts).
  if (pit !== undefined && usesPitPlan(track, absolutePoint, pit.phase, pit.wanted)) {
    const rel = fromLine(track, absolutePoint.s, absolutePoint.lateral);
    return {
      input: pitDriveInput(track, params, self, allCars, pit.phase),
      memory: { ...memory, plan: rel, target: rel, mode: "follow", passTarget: -1 },
    };
  }
  // From here on, laterals are from the racing line on a road course (`relativeViews`).
  const cars = relativeViews(allCars, track);
  const me = cars[self] as AiCarView;
  const { car, point } = me;
  const rng = new Random(memory.rng);
  const length = 2 * params.halfLength;
  const speed = car.speed;
  const edge = track.halfWidth - EDGE_MARGIN;
  // The edges of where it may drive: ±edge on an oval; on a road course the track's own
  // width here, from the racing line.
  const lineHere = road ? lineOffsetAt(track, point.s) : 0;
  const halfHere = road ? halfWidthAt(track, point.s) - EDGE_MARGIN : edge;
  const minEdge = road ? -halfHere - lineHere : -edge;
  const maxEdge = road ? halfHere - lineHere : edge;
  const lanes = laneOffsets(track);
  const straight = straightLeft(track, point.s);

  // --- What is around ---------------------------------------------------------------------
  // The car ahead it reacts to: on an oval the nearest within a wide band of its target
  // line; on a road course (prompt 14) the nearest in its path, where it is or where it is
  // heading (a nearer car in the next lane hid one in its own, and at road-course speeds it
  // looks as far ahead as it takes to brake).
  const sight = road
    ? max(SIGHT, (speed * speed) / (2 * params.braking * ROAD_SIGHT_BRAKE_SHARE))
    : SIGHT;
  const aheadBand = (lat: number) =>
    road
      ? abs(lat - memory.target) < ROAD_PATH_HALF_WIDTH ||
        abs(lat - point.lateral) < ROAD_PATH_HALF_WIDTH
      : abs(lat - memory.target) < PATH_HALF_WIDTH * 2.5;
  let ahead: Ahead | undefined;
  /** At racing speed, the nearest stopped car in its lane, further than `ahead` looks. */
  let stopped: Ahead | undefined;
  let minLat = minEdge;
  let maxLat = maxEdge;
  const rel = cars.map((c) => wrapSigned(c.point.s - point.s, track.length));
  for (let j = 0; j < cars.length; j++) {
    if (j === self) continue;
    const other = cars[j] as AiCarView;
    const ds = rel[j] ?? 0;
    const lat = other.point.lateral;
    // A stopped car mostly ahead is an obstacle to steer round (below), not a car alongside
    // to leave room for: boxing itself in against it, an AI could be stuck for good.
    const stoppedAhead = abs(other.car.speed) < OBSTACLE_SPEED && ds > params.halfLength;
    if (!stoppedAhead && abs(ds) < length + 1.5 && abs(lat - point.lateral) < SIDE_GAP + 1.5) {
      // Alongside: never steer into it; leave room.
      if (lat > point.lateral) maxLat = min(maxLat, lat - SIDE_GAP);
      else minLat = max(minLat, lat + SIDE_GAP);
    }
    if (ds > 0 && ds < sight && aheadBand(lat)) {
      const gap = ds - length;
      if (ahead === undefined || gap < ahead.gap) ahead = { index: j, gap, view: other };
    }
    if (
      speed > SETTLED_SPEED &&
      abs(other.car.speed) < OBSTACLE_SPEED &&
      ds > 0 &&
      ds < OBSTACLE_SIGHT &&
      abs(lat - memory.target) < LANE_CLEAR_HALF_WIDTH &&
      (stopped === undefined || ds < (rel[stopped.index] ?? 0))
    ) {
      stopped = { index: j, gap: ds - length, view: other };
    }
  }
  const laneFree = (lane: number, ignore: number, behind = LANE_CLEAR_BEHIND) =>
    cars.every((c, j) => {
      if (j === self || j === ignore) return true;
      const ds = rel[j] ?? 0;
      return (
        abs(c.point.lateral - lane) >= LANE_CLEAR_HALF_WIDTH ||
        ds < -behind ||
        ds > LANE_CLEAR_AHEAD
      );
    });

  // Road-course racecraft (prompt 15). The side of the next turn, and whether this car is
  // on its inside of a car at `otherLat`.
  const turnSideAhead = sign(curvatureAt(track, point.s + straight));
  const insideOf = (otherLat: number) => turnSideAhead * (point.lateral - otherLat) < -1;
  const roadDecel = params.braking * skill.roadBrakeShare * (1 + memory.pace);
  const wear = carWearGrip(params, car.tyreWear);
  // Metres to its normal braking point for the next turn on line `lat` (negative: past
  // it), if that turn is slow; undefined if not, or in a turn.
  const brakingPoint = (lat: number) => {
    if (!road || straight <= 0) return undefined;
    const v = cornerMin(track, params, point.s + straight, lat, skill.gripUse, wear);
    if (v > speed * SLOW_CORNER_SHARE) return undefined;
    return straight - (speed * speed - v * v) / (2 * roadDecel);
  };
  // Where to out-brake a car at `otherLat`: beside it, inside first, on a line that fits the
  // track both here and where the turn starts (laterals are from a line that sweeps across
  // the road, so a lane picked here can be off the edge by the turn) and is clear.
  const brakingPassLane = (otherLat: number, other: number) => {
    const sTurn = point.s + straight;
    const lineTurn = lineOffsetAt(track, sTurn);
    const halfTurn = halfWidthAt(track, sTurn) - EDGE_MARGIN;
    const fits = (lane: number) =>
      lane >= minEdge &&
      lane <= maxEdge &&
      lane >= -halfTurn - lineTurn &&
      lane <= halfTurn - lineTurn;
    return [
      otherLat - turnSideAhead * BRAKING_PASS_OFFSET,
      otherLat + turnSideAhead * BRAKING_PASS_OFFSET,
    ]
      .filter(fits)
      .find((lane) => laneFree(lane, other));
  };

  // --- Decisions (every reactionSteps) ------------------------------------------------------
  let {
    preferredLane,
    plan,
    mode,
    passTarget,
    committed,
    defended,
    nextDecision,
    mistake,
    mistakeUntil,
    wanderGoal,
    slowSteps,
    reverseUntil,
    heldSteps,
  } = memory;
  if (mistake !== "none" && step >= mistakeUntil) mistake = "none";
  const pressing = road && heldSteps >= PRESSING_STEPS;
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

    // Passing lanes: the inside of the next turn first (the shorter way round, so a pass
    // that goes on into the turn can still be made), then the nearest.
    const turnSide = sign(curvatureAt(track, point.s + straight));
    const passOrder = (a: number, b: number) =>
      turnSide * (a - b) || abs(a - point.lateral) - abs(b - point.lateral);
    const target = passTarget >= 0 ? cars[passTarget] : undefined;
    if (mode === "pass" && target !== undefined) {
      const dsT = rel[passTarget] ?? 0;
      if (dsT < -length) {
        // Pass done: stay in the new lane for now.
        mode = "follow";
        passTarget = -1;
        preferredLane = nearestLane(lanes, plan);
      } else if (
        // On a road course, not half done by the braking zone; unless alongside on the
        // inside (a braking-zone pass: committed into the turn).
        (road &&
          straight < (pressing ? PRESSING_ABORT_REACH : ROAD_PASS_ABORT_REACH) &&
          dsT > 0 &&
          !(
            insideOf(target.point.lateral) &&
            dsT < length + (straight > 0 ? BRAKING_PASS_OVERLAP : 0)
          )) ||
        (straight > 0 &&
          straight < PASS_ABORT_STRAIGHT &&
          dsT - length >
            PASS_COMMIT_GAP +
              (committed
                ? max(0, speed - target.car.speed) *
                  (straight / max(speed, 1) + PASS_COMMIT_SECONDS)
                : 0)) ||
        dsT - length > PASS_GAP_MAX ||
        // Committed: only a car ahead in the passing lane (not one behind) calls it off.
        !laneFree(plan, passTarget, dsT > length ? LANE_CLEAR_BEHIND : 0)
      ) {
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
      const passGap = min(PASS_GAP_MAX, PASS_GAP + max(0, closing) * PASS_GAP_PER_CLOSING);
      const minStraight = min(PASS_MIN_STRAIGHT, speed * PASS_MIN_STRAIGHT_SECONDS);
      const roomToPass = road ? straight > ROAD_PASS_MIN_STRAIGHT : true;
      const toBrake = roomToPass ? undefined : brakingPoint(ahead.view.point.lateral);
      if (
        toBrake !== undefined &&
        mode !== "pass" &&
        ahead.gap < (pressing ? PRESSING_PASS_GAP : BRAKING_PASS_GAP) &&
        toBrake > 0 &&
        toBrake < BRAKING_PASS_REACH
      ) {
        // Too little straight left for a pass, but close behind on the approach to a slow
        // corner: maybe pull alongside to out-brake it.
        const lane = brakingPassLane(ahead.view.point.lateral, ahead.index);
        const chance = pressing ? max(skill.brakingPass, PRESSING_PASS_CHANCE) : skill.brakingPass;
        if (lane !== undefined && rng.chance(chance)) {
          mode = "pass";
          passTarget = ahead.index;
          committed = true;
          plan = lane;
        }
      } else if (hasRun && ahead.gap < passGap && straight > minStraight && roomToPass) {
        const options = lanes
          .filter((lane) => abs(lane - ahead.view.point.lateral) > LANE_CLEAR_HALF_WIDTH)
          .filter((lane) => laneFree(lane, ahead.index))
          .sort(passOrder);
        const lane = options[0];
        if (lane !== undefined) {
          mode = "pass";
          passTarget = ahead.index;
          committed = rng.chance(skill.passCommit);
          plan = lane;
        }
      }
    } else if (
      skill.turnPasses &&
      !road &&
      straight === 0 &&
      ahead !== undefined &&
      ahead.gap < FOLLOW_GAP + FOLLOW_GAP_PER_SPEED * speed + TURN_PASS_GAP &&
      speed - ahead.view.car.speed > TURN_PASS_CLOSING &&
      step >= START_SETTLE_STEPS
    ) {
      // A better run through the turn: go side by side on the inside if it is clear (round
      // the outside of a tight turn the car pressed against the wall).
      const options = lanes
        .filter((lane) => turnSide * (ahead.view.point.lateral - lane) > LANE_CLEAR_HALF_WIDTH)
        .filter((lane) => laneFree(lane, ahead.index))
        .sort(passOrder);
      const lane = options[0];
      if (lane !== undefined) {
        mode = "pass";
        passTarget = ahead.index;
        committed = true;
        plan = lane;
      }
    } else if (straight > 0) {
      mode = "follow";
      passTarget = -1;
      if (speed > SETTLED_SPEED && laneFree(preferredLane, -1)) plan = preferredLane;
      // Light defending on a road course: a car close behind on the approach to a slow
      // corner, not alongside yet: cover the inside, once (no weaving).
      if (road && !defended && step >= START_SETTLE_STEPS) {
        const toBrake = brakingPoint(point.lateral);
        const attacked = cars.some((c, j) => {
          const ds = rel[j] ?? 0;
          return (
            j !== self &&
            ds < -(length + 1.5) &&
            ds > -(length + DEFEND_GAP) &&
            c.car.speed > speed - DEFEND_SLOWER
          );
        });
        if (toBrake !== undefined && toBrake > 0 && toBrake < BRAKING_PASS_REACH && attacked) {
          defended = true;
          const inside = point.lateral - turnSideAhead * DEFEND_STEP;
          if (
            rng.chance(skill.defend) &&
            inside >= minEdge &&
            inside <= maxEdge &&
            laneFree(inside, -1, 0)
          ) {
            plan = inside;
          }
        }
      }
    }
  }
  if (road && straight === 0) defended = false;

  // Heading for the pits (prompt 15): over to the pit side of the track before the entry,
  // and no passing on the way.
  const pitApproach =
    pit?.wanted === true && pit.phase === "out" ? pitApproachS(track, point.s) : 0;
  if (pitApproach > 0) {
    const lat = pitApproachLateral(track, point.s + pitApproach, EDGE_MARGIN + 0.5);
    if (lat !== undefined) {
      plan = fromLine(track, point.s, lat);
      mode = "follow";
      passTarget = -1;
    }
  }

  // A stopped car in the way: pick the nearest lane clear of it, now (not at the next
  // decision), and creep past.
  const obstacle =
    ahead !== undefined && abs(ahead.view.car.speed) < OBSTACLE_SPEED ? ahead : undefined;
  // A stopped car far up the lane: move over now, in time to miss it at racing speed
  // (prompt 12: `SIGHT` is too short to stop for it from top speed).
  const avoid = obstacle ?? stopped;
  if (avoid !== undefined) {
    // The nearest lane clear of it. At racing speed: clear by the gap kept from a car
    // alongside, and on the side the AI is already on if there is one (moving across the
    // stopped car's line on the way would hit it, prompt 12).
    const at = avoid.view.point.lateral;
    const racing = speed > SETTLED_SPEED;
    const side = sign(point.lateral - at) || 1;
    const crosses = (l: number) => (racing && sign(l - at) !== side ? 1 : 0);
    const lane = lanes
      .filter((l) => (racing ? abs(l - at) >= SIDE_GAP : abs(l - at) > LANE_CLEAR_HALF_WIDTH))
      .sort(
        (a, b) => crosses(a) - crosses(b) || abs(a - point.lateral) - abs(b - point.lateral),
      )[0];
    if (lane !== undefined) {
      plan = lane;
      mode = "follow";
      passTarget = -1;
    }
  }

  // --- Line -----------------------------------------------------------------------------------
  const wander = moveTowards(memory.wander, wanderGoal, skill.lineWander * FIXED_DT);
  const inTurn = curvatureAt(track, point.s) !== 0;
  // Running wide stops `WIDE_WALL_ROOM` inside the line's edge, counted from where the car
  // is if that is further out: in the outside lane at the limit the car already runs wide
  // of its line, and a full offset on top put it into the wall (prompt 12, a race-deciding
  // slow-down).
  // On a road course "wide" is towards the outside of the turn, whichever way it turns.
  const wideDir = road ? sign(curvatureAt(track, point.s)) : 1;
  const wideRoom =
    wideDir >= 0
      ? max(0, maxEdge - WIDE_WALL_ROOM - max(memory.target, point.lateral))
      : max(0, min(memory.target, point.lateral) - minEdge - WIDE_WALL_ROOM);
  const wide = mistake === "wide" && inTurn ? wideDir * min(WIDE_OFFSET, wideRoom) : 0;
  let target = moveTowards(
    memory.target,
    clamp(plan, minEdge, maxEdge),
    LANE_CHANGE_RATE * FIXED_DT,
  );
  const line =
    minLat <= maxLat ? clamp(target + wander + wide, minLat, maxLat) : (minLat + maxLat) / 2;
  if (minLat <= maxLat) target = clamp(target, minLat, maxLat);

  // --- Speed ----------------------------------------------------------------------------------
  // Each driver's own pace (`AiMemory.pace`, 0 or slower): a little less grip use and commitment.
  // Since prompt 16 the pace scales the grip use after the road-course cap, so a Medium driver's
  // pace counts on a road course too (its 0.99 is above the cap).
  // Heading for the pits it takes the last turn a little easy, so it can hold the pit side.
  const use = min(
    pitApproach > 0 ? PIT_APPROACH_GRIP_USE : Number.POSITIVE_INFINITY,
    min(road ? ROAD_GRIP_USE_CAP : 1, skill.gripUse) * (1 + memory.pace) +
      (mistake === "lateLift" ? LATE_LIFT_GRIP_BONUS : 0),
  );
  // Road courses: the difficulty's braking share, scaled by the driver's own pace like its
  // grip use; out-braking a car on its inside, a little more (never more than its tyres
  // take).
  const passTargetView = passTarget >= 0 ? cars[passTarget] : undefined;
  const brakingPass =
    road &&
    mode === "pass" &&
    passTargetView !== undefined &&
    insideOf(passTargetView.point.lateral);
  const lateBrakeDecel = min(
    params.braking * BRAKING_PASS_MAX_SHARE,
    roadDecel + params.braking * skill.lateBrake,
  );
  const planDecel =
    track.def.ai?.planDecel ?? (road ? (brakingPass ? lateBrakeDecel : roadDecel) : PLAN_DECEL);
  // The pace is never positive, but keep the guard: a driver's commitment must never rise
  // above its difficulty's (an Easy driver turning flat out would beat Medium where the turns
  // are flat, A4).
  const turnShare = min(1, skill.turnSpeedShare * (1 + min(0, memory.pace)));
  const turnCap = turnShare * params.topSpeed;
  let desired = plannedSpeed(
    params,
    (d) => {
      const v = cornerSpeed(track, params, point.s + d, line, 1, wear);
      // A driver short of commitment lifts in every turn, even one it could take flat out.
      return turnShare < 1 && v !== Number.POSITIVE_INFINITY ? min(v, turnCap / use) : v;
    },
    use,
    planDecel,
    road ? ROAD_TURN_DECEL_MARGIN : TURN_DECEL_MARGIN,
    PLAN_DISTANCE,
    road ? ROAD_PLAN_STEP : PLAN_STEP,
  );
  // Heading for the pits: slow enough to make the entry and reach the limit by the pit-in line.
  if (pitApproach > 0) desired = min(desired, pitApproachSpeed(track, point.s, wear));
  const aheadLat = ahead?.view.point.lateral ?? 0;
  // On a road course the lines of cars in different lanes meet at the apexes (each lane is
  // clamped to the same edge there): near and in a turn a car ahead is in the path over a
  // wider band, and the gap kept grows with speed (prompt 14: the first corner of a race).
  // The approach: within `ROAD_TURN_REACH` of the turn plus the distance braking for it
  // takes from this speed.
  const nearTurn = road && straight < ROAD_TURN_REACH + (speed * speed) / (2 * planDecel);
  const pathHalf = nearTurn ? ROAD_PATH_HALF_WIDTH : PATH_HALF_WIDTH;
  // In its path: near the line it drives or where it is; once up to speed, also a car in
  // the lane it is heading for (prompt 09: moving over into a slowing car's lane in a turn
  // caused contact spins). Not while passing: the passing lane was picked clear.
  const inPath =
    abs(aheadLat - line) < pathHalf ||
    abs(aheadLat - point.lateral) < pathHalf ||
    (mode !== "pass" && speed > SETTLED_SPEED && abs(aheadLat - plan) < pathHalf);
  let held = false;
  if (ahead !== undefined && inPath) {
    const bumpDraft = straight > 0 && mode !== "follow" && step >= START_SETTLE_STEPS;
    // Approaching a turn on a road course: a longer gap (cars ahead may brake earlier).
    const brakingZone = nearTurn;
    // Pressing a slower car (held up for a while): no extra room into the braking zone.
    const perSpeed =
      FOLLOW_GAP_PER_SPEED + (brakingZone && !pressing ? ROAD_FOLLOW_GAP_PER_SPEED : 0);
    // Through a turn onto a long straight: a little more room, for a run out of it.
    const exitRun =
      road && straight === 0 && straightAfterTurn(track, point.s) >= EXIT_STRAIGHT
        ? EXIT_RUN_GAP_PER_SPEED * (pressing ? 1 : skill.exitPass)
        : 0;
    const keep = bumpDraft && !brakingZone ? DRAFT_GAP : FOLLOW_GAP + (perSpeed + exitRun) * speed;
    const follow = ahead.view.car.speed + (ahead.gap - keep) * FOLLOW_GAIN;
    held = road && mode !== "pass" && follow < desired - HELD_MARGIN;
    desired = min(desired, obstacle !== undefined ? max(follow, CREEP_SPEED) : follow);
  }
  heldSteps = held ? min(heldSteps + 1, HELD_MAX_STEPS) : max(0, heldSteps - HELD_DECAY);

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
  const surfaceGrip = road
    ? roadSurfaceGrip(
        track,
        params,
        car,
        absolutePoint,
        cos(car.heading - poseAt(track, point.s).heading),
      ) * wear
    : availableGrip(
        params,
        bankingAt(track, point.s),
        car.yawRate > 0 ? 1 : 0,
        grassFraction(point.lateral, track, params),
        speed,
      ) * wear;
  const lateralShare = abs(car.yawRate * speed) / surfaceGrip;
  const slipFeel = abs(atan2(car.lateralSpeed, max(abs(speed), TRACTION_SLIP_SPEED)));
  // Not in the pit lane (prompt 16): there `tractionThrottle`, which knows the tyres' wear,
  // is the limit. By feel a car that left its box on dead tyres floored it at the pit exit,
  // spun, and did the same again and again.
  const traction = tractionThrottle(params, speed, surfaceGrip, lateralShare, TRACTION_MARGIN);
  const maxThrottle =
    car.surface === Surface.Pit ? traction : max(traction, min(1, 1 - slipFeel / TRACTION_SLIP));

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
    // Facing (nearly) backwards near an edge, either way round works: turn the nose away
    // from that edge (prompt 12: a car spun against the outside wall turned into it and slid
    // backwards along it).
    const edgeLat = road ? absolutePoint.lateral : point.lateral;
    const nearEdge = abs(edgeLat) > (road ? halfHere : edge) / 2;
    const turnLeft = abs(facing) > REVERSED_ANGLE && nearEdge ? edgeLat < 0 : facing > 0;
    input = { steer: turnLeft ? -1 : 1, throttle: min(throttle, maxThrottle), brake: 0 };
  } else {
    // Within the limit: never brake or lift harder in a turn than the rear tyres take.
    const maxDecel = maxTurnDecel(params, lateralShare, speed) * TURN_DECEL_MARGIN;
    const pedals = limitDecel(params, speed, speedControl(speed, desired, road), maxDecel);
    input = {
      steer: road
        ? pursuitSteer(car, point, (s) => lineLateral(track, s, line), track)
        : pursuitSteer(car, point, () => line, track),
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
      committed,
      defended,
      pace: memory.pace,
      nextDecision,
      mistake,
      mistakeUntil,
      slowSteps,
      reverseUntil,
      heldSteps,
    },
  };
}

/** A car heading for the pits moves over to the pit side within this distance of the entry, m. */
const PIT_APPROACH_DISTANCE = 350;
/** Its grip use on the way (worn tyres at the limit would push it wide of the pit side). */
const PIT_APPROACH_GRIP_USE = 0.88;

/** Distance to the pit entry if it is within `PIT_APPROACH_DISTANCE` ahead (else 0). */
function pitApproachS(track: Track, s: number): number {
  const entry = track.def.pit?.entry;
  if (entry === undefined) return 0;
  const d = wrapPositive(entry - s, track.length);
  return d > 0 && d < min(PIT_APPROACH_DISTANCE, track.length / 3) ? d : 0;
}

/** What the race tells an AI driver about its pit stop (prompt 15). */
export interface AiPitOrder {
  /** Its pit phase (../race/pit.ts). */
  readonly phase: PitPhase;
  /** It means to stop at the next pit entry (its strategy, ./pit-strategy.ts). */
  readonly wanted: boolean;
}

function nearestLane(lanes: readonly number[], lateral: number): number {
  let best = lanes[0] ?? 0;
  for (const lane of lanes) if (abs(lane - lateral) < abs(best - lateral)) best = lane;
  return best;
}

/**
 * Grip under the car on a road course, for the traction limit: the ground under it (kerbs,
 * run-off) and the banking, which helps or costs depending on which way it is turning.
 */
function roadSurfaceGrip(
  track: Track,
  params: CarParams,
  car: CarState,
  point: TrackPoint,
  towardsLow: number,
): number {
  const ground = groundUnder(track, point.s, point.lateral, towardsLow, params);
  const bank = bankingAt(track, point.s);
  const turn = car.yawRate * bank;
  return availableGrip(
    params,
    abs(bank),
    turn > 0 ? 1 : 0,
    ground.grip,
    car.speed,
    1,
    turn < 0 ? 1 : 0,
  );
}

function pursuitSteer(
  car: CarState,
  point: TrackPoint,
  lateralAt: (s: number) => number,
  track: Track,
): number {
  const lookahead = max(MIN_LOOKAHEAD, abs(car.speed) * LOOKAHEAD_SECONDS);
  const lateral = lateralAt(point.s + lookahead);
  const ahead = poseAt(track, point.s + lookahead);
  const tx = ahead.x + sin(ahead.heading) * lateral;
  const ty = ahead.y - cos(ahead.heading) * lateral;
  const error = wrapAngle(atan2(ty - car.y, tx - car.x) - car.heading);
  return clamp(-STEER_GAIN * error, -1, 1);
}

/** Below this speed the AI never brakes (braking when stopped would reverse), m/s. */
const NO_BRAKE_SPEED = 1;

function speedControl(
  speed: number,
  desired: number,
  road = false,
): { throttle: number; brake: number } {
  const want = max(0, desired);
  const brake = road
    ? (speed - want - ROAD_BRAKE_MARGIN) * ROAD_BRAKE_GAIN
    : (speed - want - BRAKE_MARGIN) * BRAKE_GAIN;
  return {
    throttle: clamp(1 + (want - speed) * (road ? ROAD_THROTTLE_GAIN : THROTTLE_GAIN), 0, 1),
    brake: speed < NO_BRAKE_SPEED ? 0 : clamp(brake, 0, 1),
  };
}

/** Slowest speed the AI takes in the first `CORNER_LOOK` m of the turn at `s` on line `lat`. */
function cornerMin(
  track: Track,
  params: CarParams,
  s: number,
  lat: number,
  use: number,
  wear: number,
): number {
  let v = Number.POSITIVE_INFINITY;
  for (let d = 0; d <= CORNER_LOOK; d += ROAD_PLAN_STEP) {
    v = min(v, cornerSpeed(track, params, s + d, lat, use, wear));
  }
  return v;
}

/** Length of the straight after the turn at `s`, m (0 if none within reach). */
function straightAfterTurn(track: Track, s: number): number {
  for (let d = 0; d <= PLAN_DISTANCE * 2; d += PLAN_STEP) {
    const left = straightLeft(track, s + d);
    if (left > 0) return left;
  }
  return 0;
}
