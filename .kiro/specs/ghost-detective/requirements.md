# Requirements Document

## Introduction

Ghost Detective is an investigation panel feature for Poltergeist. When a user clicks "Investigate" on any gravestone card, a slide-in drawer opens that shows the full forensic record for that detected subscription: the raw transaction rows that triggered detection, a visual timeline of charge dates, the interval and amount analysis that produced the detection, a 0–1 confidence score with a plain-language explanation, classification reasoning in non-technical language, any uncertainties or possible false-positive signals, and a recommended next action (Investigate Further / Keep / Exorcise) with supporting reasoning. The user can accept or reject the recommendation; rejected detections can be manually flagged as false positives, which persists in localStorage alongside the existing exorcised state. All evidence is derived from the actual transaction data stored in `Subscription.transactions` — nothing is invented. No new libraries are introduced; all processing is pure and browser-only.

## Glossary

- **Ghost Detective**: The investigation panel feature described in this document.
- **Investigation Panel**: The slide-in drawer UI component (`GhostDetective.tsx`) that displays the full investigation report for one Subscription.
- **Investigation Report**: The structured data object produced by `src/lib/investigate.ts` from a single Subscription. Contains cycle evidence, confidence score, classification reasoning, uncertainties, and a recommendation.
- **Confidence Score**: A numeric value in [0, 1] computed deterministically from the cycle evidence of a Subscription, indicating how strongly the detection rules fired.
- **Confidence Explanation**: A plain-language string accompanying the Confidence Score, derived from the same evidence used to compute the score (cycle count, drift, amount variance).
- **Cycle Evidence**: For each consecutive pair of a Subscription's transactions: the expected date (addMonths(prev, 1)), the actual date, the drift in days, and the amount change percentage.
- **Interval Analysis**: The collection of Cycle Evidence entries for a Subscription, plus the detected frequency label (e.g., "monthly").
- **Amount Consistency**: For each transaction in a Subscription: its amount, the deviation from the median monthly cost, and the deviation percentage.
- **Recommendation**: One of three values — `"investigate-further"`, `"keep"`, or `"exorcise"` — derived deterministically from the Confidence Score and uncertainty flags.
- **Recommendation Reasoning**: A plain-language string explaining why the Recommendation was produced.
- **Uncertainty**: A specific signal that weakens the detection, such as fewer-than-ideal occurrences, high date drift on any cycle, or amount variance above 10%.
- **False Positive Flag**: A boolean persisted in localStorage indicating the user has manually marked a detection as a false positive.
- **False Positive Store**: The extension of the existing `poltergeist.exorcised` localStorage entry to also store false-positive ids, using the key `poltergeist.falsepositives`.
- **Investigate Button**: The trigger element (`InvestigationTrigger.tsx`) placed on each Gravestone Card that opens the Investigation Panel for that Subscription.
- **Investigation Panel State**: The local React state in `App.tsx` or `GravestoneList.tsx` that tracks which Subscription (if any) is currently being investigated.
- **investigate.ts**: The pure-function module at `src/lib/investigate.ts` that derives an Investigation Report from a Subscription.
- **GhostDetective**: The React component at `src/components/GhostDetective.tsx` that renders the Investigation Panel.
- **InvestigationTrigger**: The React component at `src/components/InvestigationTrigger.tsx` that renders the Investigate button.
- **Subscription**: An existing type (see `src/state/types.ts`) representing a detected recurring monthly charge, containing `transactions`, `monthlyCost`, `durationMonths`, `id`, `name`, and `steps`.
- **Transaction**: An existing type (see `src/state/types.ts`) representing one bank statement row, with `date` (UTC epoch ms), `description` (raw string), and `amount` (positive number).

## Requirements

### Requirement 1: Investigate Button on Gravestone Cards

**User Story:** As a user, I want an "Investigate" button on each gravestone card, so that I can open the full forensic report for any subscription with one click.

#### Acceptance Criteria

1. WHEN the Recurrence Detector identifies one or more Subscriptions, THE Poltergeist UI SHALL render one InvestigationTrigger component per Gravestone Card, labelled "Investigate" with a magnifying-glass icon.
2. WHEN the user clicks the Investigate button on a Gravestone Card, THE Poltergeist UI SHALL open the Investigation Panel for that Subscription and close any previously open Investigation Panel.
3. WHILE the Investigation Panel is open for a Subscription, THE Poltergeist UI SHALL visually indicate that the corresponding Gravestone Card is active (e.g., highlighted border).
4. IF no Subscriptions are detected, THEN THE Poltergeist UI SHALL render no InvestigationTrigger components.

### Requirement 2: Investigation Panel Layout and Opening Behaviour

**User Story:** As a user, I want the investigation panel to slide in without replacing the gravestone list, so that I can keep context while reviewing the evidence.

#### Acceptance Criteria

