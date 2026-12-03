/**
 * Zombie Subscription Classifier.
 * Pure, deterministic, no side effects.
 * Derives a ZombieCategory, riskLevel and explanation from a Subscription.
 */

import type { Subscription } from '../state/types';

export type ZombieCategory =
  | 'active'
  | 'potentially-forgotten'
  | 'price-increased'
  | 'duplicate'
  | 'unusual-payment'
  | 'needs-investigation';

export type RiskLevel = 'low' | 'medium' | 'high';

export type Classification = {
  category: ZombieCategory;
  riskLevel: RiskLevel;
  confidence: number;   // 0–1
  explanation: string;
  triggeredRules: string[];
};

function median(nums: number[]): number {
  const s = [...nums].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[m] : (s[m - 1] + s[m]) / 2;
}

function amountVariance(amounts: number[]): number {
  if (amounts.length < 2) return 0;
  const med = median(amounts);
  const maxDev = Math.max(...amounts.map(a => Math.abs(a - med) / (med || 1)));
  return maxDev;
}

export function classifySubscription(sub: Subscription): Classification {
  const amounts = sub.transactions.map(t => t.amount);
  const variance = amountVariance(amounts);
  const durationMonths = sub.durationMonths;
  const count = sub.transactions.length;
  const rules: string[] = [];

  // Rule: insufficient data
  if (count < 3) {
    return {
      category: 'needs-investigation',
      riskLevel: 'medium',
      confidence: 0.4,
      explanation: 'Too few transactions to classify reliably.',
      triggeredRules: ['insufficient-data'],
    };
  }

  // Rule: price increased (>5% variance)
  if (variance > 0.05) {
    rules.push('price-variance');
  }

  // Rule: potentially forgotten (>12 months old, stable charges)
  if (durationMonths >= 12 && variance < 0.03) {
    rules.push('long-running-stable');
  }

  // Rule: unusual payment (variance >15%)
  if (variance > 0.15) {
    rules.push('high-variance');
  }

  // Priority: unusual > price-increased > potentially-forgotten > active
  if (rules.includes('high-variance')) {
    return {
      category: 'unusual-payment',
      riskLevel: 'high',
      confidence: 0.7,
      explanation: `Amount varies by ${(variance * 100).toFixed(0)}% — unusual for a subscription.`,
      triggeredRules: rules,
    };
  }

  if (rules.includes('price-variance')) {
    return {
      category: 'price-increased',
      riskLevel: 'medium',
      confidence: 0.75,
      explanation: `Price changed by up to ${(variance * 100).toFixed(0)}% across billing cycles.`,
      triggeredRules: rules,
    };
  }

  if (rules.includes('long-running-stable')) {
    return {
      category: 'potentially-forgotten',
      riskLevel: 'medium',
      confidence: 0.65,
      explanation: `Running for ${durationMonths} months with no price changes — might be forgotten.`,
      triggeredRules: rules,
    };
  }

  return {
    category: 'active',
    riskLevel: 'low',
    confidence: 0.85,
    explanation: 'Consistent recurring charge with stable amount.',
    triggeredRules: ['regular-cadence'],
  };
}
