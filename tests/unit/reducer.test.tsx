/**
 * Reducer + persistence tests (task 7.1).
 * Feature: poltergeist-subscription-graveyard
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import { addMonths } from '../../src/lib/dates';
import {
  appReducer,
  createInitialState,
  emptyState,
  EXORCISED_STORAGE_KEY,
  loadExorcisedState,
  saveExorcised,
  sortSubscriptions,
} from '../../src/state/reducer';
import { AppProvider, useApp } from '../../src/state/AppContext';
import type { AppState, Subscription, Transaction } from '../../src/state/types';

/** UTC midnight for an ISO date string. */
function utc(iso: string): number {
  return Date.parse(`${iso}T00:00:00Z`);
}

/**
 * Build a qualifying monthly series (drift 0, stable amount).
 * Uses addMonths so drift stays inside the 7-day band.
 */
function monthlySeries(
  name: string,
  amount: number,
  startIso: string,
  count: number
): Transaction[] {
  const out: Transaction[] = [];
  let date = utc(startIso);
  for (let i = 0; i < count; i++) {
    out.push({ date, description: name, amount });
    date = addMonths(date, 1);
  }
  return out;
}

/** Two clean series + a short (undetectable) group + noise. */
function sampleTransactions(): Transaction[] {
  return [
    ...monthlySeries('netflix', 15.99, '2024-01-05', 6),
    ...monthlySeries('spotify', 9.99, '2024-02-12', 5),
    { date: utc('2024-03-01'), description: 'ghostly gym', amount: 40 },
    { date: utc('2024-04-01'), description: 'ghostly gym', amount: 40 },
    { date: utc('2024-03-03'), description: 'coffee shop', amount: 4.5 },
    { date: utc('2024-03-05'), description: 'gas station', amount: 52.2 },
  ];
}

describe('reducer: SET_TRANSACTIONS', () => {
  it('recomputes subscriptions via detect + enrich', () => {
    const transactions = sampleTransactions();
    const next = appReducer(emptyState, {
      type: 'SET_TRANSACTIONS',
      transactions,
      skipped: 0,
    });

    expect(next.transactions).toHaveLength(transactions.length);
    expect(next.subscriptions).toHaveLength(2);

    const ids = next.subscriptions.map((s) => s.id).sort();
    expect(ids).toEqual(['netflix', 'spotify']);

    const netflix = next.subscriptions.find((s) => s.id === 'netflix')!;
    expect(netflix.monthlyCost).toBe(15.99);
    expect(netflix.durationMonths).toBe(5); // Jan 5 → Jun 5
    // enrichSubscriptions filled in curated steps (known service).
    expect(netflix.steps.length).toBeGreaterThan(0);
    expect(netflix.steps[0].toLowerCase()).toContain('netflix');

    // Detection output is already cost-desc; the derived selector agrees.
    expect(next.subscriptions[0].id).toBe('netflix');
  });

  it('clears any previous error', () => {
    const errored: AppState = { ...emptyState, error: 'bad file' };
    const next = appReducer(errored, {
      type: 'SET_TRANSACTIONS',
      transactions: sampleTransactions(),
      skipped: 0,
    });
    expect(next.error).toBeNull();
  });

  it('re-derives soulsSaved for already-exorcised ids', () => {
    const withFlag: AppState = { ...emptyState, exorcised: { netflix: true } };
    const next = appReducer(withFlag, {
      type: 'SET_TRANSACTIONS',
      transactions: sampleTransactions(),
      skipped: 0,
    });
    expect(next.exorcised['netflix']).toBe(true);
    expect(next.soulsSaved).toBe(15.99);
  });
});

describe('reducer: EXORCISE', () => {
  let state: AppState;

  beforeEach(() => {
    state = appReducer(emptyState, {
      type: 'SET_TRANSACTIONS',
      transactions: sampleTransactions(),
      skipped: 0,
    });
  });

  it('adds the monthly cost to soulsSaved exactly once (idempotence)', () => {
    const first = appReducer(state, { type: 'EXORCISE', id: 'netflix' });
    expect(first.exorcised['netflix']).toBe(true);
    expect(first.soulsSaved).toBe(15.99);

    // Repeated dispatches — by construction the state object is returned
    // unchanged after the first.
    const second = appReducer(first, { type: 'EXORCISE', id: 'netflix' });
    const third = appReducer(second, { type: 'EXORCISE', id: 'netflix' });
    expect(second).toBe(first); // same reference: pure no-op
    expect(third).toBe(first);
    expect(third.soulsSaved).toBe(15.99);
    expect(third.exorcised['netflix']).toBe(true);
  });

  it('sums costs across different subscriptions', () => {
    let s = appReducer(state, { type: 'EXORCISE', id: 'netflix' });
    s = appReducer(s, { type: 'EXORCISE', id: 'spotify' });
    expect(s.soulsSaved).toBeCloseTo(25.98, 10);
    expect(Object.keys(s.exorcised).sort()).toEqual(['netflix', 'spotify']);
  });

  it('is a no-op for unknown ids', () => {
    const next = appReducer(state, { type: 'EXORCISE', id: 'unknown' });
    expect(next).toBe(state);
    expect(next.soulsSaved).toBe(0);
  });

  it('leaves other subscriptions untouched', () => {
    const next = appReducer(state, { type: 'EXORCISE', id: 'spotify' });
    expect(next.exorcised['netflix']).toBeUndefined();
    expect(next.subscriptions).toHaveLength(state.subscriptions.length);
  });
});

