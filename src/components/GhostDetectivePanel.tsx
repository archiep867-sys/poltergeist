/**
 * Ghost Detective investigation panel.
 * Opens as a drawer when "Investigate" is clicked on a gravestone card.
 * Derives all data from actual transaction history — nothing hardcoded.
 */

import { useEffect, useRef } from 'react';
import type { Subscription } from '../state/types';
import { investigateSubscription } from '../lib/investigate';
import { classifySubscription } from '../lib/classify';
import { formatCost } from '../lib/cancel';
import { useApp } from '../state/AppContext';
import { getMessage } from '../lib/messages';

function fmtDate(ms: number): string {
  return new Date(ms).toLocaleDateString('en-GB', {
    year: 'numeric', month: 'short', day: 'numeric',
  });
}

export function GhostDetectivePanel({
  subscription,
  onClose,
}: {
  subscription: Subscription;
  onClose: () => void;
}) {
  const { dispatch } = useApp();
  const closeRef = useRef<HTMLButtonElement>(null);
  const report = investigateSubscription(subscription);
  const classification = classifySubscription(subscription);

  // Focus close button on open
  useEffect(() => {
    closeRef.current?.focus();
    dispatch({ type: 'SET_GUIDE_MESSAGE', message: 'Time to interrogate this ghost. Let\'s see the evidence.' });
  }, [dispatch]);

  // Escape to close
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  function handleAccept() {
    if (report.recommendation === 'exorcise') {
      dispatch({ type: 'EXORCISE', id: subscription.id });
      dispatch({ type: 'SET_GUIDE_MESSAGE', message: getMessage('exorcised', { name: subscription.name }) });
    }
    onClose();
  }

  const confidencePct = Math.round(report.confidenceScore * 100);

  return (
    <div
      className="gd-panel"
      role="dialog"
      aria-modal="true"
      aria-label={`Investigation: ${subscription.name}`}
    >
      <div className="gd-header">
        <span className="gd-icon" aria-hidden="true">🔍</span>
        <div>
          <h2 className="gd-title">Ghost Detective</h2>
          <p className="gd-subtitle">{subscription.name}</p>
        </div>
        <button
          ref={closeRef}
          className="gd-close"
          onClick={onClose}
          aria-label="Close investigation"
        >✕</button>
      </div>

      {/* Classification */}
      <div className={`gd-classification gd-class--${classification.category}`}>
        <span className="gd-class-label">{classification.category.replace(/-/g, ' ')}</span>
        <span className="gd-risk-label">Risk: {classification.riskLevel}</span>
        <p className="gd-class-explanation">{classification.explanation}</p>
      </div>

      {/* Evidence: raw transactions */}
      <div className="gd-section">
        <h3 className="gd-section-title">📋 Raw Evidence ({subscription.transactions.length} transactions)</h3>
        <div className="gd-evidence-list">
          {[...subscription.transactions]
            .sort((a, b) => a.date - b.date)
            .map((t, i) => (
              <div key={i} className="gd-evidence-row">
                <span className="gd-ev-date">{fmtDate(t.date)}</span>
                <span className="gd-ev-desc">{t.description}</span>
                <span className="gd-ev-amount">{formatCost(t.amount)}</span>
              </div>
            ))}
        </div>
      </div>

      {/* Cycle analysis */}
      {report.cycles.length > 0 && (
        <div className="gd-section">
          <h3 className="gd-section-title">📅 Recurrence Pattern</h3>
          <div className="gd-cycle-list">
            {report.cycles.map((c, i) => (
              <div key={i} className={`gd-cycle-row ${c.driftPassed && c.amountPassed ? 'gd-cycle--ok' : 'gd-cycle--warn'}`}>
                <span>{fmtDate(c.next.date)}</span>
                <span>Drift: {c.driftDays}d</span>
                <span>Δ amt: {(c.amountChangePct * 100).toFixed(1)}%</span>
                <span>{c.driftPassed && c.amountPassed ? '✓' : '⚠'}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Confidence */}
      <div className="gd-section">
        <h3 className="gd-section-title">🎯 Detection Confidence: {confidencePct}%</h3>
        <div className="gd-confidence-track">
          <div
            className="gd-confidence-fill"
            style={{ width: `${confidencePct}%` }}
            aria-label={`${confidencePct}% confidence`}
          />
        </div>
        <p className="gd-confidence-text">{report.confidenceExplanation}</p>
        {report.classificationRules.length > 0 && (
          <ul className="gd-rules-list">
            {report.classificationRules.map(r => <li key={r}>✓ {r}</li>)}
          </ul>
        )}
        {report.uncertainties.length > 0 && (
          <ul className="gd-uncertainty-list">
            {report.uncertainties.map(u => <li key={u}>⚠ {u}</li>)}
          </ul>
        )}
      </div>

      {/* Recommendation */}
      <div className={`gd-recommendation gd-rec--${report.recommendation}`}>
        <strong>Recommendation: </strong>
        {report.recommendation === 'exorcise' && 'Exorcise it'}
        {report.recommendation === 'keep' && 'Keep watching'}
        {report.recommendation === 'investigate-further' && 'Needs more investigation'}
        <p className="gd-rec-reason">{report.recommendationReason}</p>

        <div className="gd-actions">
          {report.recommendation === 'exorcise' && (
            <button className="gd-btn gd-btn--exorcise" onClick={handleAccept}>
              ⛧ Accept — Exorcise Now
            </button>
          )}
          <button className="gd-btn gd-btn--close" onClick={onClose}>
            Close Investigation
          </button>
        </div>
      </div>
    </div>
  );
}
