/**
 * Cancellation content (task 6.1).
 * Feature: poltergeist-subscription-graveyard
 *
 * Known services get curated cancellation steps, matched by substring
 * against the normalized subscription id/name. Everything else gets
 * sensible generic steps. Pure functions, no side effects.
 * See design.md "Cancellation content (src/lib/cancel.ts)".
 */

import type { Subscription } from '../state/types';
import { normalizeDescription } from './normalize';

/**
 * Substring keys are lowercase; matching runs against the normalized
 * subscription name (id), which is already lowercase/trimmed.
 */
export const KNOWN_SERVICES: Record<string, string[]> = {
  netflix: [
    'Go to netflix.com and sign in.',
    'Open the profile menu (top right) and pick Account.',
    'Under Membership, click "Cancel Membership" and confirm.',
    'Finish watching first — your plan runs to the end of the billing period.',
  ],
  spotify: [
    'Log in at spotify.com/account.',
    'Scroll to Your plan and click "Change plan".',
    'Scroll to Spotify Free and click "Cancel Premium".',
    'Confirm; your playlists survive, only Premium dies.',
  ],
  adobe: [
    'Go to account.adobe.com/plans and sign in.',
    'Select Manage Plan for the Creative Cloud plan.',
    'Click "Cancel your plan" and pick a reason.',
    'Watch for a "cancel by" date — Adobe prorates early exits.',
  ],
  'amazon prime': [
    'Go to amazon.com, open Account, then Prime Membership.',
    'Click "Manage membership" → "End membership".',
    'Sweep through the two confirm pages Amazon puts in your way.',
    'If you have not used Prime benefits, a partial refund may apply.',
  ],
  'youtube premium': [
    'Open youtube.com, click your avatar, then "Purchases and memberships".',
    'Find the Premium row and click "Deactivate".',
    'Choose "Continue to cancel" (pause is offered — keep going).',
    'Confirm; cancellation takes effect at the end of the cycle.',
  ],
  icloud: [
    'On iPhone: Settings → [your name] → iCloud → Manage Account Storage.',
    'Or on the web: privacy.apple.com → Manage your data.',
    'Tap "Change Storage Plan" → "Downgrade Options".',
    'Pick the free 5 GB plan and confirm.',
  ],
  dropbox: [
    'Log in at dropbox.com/account/plan.',
    'Click "Change plan" on your current paid plan.',
    'Scroll to Dropbox Basic (free) and select it.',
    'Confirm the downgrade; files stay readable, just locked past 2 GB.',
  ],
  'google one': [
    'Go to one.google.com and sign in.',
    'Open the plan card, click "Change plan".',
    'Switch to the free 15 GB plan.',
    'Confirm; storage above the free tier is read-only for 30 days after.',
  ],
  hulu: [
    'Log in at hulu.com and go to Account.',
    'Under Your Subscription, click "Cancel Subscription".',
    'Skip the pause-offer interstitial and continue.',
    'Confirm; access runs to the end of the paid month.',
  ],
  'disney+': [
    'Go to disneyplus.com, click your profile, then Subscription.',
    'Select the plan and click "Cancel Subscription".',
    'Choose "Complete Cancellation" when asked to pause instead.',
    'Confirm; the ghost keeps watching until the cycle ends.',
  ],
  'hbo max': [
    'Go to max.com and sign in.',
    'Open Settings → Subscription → Manage Subscription.',
    'Click "Cancel Subscription" and confirm.',
    'HBO often offers a discount to stay — decline unless you want it.',
  ],
  audible: [
    'Go to audible.com, open Account Details, then Membership.',
    'Click "Cancel membership" at the bottom of the plan box.',
    'Keep any unused credits active by using them before the cycle ends.',
    'Confirm through the "Continue cancelling" prompts.',
  ],
  'xbox game pass': [
    'Go to account.microsoft.com/services.',
    'Find Xbox Game Pass and click "Manage".',
    'Select "Cancel subscription" and confirm.',
    'Games from the catalog stop working at the end of the cycle.',
  ],
  'playstation plus': [
    'On PS5: Settings → Users and Accounts → Subscriptions.',
    'Or on the web: playstation.com → Subscriptions Management.',
    'Select the PS Plus plan and "Turn Off Auto-Renew".',
    'Benefits continue until the current period expires.',
  ],
  'nintendo switch online': [
    'Go to accounts.nintendo.com and sign in.',
    'Open Shop Menu → Nintendo Switch Online.',
    'Click "Turn Off Automatic Renewal".',
    'Membership runs to its expiry date, then rests in peace.',
  ],
  nordvpn: [
    'Log in at nordaccount.com.',
    'Go to NordVPN → Billing → Change Plan.',
    'Scroll down and click "Cancel auto-renewal".',
    'Nord may email a retention offer; ignore it unless wanted.',
  ],
  hellofresh: [
    'Log in at hellofresh.com, open Account Settings.',
    'Click "Edit" on your subscription, then "Cancel my subscription".',
    'Skip the "pause instead" offer and confirm.',
    'Any already-shipped boxes still get charged — cancel before cutoff.',
  ],
  'blue apron': [
    'Go to cook.blueapron.com and sign in.',
    'Open Account Settings → Plan Settings.',
    'Click "Cancel Meal Plan" and confirm.',
    'Stop the next delivery before the weekly cutoff.',
  ],
  'dollar shave club': [
    'Log in at dollarshaveclub.com, open Account → Plan.',
    'Click "Cancel my plan" and choose "Keep my membership cancelled".',
    'Confirm; remaining products ship then stop.',
  ],
  peloton: [
    'Go to members.onepeloton.com → Subscription.',
    'Click "Manage" and select "Cancel Membership".',
    'Confirm the cancellation date offered.',
    'Bike credits and class history stay attached to your account.',
  ],
};

