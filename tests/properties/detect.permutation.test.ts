/**
 * Property 4: Permutation invariance.
 * Feature: poltergeist-subscription-graveyard
 *
 * For any generated transaction list, any row permutation produces the
 * identical subscription set (ids, monthly costs, durations, group sizes).
 *
 * **Validates: Requirements 1.6, 2.3, 9.1**
 */

import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { detectSubscriptions } from '../../src/lib/detect';
import type { Subscription } from '../../src/state/types';
import { fcScenario, shuffled } from './generators';

/** Order-independent canonical form: id, cost, duration, group size. */
function canonical(subs: Subscription[]): string {
  return subs
    .map(
      (s) =>
        `${s.id}|${s.monthlyCost.toFixed(6)}|${s.durationMonths}|${s.transactions.length}`
    )
    .sort()
    .join(';');
}

/** Same canonical form plus every detected id, for the set comparison. */
function idKey(subs: Subscription[]): Set<string> {
  return new Set(subs.map((s) => s.id));
}

describe('Property 4: permutation invariance', () => {
  it('any row permutation yields the identical subscription set', () => {
    fc.assert(
      fc.property(
        fcScenario,
        fc.integer({ min: 0, max: 2 ** 31 - 1 }),
        (scenario, seed) => {
          const original = detectSubscriptions(scenario.transactions);
          const permuted = detectSubscriptions(
            shuffled(scenario.transactions, seed)
          );

          expect(canonical(permuted)).toBe(canonical(original));
          expect([...idKey(permuted)].sort()).toEqual(
            [...idKey(original)].sort()
          );
        }
      ),
      { numRuns: 100 }
    );
  });

  it('two independent permutations agree with each other and the input order', () => {
    fc.assert(
      fc.property(
        fcScenario,
        fc.integer({ min: 0, max: 2 ** 31 - 1 }),
        (scenario, seed) => {
          const a = detectSubscriptions(shuffled(scenario.transactions, seed));
          const b = detectSubscriptions(shuffled(scenario.transactions, seed + 7));
          const c = detectSubscriptions(scenario.transactions);

          expect(canonical(a)).toBe(canonical(b));
          expect(canonical(b)).toBe(canonical(c));
        }
      ),
      { numRuns: 100 }
    );
  });

  it('detectSubscriptions never mutates its input (permutation-safe by construction)', () => {
    fc.assert(
      fc.property(fcScenario, (scenario) => {
        const before = JSON.stringify(scenario.transactions);
        detectSubscriptions(scenario.transactions);
        expect(JSON.stringify(scenario.transactions)).toBe(before);
      }),
      { numRuns: 100 }
    );
  });
});