1. WHEN the Investigation Panel opens, THE GhostDetective component SHALL render as a slide-in drawer from the right side of the viewport, overlaying the main content without navigating away.
2. WHEN the user clicks the close button or presses the Escape key, THE GhostDetective component SHALL close and return focus to the Investigate button that opened it.
3. THE GhostDetective component SHALL render within the existing CSS theme using the variables `--bg`, `--text`, and the horror palette — no new colour values outside the existing theme.
4. THE GhostDetective component SHALL be labelled with an ARIA `role="dialog"` and an `aria-label` derived from the Subscription name, so that screen-reader users know which subscription is under investigation.

### Requirement 3: Raw Transaction Evidence

**User Story:** As a user, I want to see the actual bank rows that triggered the detection, so that I can verify the evidence is real and not a hallucination.

#### Acceptance Criteria

1. WHEN the Investigation Panel is open, THE GhostDetective component SHALL display every Transaction in the Subscription's `transactions` array, showing each transaction's date (formatted as a human-readable date string), description (raw, unmodified), and amount.
2. THE GhostDetective component SHALL display the Subscription's normalized merchant key (`Subscription.id`) and display name (`Subscription.name`) at the top of the evidence section.
3. WHEN the Investigation Panel is open, THE GhostDetective component SHALL display the total transaction count and the date range (first to last transaction date) derived directly from `Subscription.transactions`.
4. THE GhostDetective component SHALL display the transactions in chronological order (earliest first), consistent with the order stored in `Subscription.transactions`.

### Requirement 4: Visual Transaction Timeline

**User Story:** As a user, I want a visual timeline of the charge dates, so that I can immediately see the rhythm of the subscription.

#### Acceptance Criteria

1. WHEN the Investigation Panel is open, THE GhostDetective component SHALL render a horizontal timeline with one node per Transaction, positioned proportionally by date within the full date range.
2. THE GhostDetective component SHALL draw connecting lines between consecutive timeline nodes using CSS — no JavaScript canvas or SVG library.
3. WHEN a timeline node is focused or hovered, THE GhostDetective component SHALL display a tooltip showing the transaction's date and amount.
4. THE GhostDetective component SHALL render the timeline using only plain CSS and HTML elements, consistent with the app's no-new-library constraint.

### Requirement 5: Interval and Amount Analysis

**User Story:** As a user, I want to see the computed payment intervals and amount consistency, so that I can understand exactly how the detection algorithm reached its conclusion.

#### Acceptance Criteria

1. WHEN the Investigation Panel is open, THE GhostDetective component SHALL display the Interval Analysis produced by `investigate.ts`: for each consecutive transaction pair, the expected date, actual date, drift in days, and whether that cycle passed the ≤7-day drift rule.
2. WHEN the Investigation Panel is open, THE GhostDetective component SHALL display the Amount Consistency produced by `investigate.ts`: for each transaction, its amount, the deviation from the median, and the deviation percentage.
3. THE GhostDetective component SHALL label each cycle that passed all detection rules as "clean" and each cycle where any rule was borderline (drift between 4 and 7 days inclusive, or amount change between 10% and 20% inclusive) as "borderline".
4. THE investigate.ts module SHALL produce the Interval Analysis and Amount Consistency from `Subscription.transactions` and `Subscription.monthlyCost` with no other inputs and no side effects.

### Requirement 6: Confidence Score and Plain-Language Explanation

**User Story:** As a user, I want a confidence score with a plain-language explanation, so that I know how certain the app is that this is a real subscription.

#### Acceptance Criteria

1. WHEN `investigate.ts` produces an Investigation Report, THE investigate.ts module SHALL compute a Confidence Score in [0.0, 1.0] using the formula: `score = (cycleCount / maxCycles) * driftFactor * amountFactor`, where `cycleCount` is the number of valid consecutive cycles, `maxCycles` is `cycleCount + 1` (one extra baseline point), `driftFactor` is `1 - (meanDriftDays / 14)` clamped to [0, 1], and `amountFactor` is `1 - (meanAmountVariance / 0.4)` clamped to [0, 1].
2. WHEN `investigate.ts` computes a Confidence Score, THE investigate.ts module SHALL produce a Confidence Explanation string that names the specific factors (cycle count, mean drift, mean amount variance) in plain language a non-technical user understands, with no internal variable names or code.
3. THE GhostDetective component SHALL display the Confidence Score as a filled bar whose width is proportional to the score, labelled with the numeric value (e.g., "0.87") and a plain-language tier label: "Strong evidence" for scores ≥ 0.8, "Moderate evidence" for scores ≥ 0.5, and "Weak evidence" for scores below 0.5.
4. FOR ALL valid Subscriptions produced by `detectSubscriptions`, the Confidence Score produced by `investigate.ts` SHALL be in the closed interval [0.0, 1.0].

### Requirement 7: Classification Reasoning and Uncertainties

