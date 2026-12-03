/**
 * Unit tests for cancellation content (task 6.1).
 * Feature: poltergeist-subscription-graveyard
 */

import { describe, it, expect } from 'vitest';
import {
  KNOWN_SERVICES,
  GENERIC_STEPS,
  getCancellationSteps,
  cancellationMessage,
  enrichSubscriptions,
} from '../../src/lib/cancel';
import type { Subscription } from '../../src/state/types';

function makeSubscription(
  name: string,
  monthlyCost: number,
  id?: string
): Subscription {
  return {
    id: id ?? name.toLowerCase(),
    name,
    monthlyCost,
    durationMonths: 9,
    transactions: [],
    steps: [],
  };
}

describe('KNOWN_SERVICES', () => {
  it('contains the 20 required services', () => {
    expect(Object.keys(KNOWN_SERVICES)).toHaveLength(20);
    const required = [
      'netflix',
      'spotify',
      'adobe',
      'amazon prime',
      'youtube premium',
      'icloud',
      'dropbox',
      'google one',
      'hulu',
      'disney+',
      'hbo max',
      'audible',
      'xbox game pass',
      'playstation plus',
      'nintendo switch online',
      'nordvpn',
      'hellofresh',
      'blue apron',
      'dollar shave club',
      'peloton',
    ];
    for (const key of required) {
      expect(KNOWN_SERVICES[key], `missing ${key}`).toBeDefined();
    }
  });

  it('every known service has non-empty steps with at least 3 steps', () => {
    for (const [key, steps] of Object.entries(KNOWN_SERVICES)) {
      expect(steps.length, `${key} steps`).toBeGreaterThanOrEqual(3);
      for (const step of steps) {
        expect(step.length).toBeGreaterThan(0);
      }
    }
  });
});

describe('getCancellationSteps', () => {
  it('returns known steps for a Netflix subscription', () => {
    const sub = makeSubscription('Netflix.com 40283', 15.99, 'netflix.com');
    expect(getCancellationSteps(sub)).toEqual(KNOWN_SERVICES['netflix']);
  });

  it('matches by substring in the normalized name', () => {
    const sub = makeSubscription(
      'Spotify USA XX4451',
      9.99,
      'spotify usa'
    );
    const steps = getCancellationSteps(sub);
    expect(steps).toEqual(KNOWN_SERVICES['spotify']);
    expect(steps).not.toEqual(GENERIC_STEPS);
  });

  it('matches "amazon prime" longer key over partial noise', () => {
    const sub = makeSubscription('Amazon Prime Video', 14.99, 'amazon prime video');
    expect(getCancellationSteps(sub)).toEqual(KNOWN_SERVICES['amazon prime']);
  });

  it('returns generic steps for an unknown service', () => {
    const sub = makeSubscription('Ghostly Widgets', 20, 'ghostly widgets');
    expect(getCancellationSteps(sub)).toEqual(GENERIC_STEPS);
  });

  it('generic steps guide through account → billing → cancel', () => {
    expect(GENERIC_STEPS.length).toBeGreaterThanOrEqual(4);
    expect(GENERIC_STEPS.join(' ').toLowerCase()).toContain('sign in');
    expect(GENERIC_STEPS.join(' ').toLowerCase()).toContain('cancel');
  });
});

describe('cancellationMessage', () => {
  it('always contains the subscription name and monthly cost', () => {
    const cases = [
      makeSubscription('Netflix', 15.99),
      makeSubscription('Adobe Creative Cloud', 54.99),
      makeSubscription('Ghostly Widgets', 20),
      makeSubscription('Flaky Widgets', 0.1),
    ];
    for (const sub of cases) {
      const message = cancellationMessage(sub);
      expect(message).toContain(sub.name);
      expect(message).toContain(String(sub.monthlyCost));
      expect(message).toMatch(/\$\d/);
    }
  });

  it('is phrased as a support request', () => {
    const message = cancellationMessage(
      makeSubscription('Hulu', 17.99)
    );
    expect(message.toLowerCase()).toContain('cancel');
    expect(message.toLowerCase()).toContain('month');
  });
});

describe('enrichSubscriptions', () => {
  it('fills steps on every subscription, known and unknown', () => {
    const subs = [
      makeSubscription('Netflix', 15.99, 'netflix.com'),
      makeSubscription('Ghostly Widgets', 20, 'ghostly widgets'),
    ];
    const enriched = enrichSubscriptions(subs);
    expect(enriched[0].steps).toEqual(KNOWN_SERVICES['netflix']);
    expect(enriched[1].steps).toEqual(GENERIC_STEPS);
  });

  it('does not mutate the input subscriptions', () => {
    const subs = [makeSubscription('Netflix', 15.99, 'netflix.com')];
    enrichSubscriptions(subs);
    expect(subs[0].steps).toEqual([]);
  });

  it('preserves all other subscription fields', () => {
    const subs = [makeSubscription('Spotify', 9.99, 'spotify usa')];
    const [enriched] = enrichSubscriptions(subs);
    expect(enriched.id).toBe('spotify usa');
    expect(enriched.name).toBe('Spotify');
    expect(enriched.monthlyCost).toBe(9.99);
    expect(enriched.durationMonths).toBe(9);
  });
});
