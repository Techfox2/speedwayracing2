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
  },
  medium: {
    lineWander: 0.5,
    reactionSteps: 12,
    gripUse: 0.99,
    draftUse: 0.5,
    mistakesPerMinute: 1,
    insideLaneChance: 0.8,
    turnSpeedShare: 1,
  },
};
