/**
 * Ghostly purple sparkle trail following the cursor (magic layer 2).
 * Pure DOM + CSS; disabled for reduced-motion users.
 */

import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';

type Sparkle = {
  id: number;
  x: number;
  y: number;
  drift: number;
  size: number;
};

const MAX_SPARKLES = 24;
const SPAWN_INTERVAL_MS = 45;
const SPARKLE_LIFE_MS = 700;

export function SparkleTrail() {
  const [sparkles, setSparkles] = useState<Sparkle[]>([]);
  const lastSpawn = useRef(0);
  const nextId = useRef(0);

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    const timers = new Set<number>();

    function onPointerMove(event: PointerEvent): void {
      const now = performance.now();
      if (now - lastSpawn.current < SPAWN_INTERVAL_MS) return;
      lastSpawn.current = now;

      const sparkle: Sparkle = {
        id: ++nextId.current,
        x: event.clientX,
        y: event.clientY,
        drift: Math.random() * 24 - 12,
        size: 6 + Math.random() * 8,
      };
      setSparkles((prev) => [...prev.slice(-(MAX_SPARKLES - 1)), sparkle]);

      const timer = window.setTimeout(() => {
        setSparkles((prev) => prev.filter((s) => s.id !== sparkle.id));
        timers.delete(timer);
      }, SPARKLE_LIFE_MS);
      timers.add(timer);
    }

    window.addEventListener('pointermove', onPointerMove);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      for (const timer of timers) window.clearTimeout(timer);
    };
  }, []);

  if (sparkles.length === 0) return null;

  return (
    <div className="sparkle-layer" aria-hidden="true">
      {sparkles.map((s) => (
        <span
          key={s.id}
          className="sparkle"
          style={{
            '--drift': `${s.drift}px`,
            left: `${s.x}px`,
            top: `${s.y}px`,
            width: `${s.size}px`,
            height: `${s.size}px`,
          } as CSSProperties}
        />
      ))}
    </div>
  );
}
