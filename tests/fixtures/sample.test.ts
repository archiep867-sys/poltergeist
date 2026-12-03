/**
 * Sample CSV fixture smoke test (task 9.2).
 * Feature: poltergeist-subscription-graveyard
 * Validates Requirements 7.2 and 7.3.
 */

import { describe, expect, it } from 'vitest';
import { parseCsv } from '../../src/lib/csv';
import { detectSubscriptions } from '../../src/lib/detect';
import { SAMPLE_CSV } from '../../src/lib/sample';

describe('SAMPLE_CSV fixture', () => {
  const result = parseCsv(SAMPLE_CSV);

  it('parses cleanly with zero skipped rows', () => {
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.skipped).toBe(0);
    expect(result.transactions.length).toBe(29);
  });

  it('spans at least 6 calendar months (June–November 2026)', () => {
    if (!result.ok) throw new Error('unreachable');
    const months = new Set(
      result.transactions.map((t) => {
        const d = new Date(t.date);
        return `${d.getUTCFullYear()}-${d.getUTCMonth()}`;
      })
    );
    expect(months.size).toBeGreaterThanOrEqual(6);
  });

  it('contains at least 2 non-recurring noise transactions', () => {
    if (!result.ok) throw new Error('unreachable');
    const recurring = new Set([
      'netflix.com',
      'spotify',
      'ghostly gym membership',
      'flaky widgets inc',
    ]);
    const noise = result.transactions.filter(
      (t) => !recurring.has(t.description.toLowerCase())
    );
    expect(noise.length).toBeGreaterThanOrEqual(2);
  });

  it('detects exactly 3 subscriptions: gym, Netflix, Spotify (cost order)', () => {
    if (!result.ok) throw new Error('unreachable');
    const subs = detectSubscriptions(result.transactions);
    const ids = subs.map((s) => s.id);
    expect(subs).toHaveLength(3);
    expect(ids).toEqual(
      expect.arrayContaining(['netflix.com', 'spotify', 'ghostly gym membership'])
    );
    // Cost-descending order (Req 3.3)
    expect(subs.map((s) => s.monthlyCost)).toEqual([14.99, 6.49, 1.19]);
  });

  it('never detects the trap series (Flaky Widgets amount jump)', () => {
    if (!result.ok) throw new Error('unreachable');
    const ids = detectSubscriptions(result.transactions).map((s) => s.id);
    expect(ids).not.toContain('flaky widgets inc');
  });
});
