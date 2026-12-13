const MS_TO_KMH = 3.6;

export function speedKmh(metresPerSecond: number): number {
  return Math.round(Math.abs(metresPerSecond) * MS_TO_KMH);
}

export function formatSpeed(metresPerSecond: number): string {
  return `${speedKmh(metresPerSecond)} km/h`;
}

/** 1st, 2nd, 3rd, 4th, ... 11th, 12th, 13th, 21st. */
export function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
}

/** m:ss.mmm, or a dash when there is no time yet. */
export function formatLapTime(seconds: number | undefined): string {
  if (seconds === undefined) return "–:––.–––";
  const totalMs = Math.round(seconds * 1000);
  const minutes = Math.floor(totalMs / 60000);
  const secs = Math.floor((totalMs % 60000) / 1000);
  const ms = totalMs % 1000;
  return `${minutes}:${String(secs).padStart(2, "0")}.${String(ms).padStart(3, "0")}`;
}

/**
 * The HUD's track-limits banner after the `warnings`-th warning of a race (prompt 14): a
 * warning counts towards the next penalty, every `perPenalty`th one is the penalty itself.
 */
export function trackLimitMessage(
  warnings: number,
  perPenalty: number,
  penaltySeconds: number,
): string {
  const n = warnings % perPenalty;
  return n === 0
    ? `⚠ TRACK LIMITS · +${penaltySeconds} S PENALTY`
    : `⚠ TRACK LIMITS · WARNING ${n}/${perPenalty}`;
}
