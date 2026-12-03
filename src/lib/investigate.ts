/**
 * Ghost Detective investigation report.
 * Pure function — derives everything from actual transaction data.
 */

import type { Subscription, Transaction } from '../state/types';
import { addMonths, daysBetween } from './dates';

export type CycleEvidence = {
  prev: Transaction;
  next: Transaction;
  expectedDateMs: number;
  driftDays: number;
  amountChangePct: number;
  driftPassed: boolean;
  amountPassed: boolean;
};

export type Recommendation = 'exorcise' | 'keep' | 'investigate-further';

export type InvestigationReport = {
  subscription: Subscription;
  cycles: CycleEvidence[];
  confidenceScore: number;
  confidenceExplanation: string;
  classificationRules: string[];
  uncertainties: string[];
  recommendation: Recommendation;
  recommendationReason: string;
};

export function investigateSubscription(sub: Subscription): InvestigationReport {
  const sorted = [...sub.transactions].sort((a, b) => a.date - b.date);
  const cycles: CycleEvidence[] = [];

  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1];
    const next = sorted[i];
    const expectedDateMs = addMonths(prev.date, 1);
    const driftDays = daysBetween(next.date, expectedDateMs);
    const denom = Math.abs(prev.amount) || 1;
    const amountChangePct = Math.abs(next.amount - prev.amount) / denom;
    cycles.push({
      prev,
      next,
      expectedDateMs,
      driftDays,
      amountChangePct,
      driftPassed: driftDays <= 7,
      amountPassed: amountChangePct <= 0.2,
    });
  }

  if (cycles.length === 0) {
    return {
      subscription: sub,
      cycles: [],
      confidenceScore: 0,
      confidenceExplanation: 'Only one transaction — cannot establish a recurring pattern.',
      classificationRules: [],
      uncertainties: ['Single transaction — not enough evidence.'],
      recommendation: 'investigate-further',
      recommendationReason: 'Need more transaction history to make a recommendation.',
    };
  }

  const meanDrift = cycles.reduce((s, c) => s + c.driftDays, 0) / cycles.length;
  const meanVariance = cycles.reduce((s, c) => s + c.amountChangePct, 0) / cycles.length;
  const driftFactor = Math.max(0, Math.min(1, 1 - meanDrift / 14));
  const amountFactor = Math.max(0, Math.min(1, 1 - (meanVariance / 0.4)));
  const countFactor = cycles.length / (cycles.length + 1);
  const confidenceScore = Math.round(countFactor * driftFactor * amountFactor * 100) / 100;

  const rules: string[] = ['Monthly cadence detected'];
  if (cycles.every(c => c.driftPassed)) rules.push('All drift within 7-day window');
  if (cycles.every(c => c.amountPassed)) rules.push('Amount consistent across cycles');
  if (sub.transactions.length >= 5) rules.push(`${sub.transactions.length} occurrences found`);

  const uncertainties: string[] = [];
  if (sub.transactions.length < 5) uncertainties.push(`Only ${sub.transactions.length} occurrences — more history would increase confidence.`);
  if (cycles.some(c => c.driftDays > 4)) uncertainties.push(`Some payments drifted ${Math.round(meanDrift)} days on average.`);
  if (cycles.some(c => c.amountChangePct > 0.1)) uncertainties.push(`Amount varied by up to ${(meanVariance * 100).toFixed(0)}% — possible price change.`);

  let recommendation: Recommendation;
  let recommendationReason: string;

  if (confidenceScore >= 0.75 && uncertainties.length === 0) {
    recommendation = 'exorcise';
    recommendationReason = `High confidence (${confidenceScore.toFixed(2)}). Clear recurring pattern with stable amounts and consistent timing. Safe to exorcise.`;
  } else if (confidenceScore >= 0.5) {
    recommendation = 'keep';
    recommendationReason = `Moderate confidence (${confidenceScore.toFixed(2)}). ${uncertainties.length} uncertainty${uncertainties.length === 1 ? '' : 'ies'} noted. Review before exorcising.`;
  } else {
    recommendation = 'investigate-further';
    recommendationReason = `Low confidence (${confidenceScore.toFixed(2)}). Pattern is irregular or insufficient data exists.`;
  }

  return {
    subscription: sub,
    cycles,
    confidenceScore,
    confidenceExplanation: `${cycles.length} billing cycle${cycles.length === 1 ? '' : 's'} analysed. Average date drift: ${meanDrift.toFixed(1)} days. Average amount variation: ${(meanVariance * 100).toFixed(1)}%.`,
    classificationRules: rules,
    uncertainties,
    recommendation,
    recommendationReason,
  };
}
