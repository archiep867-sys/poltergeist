/**
 * Price Creep Detector & Renewal Radar — pure functions.
 */

import type { Subscription } from '../state/types';
import { addMonths } from './dates';

export type PriceChange = {
  fromDate: number;
  toDate: number;
  fromAmount: number;
  toAmount: number;
  absoluteDelta: number;
  percentDelta: number;
  annualizedImpact: number; // extra cost per year
};

export type RenewalEstimate = {
  estimatedDateMs: number;
  daysUntil: number;
  isApproaching: boolean; // within 14 days
};

export function detectPriceChanges(sub: Subscription): PriceChange[] {
  const sorted = [...sub.transactions].sort((a, b) => a.date - b.date);
  const changes: PriceChange[] = [];
  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1];
    const next = sorted[i];
    const delta = next.amount - prev.amount;
    if (Math.abs(delta) < 0.01) continue;
    const pct = delta / (prev.amount || 1);
    changes.push({
      fromDate: prev.date,
      toDate: next.date,
      fromAmount: prev.amount,
      toAmount: next.amount,
      absoluteDelta: Math.round(delta * 100) / 100,
      percentDelta: Math.round(pct * 1000) / 10,
      annualizedImpact: Math.round(delta * 12 * 100) / 100,
    });
  }
  return changes;
}

export function estimateNextPayment(sub: Subscription, nowMs?: number): RenewalEstimate {
  const now = nowMs ?? Date.now();
  const sorted = [...sub.transactions].sort((a, b) => a.date - b.date);
  if (sorted.length === 0) {
    return { estimatedDateMs: now, daysUntil: 0, isApproaching: false };
  }
  const last = sorted[sorted.length - 1];
  const estimatedDateMs = addMonths(last.date, 1);
  const daysUntil = Math.round((estimatedDateMs - now) / (86400 * 1000));
  return {
    estimatedDateMs,
    daysUntil,
    isApproaching: daysUntil >= 0 && daysUntil <= 14,
  };
}
