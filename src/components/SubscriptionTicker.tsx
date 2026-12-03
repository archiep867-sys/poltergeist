/**
 * Scrolling ticker of detected subscriptions (magic layer 3).
 * "Name ✦ $cost/mo ✦ …" — a seamless CSS marquee. Static under
 * reduced motion.
 */

import { useApp } from '../state/AppContext';
import { formatCost } from '../lib/cancel';

export function SubscriptionTicker() {
  const { sortedSubscriptions, state } = useApp();
  const hasData = state.transactions.length > 0;

  const items = hasData
    ? sortedSubscriptions.map(
        (sub) => `${sub.name} ✦ ${formatCost(sub.monthlyCost)}/mo`
      )
    : ['The graveyard sleeps ✦ summon your statement'];

  const line = items.join(' ✦ ') + ' ✦ ';

  return (
    <div className="ticker" aria-label="Detected subscriptions ticker">
      <div className="ticker-track">
        <span>{line}</span>
        <span aria-hidden="true">{line}</span>
      </div>
    </div>
  );
}
