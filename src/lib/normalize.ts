/**
 * Description normalization for recurrence grouping.
 *
 * Two raw bank descriptions from the same vendor must normalize to the
 * same key, regardless of reference numbers, trailing dates, card
 * fragments, or bank suffix noise. Pure and deterministic.
 */

/**
 * Tokens that are pure bank-processing noise when they appear at the
 * end of a description.
 */
const SUFFIX_NOISE = new Set([
  'recurring',
  'recurring payment',
  'autopay',
  'auto pay',
  'ach',
  'ach debit',
  'payment',
  'purchase',
  'pmt',
]);

/**
 * A trailing token that looks like a date:
 *  - 2024-01-15            (ISO)
 *  - 01/15/2024, 01/15     (US)
 *  - 15-01-2024, 15-01     (EU)
 */
const DATE_TOKEN =
  /^\d{0,4}[-/]\d{1,2}[-/]\d{1,4}$|^\d{4}-\d{1,2}-\d{1,2}$|^\d{1,2}[-/]\d{1,2}$/;

/** Trailing month-name token: "jan", "january", "jan." */
const MONTH_TOKEN = /^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?$/;

/** Trailing 1-2 digit day-of-month token (only stripped next to a month token). */
const DAY_TOKEN = /^\d{1,2}$/;

/** Card fragments like xx1234 or x1234. */
const CARD_FRAGMENT = /\bxx?\d{2,}\b/g;

/**
 * Normalize a raw transaction description into a stable grouping key.
 *
 * Steps:
 *  1. trim, lowercase, collapse internal whitespace
 *  2. drop card fragments (xx1234)
 *  3. drop trailing date-like tokens (and "jan 15" style pairs)
 *  4. drop 4+ digit reference-number runs inside remaining tokens
 *  5. drop trailing bank-processing suffixes (recurring, autopay, ach, ...)
 *
 * Returns a lowercase, single-spaced string. Empty string is possible for
 * input that is pure noise.
 */
export function normalizeDescription(input: string): string {
  if (typeof input !== 'string') return '';

  let text = input.trim().toLowerCase().replace(/\s+/g, ' ');

  // Card fragments (xx#### / x####) — anywhere.
  text = text.replace(CARD_FRAGMENT, ' ').replace(/\s+/g, ' ').trim();

  // Work on tokens for trailing-noise stripping.
  const tokens: string[] = text.split(' ').filter(Boolean);

  // Strip trailing bank suffixes first so "recurring 01/15" also clears.
  while (tokens.length > 0 && SUFFIX_NOISE.has(tokens[tokens.length - 1])) {
    tokens.pop();
  }

  // Strip trailing date-like tokens, including "jan 15" / "15 jan" pairs.
  while (tokens.length > 0) {
    const last = tokens[tokens.length - 1];
    const prev = tokens.length >= 2 ? tokens[tokens.length - 2] : undefined;

    if (DATE_TOKEN.test(last)) {
      tokens.pop();
      continue;
    }
    const lastIsDayOrYear = DAY_TOKEN.test(last) || /^\d{4}$/.test(last);
    const prevIsDayOrYear =
      prev !== undefined && (DAY_TOKEN.test(prev) || /^\d{4}$/.test(prev));

    // "netflix jan 15" / "netflix jan 15 2024" (pop the year too on next pass)
    if (prev !== undefined && MONTH_TOKEN.test(last) && prevIsDayOrYear) {
      tokens.pop();
      tokens.pop();
      continue;
    }
    // "netflix jan 15" written "netflix 15 jan"
    if (prev !== undefined && MONTH_TOKEN.test(prev) && lastIsDayOrYear) {
      tokens.pop();
      tokens.pop();
      continue;
    }
    break;
  }

  // Remove 4+ digit reference runs inside remaining tokens; drop emptied tokens.
  const cleaned = tokens
    .map((t) => t.replace(/\d{4,}/g, ''))
    .map((t) => t.trim())
    .filter((t) => t.length > 0);

  // Suffixes may re-surface once reference numbers are gone
  // (e.g. "netflix 40283 recurring" → tokens end with "recurring").
  while (cleaned.length > 0 && SUFFIX_NOISE.has(cleaned[cleaned.length - 1])) {
    cleaned.pop();
  }

  return cleaned.join(' ');
}
