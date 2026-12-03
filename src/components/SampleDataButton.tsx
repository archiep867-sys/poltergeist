/**
 * "Try sample data" button (task 12.1).
 * Runs the exact upload pipeline with SAMPLE_CSV (Req 7.1).
 */

import { useApp } from '../state/AppContext';
import { applyCsvText } from '../state/csvActions';
import { SAMPLE_CSV } from '../lib/sample';

export function SampleDataButton() {
  const { dispatch } = useApp();

  return (
    <button
      type="button"
      className="sample-button"
      onClick={() => applyCsvText(SAMPLE_CSV, dispatch)}
    >
      + Try Sample Data
    </button>
  );
}
