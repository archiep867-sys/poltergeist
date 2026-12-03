/**
 * Pure date-arithmetic helpers for recurrence detection.
 * All functions operate on UTC epoch milliseconds (number).
 * No side effects, no I/O.
 */

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Normalize a timestamp to midnight UTC for its calendar date.
 * e.g. 2024-03-15T14:30:00Z → 2024-03-15T00:00:00Z
 */
export function round(dateMs: number): number {
  return Math.floor(dateMs / MS_PER_DAY) * MS_PER_DAY;
}

/**
 * Advance `dateMs` by exactly `n` calendar months (UTC).
 * If the resulting month has fewer days than the source day,
 * the date is clamped to the last day of that month.
 *
 * Examples:
 *   addMonths(2024-01-31, 1) → 2024-02-29  (leap year)
 *   addMonths(2024-01-31, 1) → 2024-02-28  (non-leap year)
 *   addMonths(2024-03-15, 3) → 2024-06-15
 */
export function addMonths(dateMs: number, n: number): number {
  const d = new Date(dateMs);
  const year = d.getUTCFullYear();
  const month = d.getUTCMonth(); // 0-indexed
  const day = d.getUTCDate();

  const totalMonths = year * 12 + month + n;
  const newYear = Math.floor(totalMonths / 12);
  const newMonth = totalMonths % 12;

  // Days in the target month — clamp if source day exceeds it
  const daysInNewMonth = new Date(
    Date.UTC(newYear, newMonth + 1, 0)
  ).getUTCDate();
  const newDay = Math.min(day, daysInNewMonth);

  return Date.UTC(newYear, newMonth, newDay);
}

/**
 * Absolute number of whole days between two timestamps.
 * Independent of time-of-day; always non-negative.
 *
 * Examples:
 *   daysBetween(2024-01-01, 2024-01-08) → 7
 *   daysBetween(2024-01-08, 2024-01-01) → 7
 */
export function daysBetween(a: number, b: number): number {
  return Math.abs(Math.round((round(a) - round(b)) / MS_PER_DAY));
}