**User Story:** As a user, I want a plain-language summary of which detection rules fired and what uncertainties exist, so that I can decide whether to trust the detection.

#### Acceptance Criteria

1. WHEN `investigate.ts` produces an Investigation Report, THE investigate.ts module SHALL list the classification rules that fired, stated in plain language (e.g., "Appeared 5 times — meets the minimum of 3", "All charge dates landed within 7 days of the expected monthly date").
2. WHEN the Investigation Report contains one or more Uncertainties, THE investigate.ts module SHALL include an Uncertainty for each of the following conditions that apply: fewer than 5 transactions in the group, any single cycle with drift greater than 4 days, any single transaction whose amount deviates from the median by more than 10%.
3. IF the Investigation Report has no Uncertainties, THEN THE investigate.ts module SHALL set the uncertainties list to an empty array.
4. THE GhostDetective component SHALL display the classification rules and uncertainties in a dedicated section, with uncertainties visually distinguished (e.g., amber warning colour) from confirmed rules.

### Requirement 8: Recommendation and Reasoning

**User Story:** As a user, I want a recommended next action with a reason, so that I know what to do without having to interpret the evidence myself.

#### Acceptance Criteria

1. WHEN `investigate.ts` produces an Investigation Report, THE investigate.ts module SHALL set the Recommendation to `"exorcise"` when the Confidence Score is ≥ 0.8 and there are no Uncertainties, to `"keep"` when the Confidence Score is ≥ 0.5 and the number of Uncertainties is ≤ 1, and to `"investigate-further"` otherwise.
2. WHEN `investigate.ts` produces an Investigation Report, THE investigate.ts module SHALL produce a Recommendation Reasoning string that references the specific score and uncertainties that drove the recommendation, in plain language.
3. THE GhostDetective component SHALL display the Recommendation as a labelled banner ("Exorcise it", "Keep watching", or "Dig deeper") styled with the existing palette — pumpkin-orange for "exorcise", ghost-white for "keep", and an amber tone for "investigate-further".
4. THE GhostDetective component SHALL render two action buttons beneath the recommendation: "Accept" and "Reject this conclusion".
5. WHEN the user clicks "Accept" and the Recommendation is `"exorcise"`, THE GhostDetective component SHALL dispatch the existing `EXORCISE` action for that Subscription and close the Investigation Panel.
6. WHEN the user clicks "Accept" and the Recommendation is not `"exorcise"`, THE GhostDetective component SHALL close the Investigation Panel without changing any exorcise state.

### Requirement 9: False Positive Flagging

**User Story:** As a user, I want to manually flag a detection as a false positive when I reject the app's conclusion, so that I can dismiss unwanted cards without accidentally "exorcising" something.

#### Acceptance Criteria

1. WHEN the user clicks "Reject this conclusion", THE GhostDetective component SHALL display a confirmation prompt ("Mark as false positive? This hides the card.") and, upon confirmation, persist the Subscription's id to the False Positive Store.
2. THE False Positive Store SHALL persist false-positive ids in localStorage under the key `poltergeist.falsepositives` as a JSON array of strings.
3. WHEN the app loads and the False Positive Store contains a Subscription id, THE Poltergeist UI SHALL hide the corresponding Gravestone Card and Investigation Panel for that Subscription.
4. WHEN the user confirms a false-positive flag, THE GhostDetective component SHALL close the Investigation Panel and update the Ghost Guide message to a cheeky confirmation (e.g., "Noted! That ghost has been dismissed from the case.").
5. FOR ALL sequences of false-positive flag operations on the same Subscription id, the False Positive Store SHALL contain that id exactly once (idempotence property).

### Requirement 10: Property-Based Test Suite for investigate.ts

**User Story:** As a developer, I want property-based tests for the investigation logic, so that the confidence formula and recommendation logic cannot silently regress.

#### Acceptance Criteria

1. WHEN the test suite runs, THE property-based tests SHALL verify that for any valid Subscription produced by `detectSubscriptions`, the Confidence Score returned by `investigate.ts` is in [0.0, 1.0].
2. WHEN the test suite runs, THE property-based tests SHALL verify that the Recommendation value is always one of `"investigate-further"`, `"keep"`, or `"exorcise"`.
3. WHEN the test suite runs, THE property-based tests SHALL verify that if two Subscriptions differ only in row order of their `transactions` array, `investigate.ts` produces the same Confidence Score and Recommendation for both (order-invariance property).
4. WHEN the test suite runs, THE property-based tests SHALL verify that any Subscription with a Confidence Score ≥ 0.8 and zero Uncertainties receives a Recommendation of `"exorcise"` (threshold consistency property).
5. WHEN the test suite runs, THE property-based tests SHALL verify that persisting the same Subscription id as a false positive multiple times results in the id appearing exactly once in the stored array (idempotence property, Requirement 9.5).
