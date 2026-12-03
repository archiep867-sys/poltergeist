/**
 * Shared fast-check generators for the detection property tests (task 5.2).
 * Feature: poltergeist-subscription-graveyard
 *
 * A "scenario" embeds a handful of synthetic monthly series (valid and
 * invalid variants) among random noise transactions. Series descriptions
 * get a globally unique tag (`q0`, `q1`, ...) so their normalized ids can
 * never collide, and noise descriptions always start with "noise " so
 * they can never merge into a series group.
 */

import fc from 'fast-check';
import type { Transaction } from '../../src/state/types';
import { addMonths } from '../../src/lib/dates';
import { normalizeDescription } from '../../src/lib/normalize';

const DAY = 24 * 60 * 60 * 1000;

const SERIES_START_MIN = Date.UTC(2023, 0, 1);
const SERIES_START_MAX = Date.UTC(2024, 5, 1);
const NOISE_DATE_MIN = Date.UTC(2022, 0, 1);
const NOISE_DATE_MAX = Date.UTC(2025, 11, 28);

const VENDORS = [
  'netflix',
  'spotify',
  'adobe creative cloud',
  'ghostly gym',
  'flaky widgets',
  'hbo max',
  'nordvpn',
  'hellofresh',
  'audible',
  'dropbox',
];

/** A blueprint for a monthly charge series. */
export type SeriesSpec = {
  vendor: string;
  start: number;
  /** Day offsets from addMonths(prev, 1) for each charge after the first. */
  deltas: number[];
  /** Amount multipliers between consecutive charges (cents). */
  factors: number[];
  baseCents: number;
};

export type Series = {
  id: string;
  transactions: Transaction[];
};

export type Scenario = {
  transactions: Transaction[];
  valid: Series[];
  invalid: Series[];
};

const fcVendor = fc.constantFrom(...VENDORS);
const fcStart = fc.integer({ min: SERIES_START_MIN, max: SERIES_START_MAX });
const fcBaseCents = fc.integer({ min: 300, max: 40000 });
const fcLength = fc.integer({ min: 2, max: 11 });

/** Valid series: >= 3 charges, drift in [-7, 7], amount change <= ~10%. */
const fcValidSpec: fc.Arbitrary<SeriesSpec> = fcLength.chain((n) =>
  fc.record({
    vendor: fcVendor,
    start: fcStart,
    baseCents: fcBaseCents,
    deltas: fc.array(fc.integer({ min: -7, max: 7 }), {
      minLength: n,
      maxLength: n,
    }),
    factors: fc.array(fc.double({ min: 0.9, max: 1.1, noNaN: true }), {
      minLength: n,
      maxLength: n,
    }),
  })
);

/** Invalid via one drift of 8-30 days (exceeds the 7-day band). */
const fcDriftSpec: fc.Arbitrary<SeriesSpec> = fcValidSpec.chain((spec) =>
  fc
    .record({
      index: fc.nat(spec.deltas.length - 1),
      drift: fc.integer({ min: 8, max: 30 }),
      forward: fc.boolean(),
    })
    .map(({ index, drift, forward }) => {
      const deltas = [...spec.deltas];
      deltas[index] = forward ? drift : -drift;
      return { ...spec, deltas };
    })
);

/** Invalid via one > 20% amount jump between consecutive charges. */
const fcJumpSpec: fc.Arbitrary<SeriesSpec> = fcValidSpec.chain((spec) =>
  fc
    .nat(spec.factors.length - 1)
    .map((index) => {
      const factors = [...spec.factors];
      factors[index] = 1.4; // 40% jump, far past the 20% ceiling
      return { ...spec, factors };
    })
);

