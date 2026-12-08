/** Physics steps per second. Client and server must use the same value (ADR 0003). */
export const STEPS_PER_SECOND = 60;

/** Length of one physics step in seconds. */
export const FIXED_DT = 1 / STEPS_PER_SECOND;
