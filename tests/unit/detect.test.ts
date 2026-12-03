/**
 * Unit tests for detectSubscriptions (task 5.1).
 * Feature: poltergeist-subscription-graveyard
 */

import { describe, expect, it } from 'vitest';
import { detectSubscriptions } from '../../src/lib/detect';
import type { Transaction } from '../../src/state/types';

/** UTC midnight helper. */
function d(iso: string): number {
  const [y, m, day] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, day);
}

function tx(date: string, description: string, amount: number): Transaction {
  return { date: d(date), description, amount };
}

describe('detectSubscriptions', () => {
  it('detects a group of 3+ monthly charges', () => {
    const subs = detectSubscriptions([
      tx('2024-01-05', 'NETFLIX.COM 40283', 15.99),
      tx('2024-02-05', 'NETFLIX.COM 40283', 15.99),
      tx('2024-03-05', 'NETFLIX.COM 40283', 15.99),
    ]);
    expect(subs).toHaveLength(1);
    expect(subs[0].id).toBe('netflix.com');
    expect(subs[0].name).toBe('Netflix.com 40283');
    expect(subs[0].monthlyCost).toBe(15.99);
    expect(subs[0].steps).toEqual([]);
  });

  it('still detects with a drift of a few days per cycle', () => {
    const subs = detectSubscriptions([
      tx('2024-01-05', 'Spotify', 9.99),
      tx('2024-02-09', 'Spotify', 9.99), // +4 days drift
      tx('2024-03-14', 'Spotify', 9.99), // +5 days drift
      tx('2024-04-10', 'Spotify', 9.99), // -4 days drift
    ]);
    expect(subs).toHaveLength(1);
    expect(subs[0].monthlyCost).toBe(9.99);
  });

  it('does not detect a series whose drift exceeds 7 days', () => {
    const subs = detectSubscriptions([
      tx('2024-01-05', 'Wobbly Tv', 12.0),
      tx('2024-02-20', 'Wobbly Tv', 12.0), // ~15 days late
      tx('2024-03-18', 'Wobbly Tv', 12.0),
    ]);
    expect(subs).toHaveLength(0);
  });

  it('does not detect a series with a >20% amount jump', () => {
    const subs = detectSubscriptions([
      tx('2024-01-05', 'Flaky Widgets', 20.0),
      tx('2024-02-05', 'Flaky Widgets', 20.0),
      tx('2024-03-05', 'Flaky Widgets', 29.0), // +45%
      tx('2024-04-05', 'Flaky Widgets', 20.0),
    ]);
    expect(subs).toHaveLength(0);
  });

  it('accepts amount variation up to 20%', () => {
    const subs = detectSubscriptions([
      tx('2024-01-05', 'Gymly', 50.0),
      tx('2024-02-05', 'Gymly', 55.0), // +10%
      tx('2024-03-05', 'Gymly', 60.0), // +9%
    ]);
    expect(subs).toHaveLength(1);
    expect(subs[0].monthlyCost).toBe(55); // median of [50, 55, 60]
  });

  it('does not detect a group with fewer than 3 occurrences', () => {
    const subs = detectSubscriptions([
      tx('2024-01-05', 'Ghostly Gym', 30.0),
      tx('2024-02-05', 'Ghostly Gym', 30.0),
    ]);
    expect(subs).toHaveLength(0);
  });

  it('never mutates its input', () => {
    const input = [
      tx('2024-03-05', 'Netflix', 15.99),
      tx('2024-01-05', 'Netflix', 15.99),
      tx('2024-02-05', 'Netflix', 15.99),
    ];
    const snapshot = input.map((t) => ({ ...t }));
    detectSubscriptions(input);
    expect(input).toEqual(snapshot);
    expect(input.map((t) => t.date)).toEqual([
      d('2024-03-05'),
      d('2024-01-05'),
      d('2024-02-05'),
    ]); // order untouched too
  });

  it('groups descriptions that normalize to the same key', () => {
    const subs = detectSubscriptions([
      tx('2024-01-05', 'NETFLIX.COM 40283 recurring', 15.99),
      tx('2024-02-06', 'netflix.com 55501 RECURRING', 15.99),
      tx('2024-03-04', 'Netflix.Com xx4444', 15.99),
    ]);
    expect(subs).toHaveLength(1);
  });

  it('returns results sorted by monthly cost descending', () => {
    const subs = detectSubscriptions([
      tx('2024-01-05', 'Spotify', 9.99),
      tx('2024-02-05', 'Spotify', 9.99),
      tx('2024-03-05', 'Spotify', 9.99),
      tx('2024-01-05', 'Adobe', 54.99),
      tx('2024-02-05', 'Adobe', 54.99),
      tx('2024-03-05', 'Adobe', 54.99),
    ]);
    expect(subs.map((s) => s.id)).toEqual(['adobe', 'spotify']);
  });

  it('breaks cost ties by id ascending', () => {
    const subs = detectSubscriptions([
      tx('2024-01-05', 'Zeta', 10.0),
      tx('2024-02-05', 'Zeta', 10.0),
      tx('2024-03-05', 'Zeta', 10.0),
      tx('2024-01-05', 'Alpha', 10.0),
      tx('2024-02-05', 'Alpha', 10.0),
      tx('2024-03-05', 'Alpha', 10.0),
    ]);
    expect(subs.map((s) => s.id)).toEqual(['alpha', 'zeta']);
  });

  it('computes durationMonths from first to last charge', () => {
    const subs = detectSubscriptions([
      tx('2024-01-01', 'Monthly', 10.0),
      tx('2024-02-01', 'Monthly', 10.0),
      tx('2024-03-01', 'Monthly', 10.0),
      tx('2024-04-01', 'Monthly', 10.0),
    ]);
    expect(subs).toHaveLength(1);
    expect(subs[0].durationMonths).toBe(3);
    expect(subs[0].transactions).toHaveLength(4);
  });

  it('ignores non-recurring noise transactions', () => {
    const subs = detectSubscriptions([
      tx('2024-01-05', 'Netflix', 15.99),
      tx('2024-02-05', 'Netflix', 15.99),
      tx('2024-03-05', 'Netflix', 15.99),
      tx('2024-01-10', 'Whole Foods Market', 84.12),
      tx('2024-01-11', 'Starbucks', 6.75),
    ]);
    expect(subs).toHaveLength(1);
    expect(subs[0].id).toBe('netflix');
  });
});
