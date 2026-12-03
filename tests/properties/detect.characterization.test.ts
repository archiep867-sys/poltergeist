/**
 * Properties 5, 6, 10: detection characterization, detected fields,
 * grouped <= total (metamorphic).
 * Feature: poltergeist-subscription-graveyard
 *
 * Property 5 — a synthetic monthly series (>= 3 charges, 0-7 day drift,
 * <= 20% amount variation) embedded in noise is always detected; a series
 * with 8-30 day drift, one > 20% jump, or only 1-2 charges is never
 * detected. **Validates: Requirements 2.1, 2.2, 2.4, 2.5, 2.7, 9.2**
 *
 * Property 6 — for each detected subscription: monthlyCost is the group
 * median, durationMonths matches the first-to-last span, id equals the
 * normalized description. **Validates: Requirements 2.6**
 *
 * Property 10 — transactions grouped across all detected subscriptions
 * are a subset of (and no more numerous than) the input.
 * **Validates: Requirements 9.5**
 */

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { detectSubscriptions } from '../../src/lib/detect';
import type { Subscription, Transaction } from '../../src/state/types';
import { normalizeDescription } from '../../src/lib/normalize';
import { fcDriftingScenario, fcScenario } from './generators';

const MS_PER_MONTH = 30.44 * 24 * 60 * 60 * 1000;

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

function findSub(subs: Subscription[], id: string): Subscription {
  const sub = subs.find((s) => s.id === id);
  if (sub === undefined) {
    throw new Error(`subscription ${id} not detected`);
  }
  return sub;
}

/** Property 5: Detection characterization */
describe('Property 5: detection characterization', () => {
  it('valid series (>= 3 charges, drift <= 7d, <= 20% variation) are always detected in noise', () => {
    fc.assert(
      fc.property(fcScenario, (scenario) => {
        const detected = detectSubscriptions(scenario.transactions);
        const detectedIds = new Set(detected.map((s) => s.id));

        for (const series of scenario.valid) {
          expect(detectedIds.has(series.id)).toBe(true);
        }
      }),
      { numRuns: 150 }
    );
  });

  it('invalid series (drift 8-30d, > 20% jump, or 1-2 charges) are never detected', () => {
    fc.assert(
      fc.property(fcScenario, (scenario) => {
        const detected = detectSubscriptions(scenario.transactions);
        const detectedIds = new Set(detected.map((s) => s.id));

        for (const series of scenario.invalid) {
          expect(detectedIds.has(series.id)).toBe(false);
        }
      }),
      { numRuns: 150 }
    );
  });

  it('headline: a payment drifting a few days later each month is still detected as monthly', () => {
    fc.assert(
      fc.property(fcDriftingScenario, (scenario) => {
        const detected = detectSubscriptions(scenario.transactions);
        // The drifting series is the only (and always-detected) one.
        expect(scenario.valid).toHaveLength(1);
        const detectedIds = new Set(detected.map((s) => s.id));
        expect(detectedIds.has(scenario.valid[0].id)).toBe(true);

        const sub = findSub(detected, scenario.valid[0].id);
        expect(sub.transactions).toHaveLength(scenario.valid[0].transactions.length);
      }),
      { numRuns: 100 }
    );
  });
});

/** Property 6: Detected subscription fields */
describe('Property 6: detected subscription fields', () => {
  it('monthlyCost is the group median, durationMonths matches the span, id is the normalized description', () => {
    fc.assert(
      fc.property(fcScenario, (scenario) => {
        const detected = detectSubscriptions(scenario.transactions);

        for (const series of scenario.valid) {
          const sub = findSub(detected, series.id);
          const amounts = series.transactions.map((t) => t.amount);

          // id = normalized description
          expect(sub.id).toBe(
            normalizeDescription(series.transactions[0].description)
          );

          // monthlyCost = median of the group's amounts
          expect(Math.abs(sub.monthlyCost - median(amounts))).toBeLessThan(
            1e-9
          );

          // durationMonths = round(span / 30.44 days)
          const span =
            series.transactions[series.transactions.length - 1].date -
            series.transactions[0].date;
          expect(sub.durationMonths).toBe(Math.round(span / MS_PER_MONTH));
          expect(
            Math.abs(sub.durationMonths * MS_PER_MONTH - span)
          ).toBeLessThanOrEqual(0.5 * MS_PER_MONTH + 1);

          // group is exactly the series, date-ascending
          expect(sub.transactions).toHaveLength(series.transactions.length);
          for (let i = 1; i < sub.transactions.length; i++) {
            expect(sub.transactions[i].date).toBeGreaterThan(
              sub.transactions[i - 1].date
            );
          }
        }
      }),
      { numRuns: 150 }
    );
  });
});

/** Property 10: Grouped <= total (metamorphic) */
describe('Property 10: grouped <= total', () => {
  it('grouped transactions are a subset of the input and never outnumber it', () => {
    fc.assert(
      fc.property(fcScenario, (scenario) => {
        const input = scenario.transactions;
        const detected = detectSubscriptions(input);

        const grouped = detected.flatMap((s) => s.transactions);
        expect(grouped.length).toBeLessThanOrEqual(input.length);

        const contains = (g: Transaction) =>
          input.some(
            (t) =>
              t.date === g.date &&
              t.description === g.description &&
              t.amount === g.amount
          );
        for (const g of grouped) {
          expect(contains(g)).toBe(true);
        }
      }),
      { numRuns: 150 }
    );
  });
});