/**
 * Generic steps used when no known service matches. Works for any
 * subscription provider with a self-serve account portal.
 */
export const GENERIC_STEPS: string[] = [
  "Open the service's website or app and sign in.",
  'Go to Account or Subscription settings.',
  "Find 'Cancel subscription' and confirm.",
  "No luck? Email their support and ask them to cancel immediately.",
];

/**
 * Find the first known service whose key appears as a substring in the
 * normalized subscription name. Keys are checked longest-first so
 * "google one" wins over partial overlaps.
 */
function matchKnownService(subscription: Subscription): string | null {
  const haystack = normalizeDescription(
    `${subscription.id} ${subscription.name}`
  );
  const keys = Object.keys(KNOWN_SERVICES).sort(
    (a, b) => b.length - a.length
  );
  for (const key of keys) {
    if (haystack.includes(key)) return key;
  }
  return null;
}

/**
 * Cancellation steps for a subscription: the curated list for known
 * services, the generic list otherwise (Req 4.1).
 */
export function getCancellationSteps(
  subscription: Subscription
): string[] {
  const key = matchKnownService(subscription);
  if (key !== null) return KNOWN_SERVICES[key];
  return GENERIC_STEPS;
}

/** Format a dollar amount without trailing zeros noise: $15.99 / $54. */
export function formatCost(amount: number): string {
  const fixed = amount.toFixed(2);
  const trimmed = fixed.replace(/\.?0+$/, '');
  return `$${trimmed || '0'}`;
}

/**
 * Copyable cancellation message (email to support). Always contains
 * the subscription display name and the monthly cost (Req 4.2).
 */
export function cancellationMessage(subscription: Subscription): string {
  return `Hello, please cancel my ${subscription.name} subscription (approx. ${formatCost(
    subscription.monthlyCost
  )}/month) effective immediately and confirm by reply. Thank you.`;
}

/**
 * Fill in the `steps` field of freshly detected subscriptions.
 * detect.ts emits steps: [] (it must not import cancel.ts — this side
 * of the pipeline is content, not detection). App calls this once after
 * SET_TRANSACTIONS.
 */
export function enrichSubscriptions(
  subscriptions: Subscription[]
): Subscription[] {
  return subscriptions.map((sub) => ({
    ...sub,
    steps: getCancellationSteps(sub),
  }));
}
