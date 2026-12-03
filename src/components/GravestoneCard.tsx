/**
 * Gravestone card — full-featured subscription tombstone.
 * Shows: name, cost, duration, classification badge, confidence,
 * price-change warning, renewal estimate, transaction history (collapsed),
 * cancellation steps, copy button, Investigate button, Exorcise button.
 */

import { useState } from 'react';
import type { CSSProperties } from 'react';
import type { Subscription } from '../state/types';
import { useApp } from '../state/AppContext';
import { cancellationMessage, formatCost } from '../lib/cancel';
import { getMessage } from '../lib/messages';
import { playWhoosh } from '../effects/whoosh';
import { classifySubscription } from '../lib/classify';
import { detectPriceChanges, estimateNextPayment } from '../lib/creep';
import { GhostDetectivePanel } from './GhostDetectivePanel';

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* fall through */ }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.cssText = 'position:fixed;opacity:0;';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch { return false; }
}

function fmtDate(ms: number): string {
  return new Date(ms).toLocaleDateString('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric',
  });
}

const CATEGORY_ICONS: Record<string, string> = {
  'active': '●',
  'potentially-forgotten': '💤',
  'price-increased': '📈',
  'duplicate': '⚠',
  'unusual-payment': '❓',
  'needs-investigation': '🔍',
};

export function GravestoneCard({
  subscription,
  index = 0,
}: {
  subscription: Subscription;
  index?: number;
}) {
  const { state, dispatch } = useApp();
  const [copied, setCopied] = useState(false);
  const [flashing, setFlashing] = useState(false);
  const [investigating, setInvestigating] = useState(false);
  const isExorcised = state.exorcised[subscription.id] === true;

  const classification = classifySubscription(subscription);
  const priceChanges = detectPriceChanges(subscription);
  const renewal = estimateNextPayment(subscription);
  const confidencePct = Math.round(
    Math.min(1, Math.max(0, subscription.transactions.length / 6)) * 100
  );
  const annualCost = subscription.monthlyCost * 12;

  async function onCopy(): Promise<void> {
    const ok = await copyToClipboard(cancellationMessage(subscription));
    if (ok) {
      setCopied(true);
      dispatch({ type: 'SET_GUIDE_MESSAGE', message: getMessage('copied') });
      window.setTimeout(() => setCopied(false), 2500);
    }
  }

  function onExorcise(): void {
    dispatch({ type: 'EXORCISE', id: subscription.id });
    dispatch({ type: 'SET_GUIDE_MESSAGE', message: getMessage('exorcised', { name: subscription.name }) });
    playWhoosh();
    setFlashing(true);
    window.dispatchEvent(new CustomEvent('poltergeist:exorcise'));
    window.setTimeout(() => setFlashing(false), 700);
  }

  const cardClass = [
    'gravestone',
    isExorcised ? 'exorcised' : '',
    flashing ? 'flash' : '',
    `gravestone--${classification.category}`,
  ].filter(Boolean).join(' ');

  return (
    <>
      <article
        className={cardClass}
        style={{ '--stagger': String(index) } as CSSProperties}
        aria-label={`Subscription: ${subscription.name}`}
      >
        <span className="gravestone-cross" aria-hidden="true">✝</span>

        {/* Classification badge */}
        <div className={`gravestone-badge gravestone-badge--${classification.category}`}>
          <span>{CATEGORY_ICONS[classification.category]}</span>
          <span>{classification.category.replace(/-/g, ' ')}</span>
        </div>

        <h3 className="gravestone-name">{subscription.name}</h3>
        <p className="gravestone-cost">{formatCost(subscription.monthlyCost)} / month</p>
        <p className="gravestone-annual">{formatCost(annualCost)} / year</p>
        <p className="gravestone-duration">
          {subscription.durationMonths} month{subscription.durationMonths === 1 ? '' : 's'} of haunting
        </p>

        {/* Confidence */}
        <div className="gravestone-confidence" title={`Detection confidence: ${confidencePct}%`}>
          <div className="confidence-bar">
            <div className="confidence-fill" style={{ width: `${confidencePct}%` }} />
          </div>
          <span className="confidence-label">{confidencePct}% confidence</span>
        </div>

        {/* Price change warning */}
        {priceChanges.length > 0 && (
          <div className="gravestone-price-alert">
            📈 Price changed {priceChanges.length}×
            {priceChanges.length > 0 && (
              <span> (last: {priceChanges[priceChanges.length - 1].absoluteDelta > 0 ? '+' : ''}{formatCost(priceChanges[priceChanges.length - 1].absoluteDelta)})</span>
            )}
          </div>
        )}

        {/* Renewal estimate */}
        <div className={`gravestone-renewal ${renewal.isApproaching ? 'gravestone-renewal--soon' : ''}`}>
          {renewal.daysUntil >= 0
            ? `~${renewal.daysUntil} days until next charge (est.)`
            : `Last charged ${Math.abs(renewal.daysUntil)} days ago`}
        </div>

        {/* Transaction history */}
        <details className="gravestone-history">
          <summary>Transaction history ({subscription.transactions.length})</summary>
          <div className="history-list">
            {[...subscription.transactions]
              .sort((a, b) => b.date - a.date)
              .map((t, i) => (
                <div key={i} className="history-row">
                  <span>{fmtDate(t.date)}</span>
                  <span>{formatCost(t.amount)}</span>
                </div>
              ))}
          </div>
        </details>

        {/* Cancellation steps */}
        <details className="cancel-steps">
          <summary>How to cancel</summary>
          <ol>
            {subscription.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <button type="button" className="copy-button" onClick={() => void onCopy()}>
            {copied ? '✓ Copied' : 'Copy cancellation message'}
          </button>
        </details>

        {/* Actions */}
        <div className="gravestone-actions">
          <button
            type="button"
            className="investigate-button"
            onClick={() => setInvestigating(true)}
          >
            🔍 Investigate
          </button>

          {isExorcised ? (
            <p className="exorcised-label" role="status">☠ BANISHED</p>
          ) : (
            <button type="button" className="exorcise-button" onClick={onExorcise}>
              ⛧ Exorcise
            </button>
          )}
        </div>
      </article>

      {investigating && (
        <div className="gd-overlay" onClick={e => { if (e.target === e.currentTarget) setInvestigating(false); }}>
          <GhostDetectivePanel
            subscription={subscription}
            onClose={() => setInvestigating(false)}
          />
        </div>
      )}
    </>
  );
}
