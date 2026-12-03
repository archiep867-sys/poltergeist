/**
 * Recurrence detection (task 5.1).
 * Feature: poltergeist-subscription-graveyard
 *
 * Pure function: never mutates its input, deterministic, order-invariant.
 * See design.md "Recurrence detection (src/lib/detect.ts)".
 */

import type { Subscription, Transaction } from '../state/types';
import { normalizeDescription } from './normalize';
import { addMonths, daysBetween } from './dates';

/** Milliseconds in the average Gregorian month used for duration display. */
const MS_PER_MONTH = 30.44 * 24 * 60 * 60 * 1000;

/** Maximum drift (days) from the expected monthly date. */
const MAX_DRIFT_DAYS = 7;

/** Maximum relative amount change between consecutive cycles. */
const MAX_AMOUNT_CHANGE = 0.2;

/** Minimum number of transactions for a group to qualify. */
const MIN_GROUP_SIZE = 3;

/**
 * Median of a numeric list. For an even count, the average of the two
 * middle values. Returns 0 for an empty list (never happens here —
 * callers guarantee a non-empty group).
 */
function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Title-case a raw bank description for display.
 * "NETFLIX.COM 40283" → "Netflix.com 40283".
 */
function titleCase(s: string): string {
  return s
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

/**
 * Pick the most frequent raw description in a group.
 * Ties break on lexicographic order of the raw string so the choice
 * is deterministic regardless of input row order.
 */
function mostCommonDescription(group: Transaction[]): string {
  const counts = new Map<string, number>();
  for (const t of group) {
    counts.set(t.description, (counts.get(t.description) ?? 0) + 1);
  }
  let best = '';
  let bestCount = -1;
  for (const [desc, count] of [...counts.entries()].sort((a, b) =>
    a[0] < b[0] ? -1 : 1
  )) {
    if (count > bestCount) {
      best = desc;
      bestCount = count;
    }
  }
  return best;
}

/**
 * True when every consecutive pair of the (date-sorted) group forms a
 * valid monthly cycle: drift <= 7 days and amount change <= 20%.
 */
function isQualifyingMonthlySeries(group: Transaction[]): boolean {
  for (let i = 1; i < group.length; i++) {
    const prev = group[i - 1];
    const next = group[i];

    const expected = addMonths(prev.date, 1);
    const driftDays = daysBetween(next.date, expected);
    if (driftDays > MAX_DRIFT_DAYS) return false;

    const denom = Math.abs(prev.amount);
    const amountChange =
      denom === 0
        ? Math.abs(next.amount - prev.amount)
        : Math.abs(next.amount - prev.amount) / denom;
    if (amountChange > MAX_AMOUNT_CHANGE) return false;
  }
  return true;
}

/**
 * Detect recurring monthly charges from a parsed transaction list.
 *
 * - Sorts a copy by date ascending (input is never mutated).
 * - Groups by normalized description.
 * - Discards groups with fewer than 3 transactions (Req 2.4).
 * - A group qualifies only when every consecutive pair has drift <= 7
 *   days from addMonths(prev, 1) and amount change <= 20% (Req 2.2, 2.5).
 * - monthlyCost is the median amount; durationMonths spans first→last.
 * - Result sorted by monthly cost descending, ties by id ascending (Req 3.3).
 */
export function detectSubscriptions(
  transactions: Transaction[]
): Subscription[] {
  const sorted = [...transactions].sort((a, b) => a.date - b.date);

  const groups = new Map<string, Transaction[]>();
  for (const t of sorted) {
    const key = normalizeDescription(t.description);
    if (key === '') continue; // pure-noise description, nothing to group
    const bucket = groups.get(key);
    if (bucket) bucket.push(t);
    else groups.set(key, [t]);
  }

  const subscriptions: Subscription[] = [];
  for (const [id, group] of groups) {
    if (group.length < MIN_GROUP_SIZE) continue;
    // Group is already date-ascending (insertion order of the sorted copy),
    // but sort defensively in case of equal-date ordering quirks.
    group.sort((a, b) => a.date - b.date);
    if (!isQualifyingMonthlySeries(group)) continue;

    const first = group[0];
    const last = group[group.length - 1];
    const amounts = group.map((t) => t.amount);

    subscriptions.push({
      id,
      name: titleCase(mostCommonDescription(group)),
      monthlyCost: median(amounts),
      durationMonths: Math.round((last.date - first.date) / MS_PER_MONTH),
      transactions: group,
      steps: [], // filled by cancel.ts (task 6.1)
    });
  }

  subscriptions.sort((a, b) => {
    if (b.monthlyCost !== a.monthlyCost) return b.monthlyCost - a.monthlyCost;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });

  return subscriptions;
}
