/**
 * Pure app reducer + persistence helpers (task 7.1).
 * Feature: poltergeist-subscription-graveyard
 *
 * The reducer is a pure function: no I/O, no localStorage, no Date.now.
 * Persistence of the exorcise state happens in helpers (saveExorcised /
 * loadExorcisedState) called from the AppContext provider middleware —
 * never inside the reducer itself.
 * See design.md "State (src/state/reducer.ts)".
 */

import { enrichSubscriptions } from '../lib/cancel';
import { detectSubscriptions } from '../lib/detect';
import type { Action, AppState, Subscription } from './types';

/** localStorage key for the mirrored exorcise state. */
export const EXORCISED_STORAGE_KEY = 'poltergeist.exorcised';

/** Shape persisted to localStorage: ids + soulsSaved snapshot. */
export type ExorcisedSnapshot = {
  ids: string[];
  soulsSaved: number;
};

/** The blank app state. Persistence layers layer on top of this. */
export const emptyState: AppState = {
  transactions: [],
  subscriptions: [],
  exorcised: {},
  soulsSaved: 0,
  guideMessage: '',
  error: null,
};

/** Round to cents to keep soulsSaved free of float dust. */
function toCents(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Selector: subscriptions sorted by monthly cost descending, ties broken
 * by id ascending (Req 3.3, design Property 8). Returns a new array;
 * never mutates the input.
 */
export function sortSubscriptions(
  subscriptions: Subscription[]
): Subscription[] {
  return [...subscriptions].sort((a, b) => {
    if (b.monthlyCost !== a.monthlyCost) return b.monthlyCost - a.monthlyCost;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

/**
 * Sum of monthly costs of subscriptions whose id is flagged in
 * `exorcised`. Used to (re)derive soulsSaved from live detection
 * results so stale amounts never persist.
 */
function deriveSoulsSaved(
  subscriptions: Subscription[],
  exorcised: Record<string, boolean>
): number {
  let sum = 0;
  for (const sub of subscriptions) {
    if (exorcised[sub.id]) sum += sub.monthlyCost;
  }
  return toCents(sum);
}

/**
 * The pure app reducer.
 *
 * SET_TRANSACTIONS recomputes subscriptions via detectSubscriptions +
 * enrichSubscriptions and re-derives soulsSaved from the current
 * exorcise flags (so a restored flag has its cost re-derived from
 * fresh detection, not from stale storage).
 *
 * EXORCISE is idempotent by construction: an already-exorcised id (or
 * an id with no detected subscription) returns the same state object.
 */
export function appReducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'SET_TRANSACTIONS': {
      const detected = enrichSubscriptions(
        detectSubscriptions(action.transactions)
      );
      return {
        ...state,
        transactions: action.transactions,
        subscriptions: detected,
        soulsSaved: deriveSoulsSaved(detected, state.exorcised),
        error: null,
      };
    }

    case 'EXORCISE': {
      if (state.exorcised[action.id]) return state;
      const sub = state.subscriptions.find((s) => s.id === action.id);
      if (!sub) return state;
      return {
        ...state,
        exorcised: { ...state.exorcised, [action.id]: true },
        soulsSaved: toCents(state.soulsSaved + sub.monthlyCost),
      };
    }

    case 'SET_GUIDE_MESSAGE':
      return { ...state, guideMessage: action.message };

    case 'SET_ERROR':
      return { ...state, error: action.error };

    default:
      return state;
  }
}

/**
 * Mirror the exorcise state to localStorage.
 * Best-effort: a throw (private mode, quota, SSR) is swallowed — the
 * app keeps working with in-memory state only (design "Error Handling").
 */
export function saveExorcised(state: AppState): void {
  try {
    const snapshot: ExorcisedSnapshot = {
      ids: Object.keys(state.exorcised).filter((id) => state.exorcised[id]),
      soulsSaved: state.soulsSaved,
    };
    localStorage.setItem(
      EXORCISED_STORAGE_KEY,
      JSON.stringify(snapshot)
    );
  } catch {
    // Persistence unavailable — non-fatal by design.
  }
}

/**
 * Restore the exorcise state from localStorage.
 *
 * `subscriptions` are the freshly detected subscriptions (may be empty
 * during app bootstrap, before any upload). Ids in the snapshot that no
 * longer correspond to a detected subscription are dropped, and
 * soulsSaved is re-derived from the detected monthly costs, so stale
 * amounts never survive a restore. Returns a blank state on any
 * storage/parse failure.
 */
export function loadExorcisedState(
  subscriptions: Subscription[] = []
): { exorcised: Record<string, boolean>; soulsSaved: number } {
  try {
    const raw = localStorage.getItem(EXORCISED_STORAGE_KEY);
    if (raw === null) return { exorcised: {}, soulsSaved: 0 };

    const parsed = JSON.parse(raw) as Partial<ExorcisedSnapshot>;
    if (
      parsed === null ||
      typeof parsed !== 'object' ||
      !Array.isArray(parsed.ids)
    ) {
      return { exorcised: {}, soulsSaved: 0 };
    }

    const known = new Set(subscriptions.map((s) => s.id));
    // At bootstrap (no detected subscriptions yet) every stored id is
    // restored; its cost is re-derived on the next SET_TRANSACTIONS.
    // After an upload, ids that no longer match a detected subscription
    // are dropped so stale amounts never survive.
    const knownId = (id: unknown): id is string =>
      typeof id === 'string' && (subscriptions.length === 0 || known.has(id));

    const exorcised: Record<string, boolean> = {};
    for (const id of parsed.ids) {
      if (knownId(id)) exorcised[id] = true;
    }
    return { exorcised, soulsSaved: deriveSoulsSaved(subscriptions, exorcised) };
  } catch {
    return { exorcised: {}, soulsSaved: 0 };
  }
}

/**
 * Initial state factory used by the provider: restores exorcise flags
 * (costs unknown until the first SET_TRANSACTIONS re-derives them).
 */
export function createInitialState(): AppState {
  const { exorcised } = loadExorcisedState([]);
  return { ...emptyState, exorcised };
}
