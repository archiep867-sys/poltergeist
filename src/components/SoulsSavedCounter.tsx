/**
 * Souls saved counter — souls-panel wrapper with stats.
 */
import { useApp } from '../state/AppContext';
import { AnimatedCounter } from './AnimatedCounter';

export function SoulsSavedCounter() {
  const { state } = useApp();

  return (
    <div className="souls-panel" aria-label="Souls saved counter">
      <p className="souls-panel-label">Souls freed per month</p>
      <div className="souls-counter">
        <span className="souls-currency" aria-hidden="true">$</span>
        <AnimatedCounter value={state.soulsSaved} />
      </div>
      <span className="souls-caption">potential monthly savings</span>
    </div>
  );
}
