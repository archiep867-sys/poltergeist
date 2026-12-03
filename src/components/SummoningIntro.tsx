/**
 * "Summoning the spirits…" intro (magic layer 1).
 * 2-second percentage counter with a Skip button.
 * Skipped entirely for reduced-motion users.
 */

import { useEffect, useState } from 'react';

const DURATION_MS = 2000;

export function SummoningIntro({ onDone }: { onDone: () => void }) {
  const [percent, setPercent] = useState(0);

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      onDone();
      return;
    }

    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / DURATION_MS);
      setPercent(Math.round(p * 100));
      if (p < 1) raf = requestAnimationFrame(tick);
      else onDone();
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [onDone]);

  return (
    <div className="intro-overlay" role="dialog" aria-label="Loading">
      <div className="intro-card">
        <span className="intro-crystal" aria-hidden="true">☠</span>
        <p className="intro-title">AWAKENING THE DEAD…</p>
        <p className="intro-percent">{percent}%</p>
        <div className="intro-bar" aria-hidden="true">
          <div className="intro-bar-fill" style={{ width: `${percent}%` }} />
        </div>
        <button type="button" className="intro-skip" onClick={onDone}>
          Skip
        </button>
      </div>
    </div>
  );
}
