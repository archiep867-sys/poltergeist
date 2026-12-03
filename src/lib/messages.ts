/**
 * Ghost Guide messages (task 10.1).
 * Feature: poltergeist-subscription-graveyard
 *
 * Every entry is non-empty, cheeky, and never shaming (Req 6.4).
 * getMessage(event, params) interpolates {count} and {name}.
 */

export type GuideEvent =
  | 'welcome'
  | 'uploaded'
  | 'detected'
  | 'exorcised'
  | 'copied'
  | 'skippedRows'
  | 'invalidFile'
  | 'noSubscriptions'
  | 'fileVanished';

const MESSAGES: Record<GuideEvent, string> = {
  welcome:
    "Boo! I'm the Ghost of Subscriptions Past. Upload your bank statement CSV and let's dig up whatever has been haunting your wallet. No judgment here — only ghosts.",
  uploaded:
    'Ooh, a real bank statement! Give me a second to grab my little shovel...',
  detected:
    '{count} zombie subscription{plural} detected. They rise from the grave every month to nibble on your wallet. Time to fight back!',
  exorcised:
    '{name} has been banished to the great budget beyond! Its monthly cost now counts toward your souls saved. Rest in peace, wallet.',
  copied:
    'Cancellation message copied. Go haunt their inbox.',
  skippedRows:
    '{count} row{plural} were too spooky to read — skipped. Even ghosts have standards.',
  invalidFile:
    "That file wasn't a spreadsheet, it was a ghost. Try a CSV with date, description, and amount columns.",
  noSubscriptions:
    'No zombies found. Your bank account is at peace... for now. Sleep with one eye open anyway.',
  fileVanished:
    'The file vanished like a ghost mid-séance. Try again.',
};

export type MessageParams = {
  count?: number;
  name?: string;
};

/** Render a guide message with {count}/{name}/{plural} interpolation. */
export function getMessage(event: GuideEvent, params: MessageParams = {}): string {
  const plural = (params.count ?? 0) === 1 ? '' : 's';
  return MESSAGES[event]
    .replaceAll('{count}', String(params.count ?? 0))
    .replaceAll('{name}', params.name ?? '')
    .replaceAll('{plural}', plural);
}

/** All message templates, exposed for tests and reuse. */
export const GUIDE_MESSAGES: Readonly<Record<GuideEvent, string>> = MESSAGES;