/** Invalid via too few charges (1 or 2). */
const fcShortSpec: fc.Arbitrary<SeriesSpec> = fc
  .record({
    vendor: fcVendor,
    start: fcStart,
    baseCents: fcBaseCents,
  })
  .chain((base) =>
    fc
      .integer({ min: 0, max: 1 })
      .chain((n) =>
        fc.record({
          vendor: fc.constant(base.vendor),
          start: fc.constant(base.start),
          baseCents: fc.constant(base.baseCents),
          deltas: fc.array(fc.integer({ min: -7, max: 7 }), {
            minLength: n,
            maxLength: n,
          }),
          factors: fc.array(fc.double({ min: 0.9, max: 1.1, noNaN: true }), {
            minLength: n,
            maxLength: n,
          }),
        })
      )
  );

const fcInvalidSpec = fc.oneof(fcDriftSpec, fcJumpSpec, fcShortSpec);

/** Noise transaction: description can never collide with a series id. */
const fcNoiseTransaction: fc.Arbitrary<Transaction> = fc.record({
  date: fc.integer({ min: NOISE_DATE_MIN, max: NOISE_DATE_MAX }),
  blob: fc
    .array(fc.constantFrom('a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'), {
      minLength: 3,
      maxLength: 10,
    })
    .map((chars) => chars.join('')),
  amountCents: fc.integer({ min: 1, max: 90000 }),
}).map(({ date, blob, amountCents }) => ({
  date,
  description: `noise ${blob}`,
  amount: amountCents / 100,
}));

/** Instantiate a spec as concrete transactions with a unique description. */
function buildSeries(spec: SeriesSpec, tag: string): Series {
  const description = `${spec.vendor} ${tag}`;
  const transactions: Transaction[] = [];
  let date = spec.start;
  let cents = spec.baseCents;
  transactions.push({ date, description, amount: cents / 100 });
  for (let i = 0; i < spec.deltas.length; i++) {
    date = addMonths(date, 1) + spec.deltas[i] * DAY;
    cents = Math.max(200, Math.round(cents * spec.factors[i]));
    transactions.push({ date, description, amount: cents / 100 });
  }
  return { id: normalizeDescription(description), transactions };
}

export function buildScenario(
  validSpecs: SeriesSpec[],
  invalidSpecs: SeriesSpec[],
  noise: Transaction[]
): Scenario {
  let k = 0;
  const valid = validSpecs.map((s) => buildSeries(s, `q${k++}`));
  const invalid = invalidSpecs.map((s) => buildSeries(s, `q${k++}`));
  const transactions = [
    ...valid.flatMap((s) => s.transactions),
    ...invalid.flatMap((s) => s.transactions),
    ...noise,
  ];
  return { transactions, valid, invalid };
}

/** A scenario of valid + invalid series embedded in noise. */
export const fcScenario: fc.Arbitrary<Scenario> = fc
  .record({
    validSpecs: fc.array(fcValidSpec, { minLength: 1, maxLength: 4 }),
    invalidSpecs: fc.array(fcInvalidSpec, { minLength: 1, maxLength: 3 }),
    noise: fc.array(fcNoiseTransaction, { maxLength: 20 }),
  })
  .map(({ validSpecs, invalidSpecs, noise }) =>
    buildScenario(validSpecs, invalidSpecs, noise)
  );

/**
 * A single valid series whose payment date slides 1-7 days later each
 * month (the headline "drifting a few days per month" case), plus noise.
 */
export const fcDriftingScenario: fc.Arbitrary<Scenario> = fc
  .record({
    spec: fcLength.chain((n) =>
      fc.record({
        vendor: fcVendor,
        start: fcStart,
        baseCents: fcBaseCents,
        deltas: fc.array(fc.integer({ min: 1, max: 7 }), {
          minLength: n,
          maxLength: n,
        }),
        factors: fc.array(fc.double({ min: 0.95, max: 1.05, noNaN: true }), {
          minLength: n,
          maxLength: n,
        }),
      })
    ),
    noise: fc.array(fcNoiseTransaction, { maxLength: 15 }),
  })
  .map(({ spec, noise }) => buildScenario([spec], [], noise));

/** Deterministic seeded Fisher-Yates shuffle (mulberry32 PRNG). */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Shuffled copy of `arr`, seeded so permutations are reproducible. */
export function shuffled<T>(arr: readonly T[], seed: number): T[] {
  const rng = mulberry32(seed);
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
