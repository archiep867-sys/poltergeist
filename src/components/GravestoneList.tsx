/**
 * Gravestone list with rising animation and drifting fog
 * (magic layer 4). Cards rise staggered via --stagger.
 */

import { useApp } from '../state/AppContext';
import { GravestoneCard } from './GravestoneCard';

export function GravestoneList() {
  const { sortedSubscriptions } = useApp();

  return (
    <div className="cemetery">
      <div className="fog" aria-hidden="true">
        <span />
        <span />
      </div>
      <section className="gravestone-list" aria-label="Detected subscriptions">
        {sortedSubscriptions.map((subscription, index) => (
          <GravestoneCard
            key={subscription.id}
            subscription={subscription}
            index={index}
          />
        ))}
      </section>
    </div>
  );
}
