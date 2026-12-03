/**
 * Shared upload/sample pipeline (tasks 12.1 / 12.2 wiring).
 * Feature: poltergeist-subscription-graveyard
 *
 * parseCsv → dispatch SET_TRANSACTIONS (or SET_ERROR) + guide message.
 * Used identically by the upload panel and the "Try sample data"
 * button (Req 7.1: the sample runs exactly the upload pipeline).
 * All browser-local; no network (Req 8).
 */

import type { Dispatch } from 'react';
import { parseCsv } from '../lib/csv';
import { detectSubscriptions } from '../lib/detect';
import { getMessage } from '../lib/messages';
import type { Action } from './types';

export function applyCsvText(text: string, dispatch: Dispatch<Action>): void {
  const result = parseCsv(text);

  if (!result.ok) {
    dispatch({ type: 'SET_ERROR', error: result.error });
    dispatch({ type: 'SET_GUIDE_MESSAGE', message: getMessage('invalidFile') });
    return;
  }

  dispatch({
    type: 'SET_TRANSACTIONS',
    transactions: result.transactions,
    skipped: result.skipped,
  });

  const count = detectSubscriptions(result.transactions).length;
  let message =
    count > 0
      ? getMessage('detected', { count })
      : getMessage('noSubscriptions');
  if (result.skipped > 0) {
    message += ' ' + getMessage('skippedRows', { count: result.skipped });
  }
  dispatch({ type: 'SET_GUIDE_MESSAGE', message });
}
