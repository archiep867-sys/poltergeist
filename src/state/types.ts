/**
 * Core domain types for Poltergeist.
 * See .kiro/specs/poltergeist-subscription-graveyard/design.md "Data Models".
 */

/** A single bank-statement row. */
export type Transaction = {
  /** UTC epoch milliseconds. */
  date: number;
  /** Raw description exactly as it appears in the CSV. */
  description: string;
  /** Positive = charge (debit). Credits are ignored by detection. */
  amount: number;
};

/** A detected recurring monthly charge. */
export type Subscription = {
  /** Stable identity: the normalized description. */
  id: string;
  /** Display name: most common raw description, title-cased. */
  name: string;
  /** Median amount of the group's transactions. */
  monthlyCost: number;
  /** (last.date - first.date) / 30.44 days, rounded. */
  durationMonths: number;
  /** Group members, sorted by date ascending. */
  transactions: Transaction[];
  /** Cancellation steps from cancel.ts (derived, not stored). */
  steps: string[];
};

/** Result of parsing a bank-statement CSV. */
export type ParseResult =
  | { ok: true; transactions: Transaction[]; skipped: number }
  | { ok: false; error: string };

/** The whole application state, owned by the reducer. */
export type AppState = {
  /** Raw parsed rows (order as parsed). */
  transactions: Transaction[];
  /** Derived by detectSubscriptions on SET_TRANSACTIONS. */
  subscriptions: Subscription[];
  /** Exorcise flags keyed by subscription id. */
  exorcised: Record<string, boolean>;
  /** Sum of monthly costs of exorcised subscriptions. */
  soulsSaved: number;
  /** Current Ghost Guide message. */
  guideMessage: string;
  /** Current error, if any. */
  error: string | null;
};

/** Actions consumed by the app reducer. */
export type Action =
  | { type: 'SET_TRANSACTIONS'; transactions: Transaction[]; skipped: number }
  | { type: 'EXORCISE'; id: string }
  | { type: 'SET_GUIDE_MESSAGE'; message: string }
  | { type: 'SET_ERROR'; error: string | null };
