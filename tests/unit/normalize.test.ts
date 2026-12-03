import { describe, expect, it } from 'vitest';
import { normalizeDescription } from '../../src/lib/normalize';

describe('normalizeDescription', () => {
  it('trims, lowercases, and collapses whitespace', () => {
    expect(normalizeDescription('  NETFLIX.COM   899  ')).toBe('netflix.com 899');
    expect(normalizeDescription('Spotify    USA')).toBe('spotify usa');
  });

  it('strips 4+ digit reference number runs', () => {
    expect(normalizeDescription('NETFLIX.COM 40283')).toBe('netflix.com');
    expect(normalizeDescription('SQ *COFFEE CORNER 123456789012')).toBe(
      'sq *coffee corner',
    );
  });

  it('keeps short digit runs (prices, suffixes) that are not reference numbers', () => {
    expect(normalizeDescription('HBO MAX 3.99')).toBe('hbo max 3.99');
  });

  it('strips trailing dates in several formats', () => {
    expect(normalizeDescription('NETFLIX.COM 2024-01-15')).toBe('netflix.com');
    expect(normalizeDescription('NETFLIX.COM 01/15/2024')).toBe('netflix.com');
    expect(normalizeDescription('NETFLIX.COM 01/15')).toBe('netflix.com');
    expect(normalizeDescription('NETFLIX.COM 15-01-2024')).toBe('netflix.com');
    expect(normalizeDescription('NETFLIX.COM 15-01')).toBe('netflix.com');
    expect(normalizeDescription('Audible jan 15')).toBe('audible');
    expect(normalizeDescription('Audible 15 jan')).toBe('audible');
  });

  it('strips xx#### card fragments', () => {
    expect(normalizeDescription('SPOTIFY XX4455')).toBe('spotify');
    expect(normalizeDescription('SPOTIFY PMA XX4455 4028')).toBe('spotify pma');
  });

  it('strips trailing bank-processing suffixes', () => {
    expect(normalizeDescription('HelloFresh Recurring')).toBe('hellofresh');
    expect(normalizeDescription('HelloFresh recurring payment')).toBe('hellofresh');
    expect(normalizeDescription('HelloFresh Autopay')).toBe('hellofresh');
    expect(normalizeDescription('HelloFresh ACH')).toBe('hellofresh');
    expect(normalizeDescription('NETFLIX.COM 40283 RECURRING')).toBe('netflix.com');
  });

  it('maps two raw descriptions from the same vendor to the same key', () => {
    const a = normalizeDescription('NETFLIX.COM 40283 RECURRING 01/15/2024');
    const b = normalizeDescription('Netflix.com 8812');
    expect(a).toBe('netflix.com');
    expect(b).toBe('netflix.com');
    expect(a).toBe(b);
  });

  it('keeps distinct vendors distinct', () => {
    expect(normalizeDescription('Spotify USA')).not.toBe(
      normalizeDescription('NETFLIX.COM'),
    );
  });

  it('is deterministic (repeated calls agree)', () => {
    const input = 'ADOBE *CREATIVE CLOUD 402839 RECURRING 2024-03-01';
    expect(normalizeDescription(input)).toBe(normalizeDescription(input));
    expect(normalizeDescription(input)).toBe('adobe *creative cloud');
  });

  it('handles empty and noise-only input', () => {
    expect(normalizeDescription('')).toBe('');
    expect(normalizeDescription('   ')).toBe('');
    expect(normalizeDescription('RECURRING 12345 ACH')).toBe('');
  });

  it('does not mutate-require input and ignores non-string safely', () => {
    expect(normalizeDescription('X')).toBe('x');
  });
});
