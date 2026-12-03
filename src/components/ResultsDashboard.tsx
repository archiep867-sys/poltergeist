/**
 * ResultsDashboard — shown immediately after upload.
 * Shows transaction count, subscription count, and financial totals.
 */

import { useApp } from '../state/AppContext';
import { calcDrainStats } from '../lib/calc';

function fmt(n: number): string {
  return '$' + n.toFixed(2);
}

export function ResultsDashboard() {
  const { state, sortedSubscriptions } = useApp();
  if (state.transactions.length === 0) return null;

  const stats = calcDrainStats(sortedSubscriptions.filter(s => !state.exorcised[s.id]));
  const exorcisedCount = Object.values(state.exorcised).filter(Boolean).length;
  const potentialSavings = sortedSubscriptions
    .filter(s => !state.exorcised[s.id])
    .reduce((sum, s) => sum + s.monthlyCost, 0);

  return (
    <section className="results-dashboard" aria-label="Upload results">
      <h2 className="results-title">— SÉANCE RESULTS —</h2>

      <div className="results-stats-grid">
        <div className="stat-card">
          <span className="stat-number">{state.transactions.length}</span>
          <span className="stat-label">Transactions Analysed</span>
        </div>
        <div className="stat-card stat-card--highlight">
          <span className="stat-number">{sortedSubscriptions.length}</span>
          <span className="stat-label">Zombies Detected</span>
        </div>
        <div className="stat-card">
          <span className="stat-number">{fmt(stats.totalMonthly)}</span>
          <span className="stat-label">Monthly Drain</span>
        </div>
        <div className="stat-card">
          <span className="stat-number">{fmt(stats.totalAnnual)}</span>
          <span className="stat-label">Annual Drain</span>
        </div>
        <div className="stat-card">
          <span className="stat-number">{fmt(potentialSavings)}</span>
          <span className="stat-label">Potential Monthly Savings</span>
        </div>
        <div className="stat-card">
          <span className="stat-number">{exorcisedCount}</span>
          <span className="stat-label">Exorcised</span>
        </div>
      </div>

      {state.subscriptions.length === 0 && (
        <div className="results-empty">
          <p>No recurring subscriptions detected in {state.transactions.length} transactions.</p>
          <p className="results-hint">
            The detector looks for 3+ charges from the same merchant at ~monthly intervals (±7 days) with stable amounts (±20%). If your subscriptions use different merchant names each time, they may not be grouped.
          </p>
        </div>
      )}
    </section>
  );
}
