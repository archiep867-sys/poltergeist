/**
 * Money Drain Calculator — pure functions.
 * Half-up cent rounding, no mutation.
 */

import type { Subscription } from '../state/types';

export type DrainStats = {
  totalMonthly: number;
  totalAnnual: number;
  subscriptionCount: number;
  mostExpensive: Subscription | null;
};

/** Round to nearest cent, half-up. */
export function roundCents(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Monthly equivalent of a subscription (all existing subs are monthly for now). */
export function monthlyEquivalent(sub: Subscription): number {
  return roundCents(sub.monthlyCost);
}

/** Annual equivalent. */
export function annualEquivalent(sub: Subscription): number {
  return roundCents(sub.monthlyCost * 12);
}

export function calcDrainStats(subs: Subscription[]): DrainStats {
  const active = subs;
  const totalMonthly = roundCents(active.reduce((s, sub) => s + monthlyEquivalent(sub), 0));
  const totalAnnual = roundCents(totalMonthly * 12);
  const mostExpensive = active.length > 0
    ? active.reduce((best, sub) => sub.monthlyCost > best.monthlyCost ? sub : best)
    : null;
  return { totalMonthly, totalAnnual, subscriptionCount: active.length, mostExpensive };
}
