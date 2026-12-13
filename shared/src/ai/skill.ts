/**
 * AI difficulty table (docs/game-design/ai-opponents.md). Difficulty comes only from how
 * well the AI drives: every AI car uses the same CarParams and physics as the player (no
 * rubber-banding). Hard and Pro come later.
 */
export const AI_DIFFICULTIES = ["easy", "medium"] as const;
export type AiDifficulty = (typeof AI_DIFFICULTIES)[number];

export interface AiSkill {
  /** Line accuracy: how far (m) the AI wanders either side of the line it means to drive. */
  readonly lineWander: number;
  /** Reaction delay: steps between decisions about traffic, lanes, drafts and passes. */
  readonly reactionSteps: number;
  /** How close to the grip limit it takes the turns (1 = exactly at the limit). */
  readonly gripUse: number;
  /** Chance of tucking in when a draft is on offer at a decision. */
  readonly draftUse: number;
  /** Small mistakes per minute (late lift, running wide, missed draft). */
  readonly mistakesPerMinute: number;
  /**
   * Line choice: chance that the lane it likes best is the inside lane (the shortest way
   * round, and flat out on the banking); otherwise it picks any lane from its seed.
   */
  readonly insideLaneChance: number;
  /**
   * Commitment: the highest share of top speed it carries through a turn, however much
   * grip the banking gives. 1 = flat out wherever the car holds; Easy lifts a little on
   * banking that would hold it flat out (on a superspeedway the grip never limits anyone,
   * so without this Easy and Medium would be equally fast there, target A4).
   */
  readonly turnSpeedShare: number;
  /**
   * Racecraft (prompt 12): chance, rolled when a pass starts, that it commits to it: near
   * the turn it goes on side by side if it will be alongside soon after the turn entry,
   * instead of giving up unless nearly alongside already.
   */
  readonly passCommit: number;
  /** Whether it pulls out alongside a slower car in a turn, on the inside. */
  readonly turnPasses: boolean;
  /**
   * Pace between drivers on an oval (prompt 12): each driver's grip use and turn commitment
   * are scaled down by its own pace, rolled from the race seed between 0 and this share
   * slower (never faster than its difficulty allows, never extra grip, power or speed).
   */
  readonly paceSpread: number;
  /**
   * Pace between drivers on a road course (prompt 16, open question #55), as `paceSpread`
   * (the road-course braking share is scaled too). 5% of grip use is about 1.2 s on a 71 s
   * Fernhallow Park lap, so neighbours differ by a few tenths a lap and a faster car catches
   * a slower one after lap 1. The ovals keep the smaller `paceSpread`: there a 12-car pack
   * runs nose to tail in the draft, and Medium at 2–4% wrecked on the Proving Oval (A1) and
   * let an Easy driver win on Larkmoor (A4).
   */
  readonly roadPaceSpread: number;
  /**
   * Road courses (prompt 14): the share of the car's full braking (`CarParams.braking`) it
   * plans with into a corner. Braking is where a road course is won and lost, so Easy brakes
   * a good deal earlier than Medium (target A4 on road courses).
   */
  readonly roadBrakeShare: number;
  /**
   * Road-course racecraft (prompt 15). The chance, at a decision close behind a car on the
   * approach to a slow corner, that it pulls alongside to out-brake it (the inside if there
   * is room there at the turn, else the outside).
   */
  readonly brakingPass: number;
  /**
   * While it does, the extra share of the car's braking it plans with on top of
   * `roadBrakeShare` (never more than its tyres take: capped below the full braking).
   */
  readonly lateBrake: number;
  /**
   * How much room it leaves to the car ahead through a turn onto a long straight (a share
   * of the exit-run gap), so it is on the throttle earlier and comes out with a run.
   */
  readonly exitPass: number;
  /** The chance it covers the inside, once, when a car is close behind on the approach. */
  readonly defend: number;
}

export const AI_SKILLS: Readonly<Record<AiDifficulty, AiSkill>> = {
  easy: {
    lineWander: 1.2,
    reactionSteps: 24,
    gripUse: 0.87,
    draftUse: 0.3,
    mistakesPerMinute: 3,
    insideLaneChance: 0,
    turnSpeedShare: 0.96,
    passCommit: 1,
    turnPasses: true,
    paceSpread: 0.0175,
    roadPaceSpread: 0.05,
    roadBrakeShare: 0.62,
    brakingPass: 0.3,
    lateBrake: 0.04,
    exitPass: 0.2,
    defend: 0.15,
  },
  medium: {
    lineWander: 0.5,
    reactionSteps: 12,
    gripUse: 0.99,
    draftUse: 0.5,
    mistakesPerMinute: 1,
    insideLaneChance: 0.8,
    turnSpeedShare: 1,
    passCommit: 1,
    turnPasses: true,
    paceSpread: 0,
    roadPaceSpread: 0.02,
    roadBrakeShare: 0.75,
    brakingPass: 0.8,
    lateBrake: 0.1,
    exitPass: 0.6,
    defend: 0.35,
  },
};
