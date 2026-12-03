/**
 * App context + provider (task 7.1).
 * Feature: poltergeist-subscription-graveyard
 *
 * The provider owns the useReducer store and mirrors the exorcise
 * state to localStorage via an effect (the "middleware" that keeps the
 * reducer itself pure). useApp() exposes { state, dispatch, sorted }.
 */

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  type Dispatch,
  type ReactNode,
} from 'react';
import type { Action, AppState, Subscription } from './types';
import {
  appReducer,
  createInitialState,
  saveExorcised,
  sortSubscriptions,
} from './reducer';

export type AppContextValue = {
  state: AppState;
  dispatch: Dispatch<Action>;
  /** Subscriptions sorted cost-descending, id tiebreak (Req 3.3). */
  sortedSubscriptions: Subscription[];
};

const AppContext = createContext<AppContextValue | null>(null);

/**
 * Persist the exorcise state whenever it changes. Placed in an effect,
 * not in the reducer, so the reducer stays pure.
 */
function useExorcisePersistence(state: AppState): void {
  const exorciseKey = JSON.stringify(state.exorcised);
  useEffect(() => {
    saveExorcised(state);
    // soulsSaved is fully derived from exorcised + subscriptions, so
    // keying on the exorcised map (and subscriptions) is sufficient.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exorciseKey, state.soulsSaved, state.subscriptions.length]);
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(appReducer, undefined, createInitialState);

  useExorcisePersistence(state);

  const value = useMemo<AppContextValue>(
    () => ({
      state,
      dispatch,
      sortedSubscriptions: sortSubscriptions(state.subscriptions),
    }),
    [state]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

/** Access the app store. Throws when used outside AppProvider. */
export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (ctx === null) {
    throw new Error('useApp must be used within AppProvider');
  }
  return ctx;
}