describe('reducer: messages and errors', () => {
  it('SET_GUIDE_MESSAGE updates the guide message', () => {
    const next = appReducer(emptyState, {
      type: 'SET_GUIDE_MESSAGE',
      message: 'Boo.',
    });
    expect(next.guideMessage).toBe('Boo.');
  });

  it('SET_ERROR sets and clears the error', () => {
    const errored = appReducer(emptyState, {
      type: 'SET_ERROR',
      error: 'That file was a ghost.',
    });
    expect(errored.error).toBe('That file was a ghost.');
    const cleared = appReducer(errored, { type: 'SET_ERROR', error: null });
    expect(cleared.error).toBeNull();
  });
});

describe('sortSubscriptions selector', () => {
  it('sorts by monthly cost descending with id tiebreak', () => {
    const subs: Subscription[] = [
      {
        id: 'b-service',
        name: 'B',
        monthlyCost: 10,
        durationMonths: 3,
        transactions: [],
        steps: [],
      },
      {
        id: 'a-service',
        name: 'A',
        monthlyCost: 10,
        durationMonths: 3,
        transactions: [],
        steps: [],
      },
      {
        id: 'c-service',
        name: 'C',
        monthlyCost: 50,
        durationMonths: 3,
        transactions: [],
        steps: [],
      },
    ];
    const sorted = sortSubscriptions(subs);
    expect(sorted.map((s) => s.id)).toEqual([
      'c-service',
      'a-service',
      'b-service',
    ]);
    // Input untouched.
    expect(subs[0].id).toBe('b-service');
  });
});

describe('localStorage persistence', () => {
  beforeEach(() => {
    localStorage.clear();
  });
  afterEach(() => {
    localStorage.clear();
  });

  it('saveExorcised mirrors ids and soulsSaved', () => {
    const state = appReducer(emptyState, {
      type: 'SET_TRANSACTIONS',
      transactions: sampleTransactions(),
      skipped: 0,
    });
    const exorcised = appReducer(state, { type: 'EXORCISE', id: 'netflix' });
    saveExorcised(exorcised);

    const raw = localStorage.getItem(EXORCISED_STORAGE_KEY);
    expect(raw).not.toBeNull();
    const snapshot = JSON.parse(raw!);
    expect(snapshot.ids).toEqual(['netflix']);
    expect(snapshot.soulsSaved).toBe(15.99);
  });

  it('loadExorcisedState restores flags and re-derives costs from detection', () => {
    // Seed storage with a stale soulsSaved amount.
    localStorage.setItem(
      EXORCISED_STORAGE_KEY,
      JSON.stringify({ ids: ['netflix', 'gone-service'], soulsSaved: 999 })
    );

    const transactions = sampleTransactions();
    const subs = appReducer(emptyState, {
      type: 'SET_TRANSACTIONS',
      transactions,
      skipped: 0,
    }).subscriptions;

    const restored = loadExorcisedState(subs);
    // 'gone-service' no longer detected → dropped.
    expect(restored.exorcised).toEqual({ netflix: true });
    // Cost re-derived from the freshly detected subscription, not storage.
    expect(restored.soulsSaved).toBe(15.99);
  });

  it('returns blank state for missing or corrupt storage', () => {
    expect(loadExorcisedState([])).toEqual({ exorcised: {}, soulsSaved: 0 });
    localStorage.setItem(EXORCISED_STORAGE_KEY, 'not json{');
    expect(loadExorcisedState([])).toEqual({ exorcised: {}, soulsSaved: 0 });
    localStorage.setItem(EXORCISED_STORAGE_KEY, JSON.stringify({ ids: 5 }));
    expect(loadExorcisedState([])).toEqual({ exorcised: {}, soulsSaved: 0 });
  });

  it('createInitialState restores flags with unknown costs', () => {
    localStorage.setItem(
      EXORCISED_STORAGE_KEY,
      JSON.stringify({ ids: ['netflix'], soulsSaved: 15.99 })
    );
    const state = createInitialState();
    expect(state.exorcised).toEqual({ netflix: true });
    expect(state.soulsSaved).toBe(0); // no transactions yet
    expect(state.transactions).toEqual([]);
  });

  it('the provider mirrors exorcise state through its persistence effect', async () => {
    let dispatchRef: ((a: {
      type: 'EXORCISE';
      id: string;
    }) => void) | null = null;
    let flag: string | null = null;

    function Probe() {
      const { state, dispatch } = useApp();
      dispatchRef = dispatch;
      flag = state.exorcised['netflix'] ? 'exorcised' : 'pending';
      return (
        <div>
          <span data-testid="souls">{state.soulsSaved}</span>
          <span data-testid="flag">{flag}</span>
          <span data-testid="count">{state.subscriptions.length}</span>
        </div>
      );
    }

    await act(async () => {
      render(
        <AppProvider>
          <Probe />
        </AppProvider>
      );
    });

    const dispatchAny = dispatchRef as unknown as (a: unknown) => void;
    await act(async () => {
      dispatchAny({
        type: 'SET_TRANSACTIONS',
        transactions: sampleTransactions(),
        skipped: 0,
      });
    });
    await act(async () => {
      dispatchAny({ type: 'EXORCISE', id: 'netflix' });
    });

    // Effect flushed the mirror to localStorage.
    await waitFor(() => {
      const raw = localStorage.getItem(EXORCISED_STORAGE_KEY);
      expect(raw).not.toBeNull();
      const snapshot = JSON.parse(raw!);
      expect(snapshot.ids).toEqual(['netflix']);
      expect(snapshot.soulsSaved).toBe(15.99);
    });

    expect(screen.getByTestId('flag').textContent).toBe('exorcised');
    expect(screen.getByTestId('souls').textContent).toBe('15.99');
    expect(screen.getByTestId('count').textContent).toBe('2');
  });
});
