# Requirements Document

## Introduction

Poltergeist currently detects monthly-only recurring charges via `src/lib/detect.ts` (normalized-description grouping, drift ≤ 7 days, amount change ≤ 20%, minimum 3 occurrences, median cost). This feature upgrades the detection into an intelligent engine that identifies monthly, quarterly, AND yearly recurring payments. The engine groups transactions by merchant (tolerating abbreviations, reference numbers, prefixes, and suffixes in bank descriptions), classifies the recurrence frequency of each group, tolerates date drift and small price fluctuations scaled to the detected frequency, excludes one-time purchases, and enriches each detected subscription with a payment history, a next estimated payment date, and a detection confidence score. All processing remains client-side. The existing CSV parsing interface (`src/lib/csv.ts`: `parseCsv` / `toCsv`) and the existing UI (gravestone cards, exorcise flow, souls saved counter, ghost guide) are extended, not replaced.

## Glossary

- **Intelligent Detection Engine**: The new multi-frequency detection component (replacing the body of `detectSubscriptions` in `src/lib/detect.ts`) that groups transactions, classifies frequency, scores confidence, and estimates the next payment date.
- **Merchant**: The real-world vendor behind one or more transactions, identified by a normalized and canonicalized merchant key.
- **Merchant Key**: The canonical, stable identifier produced by merchant grouping: normalized description after stripping abbreviations, reference numbers, prefixes, and suffixes.
- **Payment Frequency**: One of `monthly` (nominal interval 1 month), `quarterly` (3 months), or `yearly` (12 months).
- **Drift**: The difference in days between a transaction's date and the expected date derived from the previous cycle of the detected frequency.
- **Amount Fluctuation**: The relative change in amount between two consecutive cycles of the same merchant group.
- **One-Time Purchase**: A transaction, or a group of transactions, that does not exhibit a recurring cadence and therefore must be excluded from detected subscriptions.
- **Detection Confidence**: A score in the inclusive range 0.0 to 1.0 expressing how strongly the evidence supports the group being a recurring subscription.
- **Next Estimated Payment Date**: The predicted date of the next charge, computed from the detected frequency, the last transaction date, and observed drift.
- **Payment History**: The chronological list of a detected subscription's transactions (dates and amounts).
- **Existing CSV Parser**: The current `parseCsv` / `toCsv` API in `src/lib/csv.ts`, which must continue to work unchanged.
- **Subscription**: A detected recurring payment, rendered as a gravestone card, now additionally carrying frequency, payment history, next estimated payment date, and confidence.
- **Transaction**: One parsed bank statement row (`date`, `description`, `amount`) as defined in `src/state/types.ts`.
- **Money Drain Calculator**: The new dashboard component that computes and displays aggregate expenditure, estimated savings from a user-selected cancellation set, and CSS/SVG-based charts from detected Subscriptions.
- **Cancellation Set**: The subset of detected Subscriptions the user has selected in the Money Drain Calculator for potential cancellation; distinct from the exorcise flow's completed cancellations.
- **Estimated Savings**: The aggregate potential monthly and annual cost of the Cancellation Set, computed by the Money Drain Calculator before any exorcism is performed.
- **Actual Savings**: The existing souls-saved total from exorcised Subscriptions (base-app behavior); the Money Drain Calculator SHALL never blend Actual Savings into Estimated Savings.
- **Monthly Equivalent**: A Subscription's cost converted to a monthly value: monthly costs pass through unchanged, quarterly costs are divided by 3, yearly costs are divided by 12.
- **Annual Equivalent**: A Subscription's Monthly Equivalent multiplied by 12.
- **Chart**: A spending visualization rendered with plain CSS or inline SVG; no chart libraries are permitted.
- **Rounding**: Half-up rounding to 2 decimal places (cents), performed once per conversion, never accumulating intermediate rounding.

- **Zombie Category**: One of the six classification groups: Active Subscription, Potentially Forgotten, Price Increased, Duplicate Subscription, Unusual Payment, or Needs Investigation.
- **Zombie Classifier**: The transparent rule-based component that assigns each detected Subscription a Zombie Category, a Risk Level, a Classification Confidence, and a Classification Explanation.
- **Risk Level**: An ordinal severity derived deterministically from the triggered classification rules (for example low, medium, high).
- **Classification Confidence**: A score in [0.0, 1.0] expressing how strongly the triggered rules' evidence supports the assigned Zombie Category.
- **Classification Explanation**: A short human-readable list of the rules that fired and why, shown alongside the category.
- **Manual Override**: A user-assigned Zombie Category that replaces the classifier's verdict, persisted in localStorage and reversible; the classifier's original verdict stays visible.
- **Merchant Pattern**: Recurring structural features of a merchant's transactions (frequency, amount consistency, description similarity) used as classifier inputs.
- **Active Graveyard**: The collection of detected Subscriptions that have not been exorcised; the default graveyard view.
- **Exorcised Graveyard**: The separate, visually distinct collection of Subscriptions the user has exorcised; Subscriptions in this collection are excluded from the Active Graveyard and from Estimated Savings.
- **Exorcise Action**: The user-initiated, in-app tracking action that moves a Subscription from the Active Graveyard to the Exorcised Graveyard. An in-app tracking action only; an Exorcise Action never cancels a real bank payment or provider subscription.
- **Restore Action**: The user-initiated action that moves a Subscription from the Exorcised Graveyard back to the Active Graveyard, reversing the Exorcise Action's tracking effect.
- **Permanent Removal**: The user-initiated, irreversible deletion of a Subscription from both graveyards and from persisted state; gated by a Confirmation Step.
- **Confirmation Step**: An explicit, separate user confirmation dialog that must be acknowledged before a Permanent Removal is executed.
- **Tombstone Card**: The dedicated gravestone-style card rendered for each Subscription in either graveyard, showing merchant name, recurring amount, Payment Frequency, Annual Equivalent, and Cancellation Status.
- **Cancellation Status**: The per-Subscription state indicating whether the Subscription is exorcised (in-app tracked as cancelled) or active.
- **Status Filter**: The graveyard-wide view control restricting displayed Subscriptions to active, exorcised, or all.
- **Operation History**: The append-ordered log of Operation Entries recording which Subscriptions were exorcised, restored, or permanently removed, and when.
- **Operation Entry**: One record in the Operation History, containing at minimum the Subscription id, the operation type, and a timestamp.
- **Real-World Cancellation Steps**: The cancellation instructions surfaced by the existing `src/lib/cancel.ts` content; the actions a user must actually take with the provider to stop the real bank charge.
- **Storage Failure Fallback**: The try/catch behavior that keeps the app fully usable in memory when localStorage is unavailable, degrading persistence only.
- **Cancellation Assistant**: The client-side feature set (Requirements 33–41) that helps the user cancel a real-world subscription: subscription detail view, provider cancellation guidance, cancellation status lifecycle, notes, and follow-up reminders. The Cancellation Assistant never performs the real cancellation itself.
- **Cancellation Lifecycle**: The per-Subscription status machine with the states Detected, Requested, and Confirmed. Legal forward transitions require explicit user actions; revert paths return to earlier states.
- **Detected State**: The initial Cancellation Lifecycle state of every detected Subscription: recurring payment identified, no cancellation activity recorded.
- **Requested State**: The Cancellation Lifecycle state meaning the user has asked the provider to cancel (out of the app's control); entered only by an explicit user action marking the Subscription "cancellation requested".
- **Confirmed State**: The Cancellation Lifecycle state meaning the user has verified with the provider that the cancellation took effect; entered only by a deliberate user action carrying the Provider Confirmation Acknowledgment.
- **Provider Confirmation Acknowledgment**: The explicit "I confirmed this with the provider" checkbox/action that must be completed before the Confirmed State is entered.
- **Verified Cancellation URL**: A curated, human-checked provider cancellation URL stored in the extended KNOWN_SERVICES data in `src/lib/cancel.ts` for the top 20 services; the only URLs the app displays as direct cancellation links.
- **Provider Search Link**: A web-search URL (constructed for the merchant name) shown when no Verified Cancellation URL exists; opened only on explicit user click with `target="_blank" rel="noopener"`.
- **Cancellation Note**: Free-form, user-authored text attached to a Subscription, persisted via the existing localStorage pattern (ids and metadata only).
- **Follow-Up Reminder**: An in-app, user-set date per Subscription (for example "check whether the charge stopped"), surfaced in the graveyard and ghost guide when due; no push notifications, no service workers.
- **Price Change**: A difference in recurring amount between two consecutive cycles of a Subscription's Payment History, within the 20% fluctuation tolerance of Requirement 4.
- **Price Change Record**: One entry describing a Price Change: the previous amount, the new amount, the cycle date, the absolute difference, and the percentage change.
- **Price Creep Detector**: The client-side analysis component that derives Price Change Records from each Subscription's Payment History and computes the annualized cost of price increases.
- **Annualized Creep Impact**: The additional yearly expenditure caused by a Price Change, computed as the per-period delta multiplied by the number of periods per year of the Subscription's Payment Frequency (12 for monthly, 4 for quarterly, 1 for yearly), expressed in Monthly/Annual Equivalent terms consistent with Requirements 12–16.
- **Renewal Radar**: The client-side dashboard and analysis feature that projects upcoming payment dates from historical recurrence patterns and surfaces approaching renewals and unusual payment changes.
- **Renewal Window**: The period before an estimated renewal during which the Renewal Radar highlights the Subscription, spanning from the configurable Lead Time before the Next Estimated Payment Date to the date itself.
- **Lead Time**: The configurable number of days before a projected renewal at which a Radar Warning first appears; the default is 14 days.
- **Radar Warning**: The visual indicator rendered for a Subscription whose projected renewal falls within its Renewal Window or whose recent Payment History shows a Price Change.
- **Radar Timeline**: A per-Subscription visualization of past charges and projected renewals rendered with plain CSS or inline SVG (a Chart in the sense of the existing glossary).
- **Estimate Label**: The mandatory "estimated" wording attached to every projected renewal date and annualized creep figure, mirroring the honesty constraint of Requirement 30; predicted dates are never presented as confirmed billing dates.

## Requirements

### Requirement 1: Multi-Frequency Detection

**User Story:** As a user, I want Poltergeist to detect monthly, quarterly, and yearly recurring payments, so that all my subscriptions are uncovered, not just monthly ones.

#### Acceptance Criteria

1. WHEN a parsed transaction list contains a group of at least 3 Transactions with the same Merchant Key, consistent amounts, and consecutive dates approximately 3 months apart, THE Intelligent Detection Engine SHALL classify the group as a quarterly Subscription.
2. WHEN a parsed transaction list contains a group of at least 3 Transactions with the same Merchant Key, consistent amounts, and consecutive dates approximately 12 months apart, THE Intelligent Detection Engine SHALL classify the group as a yearly Subscription.
3. WHEN a group matches the cadence of more than one frequency (for example 3 charges 12 months apart also look like 12-month-spaced data), THE Intelligent Detection Engine SHALL classify the group using the frequency whose expected-interval model best fits the observed intervals.
4. WHEN the rows of a Bank Statement CSV are reordered in any permutation, THE Intelligent Detection Engine SHALL detect the same set of Subscriptions with the same frequencies as with the original order (order-invariance property).
5. FOR ALL synthetic series generated at monthly, quarterly, or yearly cadence with per-cycle drift within the frequency's tolerance, THE Intelligent Detection Engine SHALL classify the series with the correct Payment Frequency (property-based test).

### Requirement 2: Merchant Grouping Robustness

**User Story:** As a user, I want transactions from the same merchant to be grouped together even when the bank mangles the description, so that no subscription hides behind noise.

#### Acceptance Criteria

1. WHEN two Transaction descriptions differ only by abbreviations, reference numbers, prefixes, or suffixes (for example "NETFLIX.COM 4028 3920" and "NETFLIX.COM 8829 1123"), THE Merchant Grouping step SHALL map both Transactions to the same Merchant Key.
2. WHEN two Transaction descriptions normalize to Merchant Keys that differ only by case, whitespace, or punctuation, THE Merchant Grouping step SHALL map them to the same Merchant Key.
3. THE Merchant Grouping step SHALL be deterministic: FOR ALL Transaction lists, the same list in any row order SHALL produce the same set of Merchant Keys with the same member transactions (order-invariance property).
4. WHEN a merchant group contains transactions with dates or amounts that make only a subset of them part of a recurring cadence, THE Intelligent Detection Engine SHALL evaluate the recurring subset independently of the group's other transactions.
5. FOR ALL pairs of descriptions where one is the other plus reference-number, abbreviation, prefix, or suffix noise, THE Merchant Grouping step SHALL produce equal Merchant Keys (round-trip/identity property for merchant normalization).

### Requirement 3: Date Drift Tolerance Per Frequency

**User Story:** As a user, I want detection to survive weekend and billing-cycle date drift, so that subscriptions that charge a few days early or late are still caught.

#### Acceptance Criteria

1. WHEN a monthly series drifts by up to 7 days per cycle from the expected monthly date, THE Intelligent Detection Engine SHALL still classify the series as monthly.
2. WHEN a quarterly series drifts by up to 14 days per cycle from the expected quarterly date, THE Intelligent Detection Engine SHALL still classify the series as quarterly.
3. WHEN a yearly series drifts by up to 30 days per cycle from the expected yearly date, THE Intelligent Detection Engine SHALL still classify the series as yearly.
4. WHEN any series contains a single cycle whose drift exceeds its frequency's tolerance, THE Intelligent Detection Engine SHALL exclude the series from detected Subscriptions or split the group so the qualifying portion is evaluated independently, and the result SHALL be deterministic.
5. FOR ALL generated monthly series with per-cycle drift in [0, 7] days, quarterly series with drift in [0, 14] days, and yearly series with drift in [0, 30] days, THE Intelligent Detection Engine SHALL detect each series (property-based test).

### Requirement 4: Amount Fluctuation Tolerance

**User Story:** As a user, I want small price hikes and taxes not to break detection, so that a subscription that went from $9.99 to $10.49 is still recognized.

#### Acceptance Criteria

1. WHEN a series' amount changes by up to 20% between consecutive cycles, THE Intelligent Detection Engine SHALL still classify the series as recurring.
2. IF a series' amount changes by more than 20% in a single cycle, THEN THE Intelligent Detection Engine SHALL exclude the series from detected Subscriptions.
3. THE Intelligent Detection Engine SHALL report each Subscription's cost as the median amount of its Payment History.
4. FOR ALL generated recurring series with per-cycle amount variation at or below 20%, THE Intelligent Detection Engine SHALL detect the series and report a median cost between the series' minimum and maximum amounts (property-based test).

### Requirement 5: One-Time Purchase Exclusion

**User Story:** As a user, I want my one-off purchases left out of the graveyard, so that only real zombies haunt me.

#### Acceptance Criteria

1. WHEN a merchant group contains fewer than 3 transactions forming a recurring cadence, THE Intelligent Detection Engine SHALL exclude the group from detected Subscriptions.
2. WHEN a transaction occurs exactly once with no other transactions sharing its Merchant Key, THE Intelligent Detection Engine SHALL exclude that transaction from detected Subscriptions.
3. WHEN a series contains a single gap that breaks the cadence such that no run of at least 3 cadence-conforming transactions remains, THE Intelligent Detection Engine SHALL exclude the series.
4. FOR ALL generated one-time purchases (1 or 2 transactions with arbitrary descriptions, dates, and amounts), THE Intelligent Detection Engine SHALL produce no Subscription for them (anti-false-positive property).

### Requirement 6: Detection Confidence

**User Story:** As a user, I want to know how sure the engine is about each detection, so that I can review low-confidence gravestones before exorcising.

#### Acceptance Criteria

1. WHEN a Subscription is detected, THE Intelligent Detection Engine SHALL assign it a Detection Confidence in the closed interval [0.0, 1.0].
2. WHEN a series perfectly matches its frequency's expected intervals, amounts, and minimum occurrence count, THE Intelligent Detection Engine SHALL assign a Detection Confidence of at least 0.9.
3. WHEN a series matches only at the tolerance edges (maximum drift, near-maximum amount fluctuation, or exactly the minimum occurrence count), THE Intelligent Detection Engine SHALL assign a Detection Confidence strictly lower than that of an otherwise identical perfect series (monotonicity).
4. THE Intelligent Detection Engine SHALL compute confidence deterministically from the series' observable properties (interval fit, amount stability, occurrence count), so FOR ALL permutations of the input rows the confidence of each detected Subscription is identical (property-based test).
5. THE Poltergeist UI SHALL display each Subscription's Detection Confidence on its Gravestone Card, and SHALL visually distinguish confidences below 0.7 as "shaky hauntings" pending user review.

### Requirement 7: Next Estimated Payment Date

**User Story:** As a user, I want to know when the next charge is coming, so that I can exorcise before paying again.

#### Acceptance Criteria

1. WHEN a Subscription is detected, THE Intelligent Detection Engine SHALL compute the Next Estimated Payment Date as the last transaction date plus the detected frequency's nominal interval, adjusted by the series' average observed drift.
2. FOR ALL detected monthly Subscriptions, THE Next Estimated Payment Date SHALL fall between 28 and 35 days after the last transaction date; FOR ALL quarterly Subscriptions, between 88 and 95 days; FOR ALL yearly Subscriptions, between 360 and 375 days (property-based test).
3. WHEN the detected frequency is yearly, THE Poltergeist UI SHALL also show the equivalent monthly cost (amount divided by 12) on the Gravestone Card so the souls-saved accounting stays comparable.
4. THE Next Estimated Payment Date SHALL be deterministic: recomputing it from the same Payment History SHALL always yield the same date.

### Requirement 8: Payment History Display

**User Story:** As a user, I want to see each subscription's charge history, so that I can verify the detection before cancelling.

#### Acceptance Criteria

1. WHEN a Gravestone Card is displayed, THE Poltergeist UI SHALL render its Payment History as a chronological list of transaction dates and amounts.
2. THE Poltergeist UI SHALL sort each Payment History by date ascending, with ties broken deterministically by amount then description.
3. WHEN the user clicks the Exorcise button, THE Poltergeist UI SHALL keep the Payment History and all detection metadata visible on the exorcised Gravestone Card.

### Requirement 9: CSV Parsing Compatibility

**User Story:** As a developer, I want the existing CSV parsing to keep working unchanged, so that this upgrade does not regress the app.

#### Acceptance Criteria

1. THE Existing CSV Parser (`src/lib/csv.ts` `parseCsv` and `toCsv`) SHALL preserve its current signatures, error behavior, and skipped-row accounting.
2. FOR ALL valid Bank Statement CSV files, parsing then printing then parsing SHALL still produce an equivalent list of Transactions (round-trip property, carried over from the base spec).
3. WHEN the detection pipeline runs, THE Intelligent Detection Engine SHALL consume the same `Transaction[]` output of the Existing CSV Parser without any change to the CSV format or the `Transaction` type's existing fields.

### Requirement 10: Client-Side Processing

**User Story:** As a user, I want the upgraded engine to keep everything in my browser, so that my financial data never leaves my device.

#### Acceptance Criteria

1. THE Intelligent Detection Engine SHALL perform all merchant grouping, frequency classification, confidence scoring, and next-payment estimation entirely in the browser.
2. THE Poltergeist app SHALL make zero network requests containing user transaction data; the only external requests permitted are static asset fetches from the app's own origin during load.
3. WHEN the detection pipeline runs, no transaction data SHALL be written to localStorage or any other persistence mechanism beyond the exorcise state already present in the base app.

### Requirement 11: Property-Based Test Suite for Detection

**User Story:** As a developer, I want comprehensive fast-check property tests for the intelligent engine, so that refactors and tuning do not silently break detection or introduce false positives.

#### Acceptance Criteria

1. WHEN the test suite runs, THE property-based tests SHALL verify order invariance: for any permutation of input transactions, the detected Subscriptions (ids, frequencies, costs, confidences, next payment dates) are identical.
2. WHEN the test suite runs, THE property-based tests SHALL verify frequency classification: generated monthly, quarterly, and yearly series are each classified with the correct Payment Frequency.
3. WHEN the test suite runs, THE property-based tests SHALL verify drift tolerance per frequency (Requirement 3, criterion 5) and amount-fluctuation tolerance (Requirement 4, criterion 4).
4. WHEN the test suite runs, THE property-based tests SHALL verify one-time-purchase exclusion (Requirement 5, criterion 4) and that the >20% single-cycle amount jump is excluded.
5. WHEN the test suite runs, THE property-based tests SHALL verify confidence bounds (all confidences in [0.0, 1.0]) and the next-payment-date window math (Requirement 7, criterion 2).
6. WHEN the test suite runs, THE property-based tests SHALL verify a metamorphic bound: the number of transactions across all detected Subscriptions is less than or equal to the input transaction count, and every grouped transaction appears in the input.
7. WHEN the test suite runs, THE unit tests SHALL cover merchant-grouping edge cases (reference numbers, abbreviations, prefixes, suffixes, case/punctuation variants) and boundary cases for drift and amount tolerances.

## Traceability to Existing App

- The engine replaces the internals of `src/lib/detect.ts` (`detectSubscriptions`); its input `Transaction[]` and output `Subscription[]` shapes extend `src/state/types.ts` (adding `frequency`, `confidence`, `nextPaymentDate`, and Payment History fields while retaining `id`, `name`, `monthlyCost`, `durationMonths`, `transactions`, `steps`).
- CSV parsing (`src/lib/csv.ts`) and the reducer/state contract (Requirement 9) are untouched in behavior; `src/state/reducer.ts` `SET_TRANSACTIONS` continues to derive subscriptions.
- UI extensions target `src/components/GravestoneCard.tsx` (frequency badge, confidence, payment history, next payment date), `GravestoneList.tsx` (shaky-haunting sorting/filtering), and the Ghost Guide messaging; the exorcise flow and Souls Saved Counter keep their base-spec behavior, with yearly costs normalized per Requirement 7, criterion 3.
- The base spec's privacy requirement (poltergeist steering) is preserved by Requirement 10.
- The Money Drain Calculator (Requirements 12–16) adds pure calculation helpers in a new `src/lib/calc.ts` (equivalents, totals, rounding) and new dashboard components (e.g. `src/components/DrainCalculator.tsx`, `src/components/charts/`), consuming the existing state in `src/state/` and extending the reducer with a Cancellation Set action; the exorcise flow remains the source of Actual Savings.
- Money Drain Calculator tests live in `tests/unit/calc.test.ts` and `tests/properties/calc.permutation.test.ts` (model-based totals, toggle idempotence, rounding), alongside the existing `tests/` suites.
- The Zombie Classifier lives in a new `src/lib/classify.ts` (pure, rule-based, deterministic); `Subscription` gains `category`, `riskLevel`, `classificationConfidence`, `classificationExplanation`, and `override` fields in `src/state/types.ts`, with override persistence extending the existing localStorage helper pattern in `src/state/reducer.ts`.
- Classification UI targets `src/components/GravestoneCard.tsx` (category badge, risk/confidence display, explanation, override control) and `src/components/GravestoneList.tsx` (risk-then-confidence sorting); tests live in `tests/unit/classify.test.ts` and `tests/properties/classify.permutation.test.ts`.



### Requirement 12: Expenditure Dashboard Calculations

**User Story:** As a user, I want a Money Drain Calculator dashboard, so that I can see how much my subscriptions cost me in total.

#### Acceptance Criteria

1. WHEN the Money Drain Calculator is displayed, THE Money Drain Calculator SHALL show: total monthly subscription expenditure (sum of Monthly Equivalents), estimated annual expenditure (sum of Annual Equivalents), the number of detected Subscriptions, and Estimated Savings (monthly and annual) from the Cancellation Set.
2. THE Money Drain Calculator SHALL compute Monthly Equivalents using the exact conversion constants: monthly = cost, quarterly = cost / 3, yearly = cost / 12; Annual Equivalent = Monthly Equivalent * 12.
3. THE Money Drain Calculator SHALL apply Rounding (half-up, 2 decimal places, once per conversion) to every displayed currency value, and SHALL apply the same Rounding rules in every calculation and test.
4. FOR ALL non-empty sets of detected Subscriptions with mixed frequencies, THE Money Drain Calculator's total monthly expenditure SHALL equal the half-up-cent-rounded sum of each Subscription's Monthly Equivalent (property-based test).
5. WHEN the set of detected Subscriptions is empty, THE Money Drain Calculator SHALL display zero expenditure, zero Estimated Savings, and a friendly empty-state message in the ghost guide's voice.

### Requirement 13: Cancellation Selection and Dynamic Recomputation

**User Story:** As a user, I want to select subscriptions I might cancel, so that I can see my potential savings update live.

#### Acceptance Criteria

1. WHEN the user toggles a Subscription into or out of the Cancellation Set, THE Money Drain Calculator SHALL recompute Estimated Savings (monthly and annual) and all dependent displays within the same render pass, with no manual refresh.
2. WHEN the Cancellation Set is empty, THE Money Drain Calculator SHALL display Estimated Savings of zero for both monthly and annual values.
3. WHEN the user selects or removes Subscriptions from the Cancellation Set in any order, THE final Estimated Savings SHALL depend only on the final Cancellation Set, not the order of toggles (idempotence/commutativity property).
4. FOR ALL subsets of detected Subscriptions, THE Estimated Savings monthly value SHALL equal the half-up-cent-rounded sum of Monthly Equivalents of that subset (property-based test over generated subsets).
5. THE Money Drain Calculator SHALL label Estimated Savings clearly as potential/estimated, visually and textually distinct from Actual Savings.

### Requirement 14: Charts and Breakdowns

**User Story:** As a user, I want visual charts of where my money goes, so that I can spot the biggest drains at a glance.

#### Acceptance Criteria

1. WHEN the Money Drain Calculator is displayed, THE Poltergeist UI SHALL render a spending-distribution Chart by merchant (Monthly Equivalent per merchant) and a spending-distribution Chart by billing frequency (monthly, quarterly, yearly totals).
2. WHEN the Money Drain Calculator is displayed, THE Poltergeist UI SHALL render a breakdown of the most expensive Subscriptions, ranked by Monthly Equivalent descending.
3. THE Poltergeist UI SHALL render every Chart using only plain CSS and inline SVG; the app SHALL NOT add any chart or visualization library to its dependencies (steering constraint).
4. WHEN the Cancellation Set changes, THE Charts and breakdowns SHALL recompute from the same underlying Subscription data without stale values.
5. WHEN a chart slice's value rounds to zero cents, THE Poltergeist UI SHALL either omit the slice or render it with a zero label, without distorting the other slices' proportions.

### Requirement 15: Estimated vs Actual Savings Distinction

**User Story:** As a user, I want to clearly see what I could save versus what I have actually saved, so that I never confuse potential with real money.

#### Acceptance Criteria

1. THE Money Drain Calculator SHALL display Actual Savings (derived from the existing exorcised/souls-saved totals) in a separate visual element from Estimated Savings, using the base app's toxic-green styling for Actual Savings.
2. WHEN a Subscription in the Cancellation Set is subsequently exorcised, THE Money Drain Calculator SHALL remove that Subscription's contribution from Estimated Savings and reflect it in Actual Savings, with no double counting.
3. FOR ALL states of the app, THE sum of Estimated Savings and Actual Savings SHALL count each Subscription's cost at most once across the two figures (no-double-counting property).

### Requirement 16: Calculation Test Suite

**User Story:** As a developer, I want thorough tests for the Money Drain Calculator's math, so that rounding and frequency conversions never silently drift.

#### Acceptance Criteria

1. WHEN the test suite runs, THE unit tests SHALL cover billing-frequency conversions (monthly, quarterly, yearly to Monthly and Annual Equivalents) with exact expected cent values.
2. WHEN the test suite runs, THE unit tests SHALL cover Rounding edge cases (e.g., 0.005, 10.995, values requiring half-up ties) and currency display formatting.
3. WHEN the test suite runs, THE property-based tests SHALL verify that mixed-frequency total calculations equal the independently computed rounded sum of per-Subscription equivalents for generated Subscription sets (model-based comparison).
4. WHEN the test suite runs, THE property-based tests SHALL verify Cancellation Set toggle recomputation: any sequence of toggles ending in the same set produces identical Estimated Savings (idempotence property).
5. WHEN the test suite runs, THE tests SHALL verify that a quarterly cost of Q produces Monthly Equivalent Q/3 rounded half-up to cents, and a yearly cost of Y produces Y/12 rounded half-up to cents, for generated currency values.


### Requirement 17: Rule-Based Classification Engine

**User Story:** As a user, I want each detected subscription labeled by what kind of zombie it is, so that I know which graves to visit first.

#### Acceptance Criteria

1. WHEN a Subscription is detected, THE Zombie Classifier SHALL assign it exactly one Zombie Category: Active Subscription, Potentially Forgotten, Price Increased, Duplicate Subscription, Unusual Payment, or Needs Investigation.
2. WHEN a Subscription has been recurring for a long time with stable charges and no amount changes, THE Zombie Classifier SHALL classify it as Potentially Forgotten.
3. WHEN a Subscription's Payment History shows an amount increase between cycles while remaining recurring, THE Zombie Classifier SHALL classify it as Price Increased.
4. WHEN two detected Subscriptions share the same Merchant Key (or near-identical normalized merchant names) at the same Payment Frequency, THE Zombie Classifier SHALL classify both as Duplicate Subscription.
5. WHEN a Subscription contains a transaction whose amount is an outlier relative to that merchant's own history, THE Zombie Classifier SHALL classify it as Unusual Payment.
6. WHEN a Subscription presents ambiguous or insufficient signals, THE Zombie Classifier SHALL classify it as Needs Investigation.
7. WHEN a Subscription matches no rule other than clean recurring behavior, THE Zombie Classifier SHALL classify it as Active Subscription.
8. THE Zombie Classifier SHALL derive the Risk Level deterministically from the triggered rules, and FOR ALL identical Payment Histories the assigned (category, risk, confidence) triple SHALL be identical.

### Requirement 18: Classification Transparency

**User Story:** As a user, I want to know why a subscription was labeled, so that I can trust or dispute the verdict.

#### Acceptance Criteria

1. WHEN a Subscription is classified, THE Poltergeist UI SHALL display its Zombie Category, Risk Level, Classification Confidence, and a short Classification Explanation listing every rule that fired and the evidence that triggered it.
2. THE rule set (rule names, conditions, priorities) SHALL be inspectable in code and stable across releases; each rule SHALL have a stable identifier referenced by the Classification Explanation.
3. WHEN the classifier runs twice on the same input, THE classification result (category, risk, confidence, explanation) SHALL be identical (idempotence).
4. THE Classification Explanation SHALL reference only observable evidence (frequency, amounts, dates, merchant patterns) and SHALL never include user-identifying data.

### Requirement 19: Rule Conflict Resolution

**User Story:** As a user, I want consistent verdicts when multiple rules fire, so that categories are not arbitrary.

#### Acceptance Criteria

1. WHEN multiple rules fire for one Subscription, THE Zombie Classifier SHALL resolve the Zombie Category by a fixed deterministic priority: Duplicate Subscription > Unusual Payment > Price Increased > Potentially Forgotten > Active Subscription, with Needs Investigation reserved for ambiguous or insufficient evidence per Requirement 20.
2. WHEN multiple rules fire, THE Classification Explanation SHALL list all triggered rules (not only the winning one), each with its evidence.
3. FOR ALL permutations of the input transactions, THE resolved category and explanation of each Subscription SHALL be identical (order-invariance property).

### Requirement 20: Missing-Information Conservatism

**User Story:** As a user, I want the classifier to admit uncertainty, so that it never invents a verdict from thin evidence.

#### Acceptance Criteria

1. WHEN a Subscription's history is short (fewer than 3 cycles), sparse, or has only one amount data point, THE Zombie Classifier SHALL classify it as Needs Investigation rather than guessing a stronger category.
2. WHEN evidence for a stronger category is borderline (for example an amount outlier only slightly beyond the outlier threshold), THE Zombie Classifier SHALL prefer Needs Investigation.
3. FOR ALL generated Subscriptions with insufficient or ambiguous evidence, THE Zombie Classifier SHALL assign Needs Investigation (anti-false-positive property).

### Requirement 21: Manual Override

**User Story:** As a user, I want to correct the classifier, so that my own knowledge wins over the algorithm.

#### Acceptance Criteria

1. WHEN the user changes a Subscription's category, THE Poltergeist UI SHALL record the Manual Override, display it in place of the classifier's verdict, and keep the classifier's original verdict visible alongside it.
2. THE Poltergeist app SHALL persist Manual Overrides in localStorage (mirroring the exorcise-state pattern) and SHALL restore them on load, keyed by Subscription id.
3. WHEN the user reverts an override, THE Poltergeist UI SHALL restore the classifier's original verdict.
4. WHEN the same Subscription is overridden repeatedly, THE final displayed category SHALL equal the last override (idempotence).
5. FOR ALL orderings of override and revert actions ending in the same state, THE displayed category SHALL be identical.

### Requirement 22: Category Display in the Graveyard Aesthetic

**User Story:** As a user, I want each category visible at a glance on the gravestone, so that the graveyard tells the whole story.

#### Acceptance Criteria

1. WHEN a Gravestone Card is displayed, THE Poltergeist UI SHALL render a distinct visual indicator (label, icon, and border/marker color) per Zombie Category, consistent with the existing haunted aesthetic and steering palette.
2. THE Poltergeist UI SHALL display the Risk Level and Classification Confidence on the card, and SHALL visually distinguish high-risk categories.
3. WHEN a category changes (by classifier or override), THE Ghost Guide SHALL narrate it with a cheeky, category-appropriate, non-shaming message.
4. THE Poltergeist UI SHALL sort the graveyard by Risk Level descending, then by Classification Confidence descending, so the most suspicious zombies rise first.

### Requirement 23: Classification Test Suite

**User Story:** As a developer, I want thorough tests for classification, so that the rules stay accurate and conflicts resolve deterministically.

#### Acceptance Criteria

1. WHEN the test suite runs, THE unit tests SHALL cover each Zombie Category's trigger conditions with exact expected verdicts (accuracy).
2. WHEN the test suite runs, THE tests SHALL cover conflicting-rule scenarios (multiple rules firing) asserting the priority order of Requirement 19.
3. WHEN the test suite runs, THE tests SHALL cover missing-information scenarios (short history, single amount data point, sparse dates) asserting Needs Investigation.
4. WHEN the test suite runs, THE tests SHALL cover unusual transaction patterns (amount outliers, erratic cadence) asserting correct categories and no crash.
5. WHEN the test suite runs, THE property-based tests SHALL verify order invariance of classifications, the [0,1] bounds of Classification Confidence, and the anti-false-positive property of Requirement 20.
6. WHEN the test suite runs, THE tests SHALL verify Manual Override persistence, revert, and last-write-wins idempotence.


### Requirement 24: Exorcise Action and Separated Graveyards

**User Story:** As a user, I want to exorcise unwanted subscriptions into a separate graveyard section, so that my active list stays clean while exorcised subscriptions remain reviewable.

#### Acceptance Criteria

1. WHEN the user performs the Exorcise Action on a selected Subscription, THE Poltergeist app SHALL move that Subscription from the Active Graveyard to the Exorcised Graveyard, and the two collections SHALL be displayed as separate, visually distinct sections.
2. WHEN a Subscription is in the Exorcised Graveyard, THE Poltergeist UI SHALL exclude that Subscription from the Active Graveyard list, from the Money Drain Calculator's expenditure totals, and from the Cancellation Set, so a Subscription appears in exactly one graveyard at any time.
3. WHEN a Subscription is exorcised, THE Souls Saved Counter and Actual Savings SHALL include that Subscription's cost exactly once (consistency with Requirements 15 and 22).
4. THE Poltergeist UI SHALL offer a multi-select affordance on active Tombstone Cards so the user can select one or more Subscriptions before performing the Exorcise Action.
5. FOR ALL sequences of Exorcise and Restore Actions ending in the same set of exorcised Subscription ids, THE graveyard state SHALL be identical (order-invariance property).

### Requirement 25: Tombstone Card Content

**User Story:** As a user, I want each subscription's tombstone to show the essential facts, so that I can decide its fate at a glance.

#### Acceptance Criteria

1. WHEN a Subscription is rendered, THE Poltergeist UI SHALL display a Tombstone Card containing: merchant name, recurring amount (Monthly Equivalent), Payment Frequency, Annual Equivalent, and Cancellation Status.
2. WHEN a Subscription is exorcised, THE Tombstone Card SHALL display its Cancellation Status as exorcised, using the base app's toxic-green styling consistent with the exorcise aesthetic.
3. THE Tombstone Card SHALL render the same core fields for active and exorcised Subscriptions, so moving between graveyards never hides information.
4. WHEN a Tombstone Card is displayed, THE Poltergeist UI SHALL render all currency values using the Money Drain Calculator's Rounding rules (half-up, 2 decimal places, per Requirement 12, criterion 3).

### Requirement 26: Restore and Permanent Removal

**User Story:** As a user, I want to undo an exorcism or delete a subscription for good, so that the graveyard reflects my true intentions.

#### Acceptance Criteria

1. WHEN the user performs the Restore Action on an exorcised Subscription, THE Poltergeist app SHALL move that Subscription back to the Active Graveyard and remove its contribution from Actual Savings, with no double counting against Estimated Savings.
2. WHEN the user invokes Permanent Removal on a Subscription, THE Poltergeist UI SHALL first present a Confirmation Step that names the Subscription and states the action is irreversible; THE Permanent Removal SHALL execute only after the user explicitly confirms.
3. IF the user dismisses the Confirmation Step without confirming, THEN THE Poltergeist UI SHALL keep the Subscription in its current graveyard unchanged.
4. WHEN a Permanent Removal is confirmed, THE Poltergeist app SHALL delete the Subscription from both graveyards, from the Cancellation Set, and from persisted state, and the deletion SHALL not be reversible through the UI.
5. THE Poltergeist UI SHALL expose the Restore, Permanent Removal, and transaction-history view options on every exorcised Tombstone Card, and the Permanent Removal option on active cards SHALL be available only through the card's action set with the same Confirmation Step.

### Requirement 27: Transaction History View

**User Story:** As a user, I want to view a subscription's full transaction history, so that I can verify the evidence before exorcising or restoring it.

#### Acceptance Criteria

1. WHEN the user selects the history option on a Tombstone Card, THE Poltergeist UI SHALL display that Subscription's Payment History (chronological dates and amounts, per Requirement 8) without leaving the graveyard view.
2. WHEN the Transaction History view is displayed for an exorcised Subscription, THE Poltergeist UI SHALL keep it read-only and SHALL offer the Restore Action from within the view.
3. WHEN the user closes the Transaction History view, THE Poltergeist UI SHALL return to the graveyard state (filter and selection) it left.

### Requirement 28: Status Filtering

**User Story:** As a user, I want to filter the graveyard by status, so that I can focus on active hauntings or review my exorcisms.

#### Acceptance Criteria

1. THE Poltergeist UI SHALL provide a Status Filter with at least the options active, exorcised, and all.
2. WHEN the Status Filter is set to active, THE graveyard view SHALL display only Active Graveyard Subscriptions; WHEN set to exorcised, only Exorcised Graveyard Subscriptions; WHEN set to all, every non-permanently-removed Subscription.
3. WHEN the Status Filter is active, THE Poltergeist UI SHALL remember the chosen filter for the session and SHALL re-apply it after any Exorcise, Restore, or Permanent Removal action.
4. FOR ALL graveyard states and filter settings, THE number of displayed Tombstone Cards SHALL equal the number of Subscriptions whose Cancellation Status matches the filter (completeness property).

### Requirement 29: Operation History Log

**User Story:** As a user, I want a log of past exorcisms and restorations, so that I can understand what I did and when.

#### Acceptance Criteria

1. WHEN an Exorcise, Restore, or Permanent Removal executes, THE Poltergeist app SHALL append one Operation Entry (Subscription id, operation type, timestamp) to the Operation History.
2. THE Operation History SHALL be append-ordered and timestamped, and THE Poltergeist UI SHALL display entries newest-first with the Subscription's merchant name, operation type, and timestamp.
3. WHEN a Subscription is exorcised then restored then exorcised again, THE Operation History SHALL contain one entry per operation in execution order, never collapsing or overwriting earlier entries.
4. WHEN the user views the Operation History, THE Poltergeist UI SHALL offer, from each exorcise entry, a shortcut to the corresponding Subscription's Tombstone Card.
5. FOR ALL sequences of operations, THE Operation History's entry count and order SHALL be a faithful chronological record of executed operations (append-only property).

### Requirement 30: No Real-Cancellation Implication

**User Story:** As a user, I want the app to be honest that exorcising is only in-app tracking, so that I never believe my real bank charge was stopped when it wasn't.

#### Acceptance Criteria

1. WHEN the Exorcise Action completes, THE Poltergeist UI SHALL display copy, in the Ghost Guide's voice and on the resulting exorcised Tombstone Card, stating plainly that the Exorcise Action is an in-app tracking action only and does not cancel the real bank payment or provider subscription.
2. WHEN an exorcised Tombstone Card is displayed, THE Poltergeist UI SHALL surface the Real-World Cancellation Steps for that Subscription's merchant, reusing the existing `src/lib/cancel.ts` content, so the user can complete the actual cancellation.
3. THE Poltergeist app SHALL never use wording, iconography, or Souls Saved Counter phrasing that asserts the real-world charge has stopped; Actual Savings SHALL be framed as in-app tracked savings pending real-world cancellation.
4. WHEN the user performs the Exorcise Action, THE Poltergeist UI SHALL require an acknowledgment of the in-app-only meaning before the first Exorcise Action of a session (shown once per session, not per Subscription).

### Requirement 31: Persistence and Storage Safety

**User Story:** As a user, I want my graveyard state and operation log to survive reloads, so that my curation is not lost.

#### Acceptance Criteria

1. THE Poltergeist app SHALL persist the exorcised Subscription ids, permanently-removed ids, and the Operation History via the existing localStorage architecture (the `poltergeist.exorcised` pattern), extending it rather than replacing it.
2. WHEN the app loads, THE Poltergeist app SHALL restore the Exorcised Graveyard, Permanent Removal state, and Operation History from localStorage and reconcile them against the currently detected Subscriptions (unknown ids are dropped).
3. IF localStorage is unavailable or throws, THEN THE Poltergeist app SHALL catch the error, continue fully functional in-memory for the session, and surface a friendly ghost-guide message that persistence is resting in peace.
4. THE persisted payload SHALL contain only Subscription ids, operation metadata (type, timestamp), and merchant names; no transaction data, amounts, or Payment History rows SHALL be persisted (privacy steering, consistent with Requirement 10).
5. FOR ALL sessions ending in the same graveyard and Operation History state, THE state restored on next load SHALL be identical (persistence round-trip property).

### Requirement 32: Graveyard Interaction Test Suite

**User Story:** As a developer, I want thorough tests for the interactive graveyard, so that exorcise, restore, removal, filtering, and history never regress.

#### Acceptance Criteria

1. WHEN the test suite runs, THE tests SHALL verify Exorcise/Restore round trips: exorcising then restoring a Subscription returns the graveyard, Cancellation Set, Actual Savings, and Souls Saved Counter to their pre-exorcise state.
2. WHEN the test suite runs, THE tests SHALL verify Permanent Removal confirmation gating: dismissal leaves state unchanged; only explicit confirmation removes the Subscription everywhere.
3. WHEN the test suite runs, THE tests SHALL verify Status Filter correctness: for generated graveyard states, each filter option displays exactly the matching Subscriptions.
4. WHEN the test suite runs, THE property-based tests SHALL verify Operation History append order and completeness over generated operation sequences (Exorcise, Restore, Permanent Removal interleavings).
5. WHEN the test suite runs, THE tests SHALL verify persistence restore (write, reload, compare) and the Storage Failure Fallback (localStorage throwing leaves the app usable in memory).
6. WHEN the test suite runs, THE tests SHALL verify the no-false-implication copy: the in-app-only disclosure text and Real-World Cancellation Steps linkage are present on exorcise confirmation and exorcised cards.
7. WHEN the test suite runs, THE property-based tests SHALL verify no double counting between the Exorcised Graveyard's Actual Savings and the Money Drain Calculator's Estimated Savings (Requirements 12–16): every Subscription's cost contributes to at most one of the two figures in all generated states.

## Traceability Additions for the Interactive Graveyard (Requirements 24–32)

- Graveyard state lives in `src/state/types.ts` (exorcised ids, removed ids, Operation History) and new reducer actions in `src/state/reducer.ts` (EXORCISE, RESTORE, PERMANENTLY_REMOVE, SET_FILTER, appended OPERATION_LOG entries), extending the existing `poltergeist.exorcised` localStorage helper pattern with try/catch fallback.
- UI targets `src/components/GravestoneList.tsx` (separated sections, Status Filter, multi-select), `src/components/GravestoneCard.tsx` (Tombstone Card fields, action set, confirmation dialog, history view), a confirmation dialog component, and the Ghost Guide copy including the session acknowledgment of Requirement 30; `src/lib/cancel.ts` content is surfaced on exorcised cards.
- The Souls Saved Counter (`src/components/SoulsSavedCounter.tsx`) and the Money Drain Calculator's Actual Savings remain sourced exclusively from the Exorcised Graveyard; Estimated Savings excludes exorcised Subscriptions, preserving Requirements 12–16.
- Tests live in `tests/unit/graveyard.test.tsx` (reducer actions, filtering, confirmation gating, copy presence) and `tests/properties/graveyard.permutation.test.ts` (exorcise/restore invariance, operation-log order, persistence round trip, no-double-counting with `src/lib/calc.ts` totals).


## Cancellation Assistant (Requirements 33–41)

### Requirement 33: Subscription Detail View

**User Story:** As a user, I want to open a detected subscription and see everything about it in one place, so that I can decide and act on the cancellation with full evidence.

#### Acceptance Criteria

1. WHEN the user opens a Subscription (Tombstone Card detail view), THE Poltergeist UI SHALL display: merchant name, recurring payment amount (Monthly Equivalent), Payment Frequency, the original transaction evidence (the Payment History rows, per Requirement 8), and the estimated Annual Equivalent.
2. WHEN the detail view displays currency values, THE Poltergeist UI SHALL compute Monthly and Annual Equivalents with the Money Drain Calculator's exact conversion constants and Rounding rules (half-up, 2 decimal places, once per conversion, Requirements 12–16).
3. WHEN the detail view is opened for an exorcised Subscription, THE Poltergeist UI SHALL render the same fields (read-only where applicable) so graveyard membership never hides cancellation evidence.
4. WHEN the detail view is closed, THE Poltergeist UI SHALL return to the graveyard state (filter and selection) it left, consistent with Requirement 27, criterion 3.

### Requirement 34: Provider Cancellation Guidance

**User Story:** As a user, I want to know exactly how to cancel with the provider, so that I can stop the real charge myself.

#### Acceptance Criteria

1. WHEN a Subscription's merchant matches an entry in the extended KNOWN_SERVICES data, THE Cancellation Assistant SHALL display that service's Verified Cancellation URL as the primary guidance action.
2. THE KNOWN_SERVICES data in `src/lib/cancel.ts` SHALL be extended with Verified Cancellation URLs curated for the top 20 services; each entry SHALL carry the existing cancellation-steps content alongside its Verified Cancellation URL.
3. WHEN a merchant has no Verified Cancellation URL, THE Cancellation Assistant SHALL display the existing step-by-step cancellation instructions and a Provider Search Link constructed as a web search URL for the merchant name.
4. WHEN an external link (Verified Cancellation URL or Provider Search Link) is rendered, THE Poltergeist UI SHALL open it only on an explicit user click, using `target="_blank"` and `rel="noopener"`; the app SHALL NOT auto-navigate, redirect, or fetch these URLs itself.
5. THE Poltergeist app SHALL remain fully client-side: navigation to an external provider site leaves the app, and the app itself SHALL make no network requests on the user's behalf (steering privacy rule, consistent with Requirement 10).
6. FOR ALL merchants in the extended KNOWN_SERVICES data, THE Cancellation Assistant SHALL present exactly one primary guidance action: either a Verified Cancellation URL or the instruction-plus-search fallback, never both and never neither (property-based test).

### Requirement 35: Cancellation Lifecycle Transitions

**User Story:** As a user, I want to track where each cancellation stands, so that I never lose the thread between "detected", "requested", and "confirmed".

#### Acceptance Criteria

1. THE Cancellation Assistant SHALL provide, per Subscription, the states Detected, Requested, and Confirmed, and SHALL transition between them only through explicit user actions.
2. WHEN the user marks a Subscription "cancellation requested", THE Cancellation Assistant SHALL move that Subscription from Detected to Requested and record an Operation Entry in the Operation History (operation type `cancellation_requested`, Requirement 29 format).
3. WHEN the user moves a Subscription to Confirmed, THE Poltergeist UI SHALL first require the Provider Confirmation Acknowledgment ("I confirmed this with the provider"); THE Confirmed State SHALL be entered only after that acknowledgment is completed.
4. WHEN the user reverts a Subscription (Requested back to Detected, or Confirmed back to Requested), THE Cancellation Assistant SHALL perform the revert as an explicit user action and SHALL append a corresponding Operation Entry.
5. IF the app attempts any transition without a preceding explicit user action, THEN THE Cancellation Assistant SHALL reject the transition: the only legal sequences are Detected → Requested → Confirmed, plus the revert paths Requested → Detected and Confirmed → Requested (state-machine legality property).
6. FOR ALL sequences of user actions ending in the same Cancellation Lifecycle state per Subscription, THE resulting lifecycle state SHALL be identical (order-invariance property).

### Requirement 36: Confirmed State and the Exorcised Graveyard

**User Story:** As a user, I want the "confirmed" state to connect cleanly to my exorcise tracking, so that the graveyard reflects reality without double counting.

#### Acceptance Criteria

1. THE Cancellation Lifecycle SHALL be distinct from the in-app Exorcise Action (Requirements 24–32): Detected/Requested/Confirmed track real-world cancellation progress; exorcise tracks the user's in-app decision.
2. WHEN a Subscription enters the Confirmed State, THE Poltergeist UI SHALL offer a one-click affordance to perform the Exorcise Action (moving it to the Exorcised Graveyard), but SHALL NOT perform the exorcise automatically.
3. WHEN a Subscription is in the Confirmed State but not exorcised, THE Money Drain Calculator SHALL continue to include that Subscription in expenditure totals until the Exorcise Action moves it to the Exorcised Graveyard (Requirements 12–16 unchanged).
4. WHEN a Subscription is exorcised, THE Poltergeist UI SHALL retain its Cancellation Lifecycle state (including Confirmed) on the exorcised Tombstone Card and in persisted state, so Restore never loses cancellation progress.
5. WHEN a Confirmed Subscription is restored to the Active Graveyard, THE Cancellation Assistant SHALL keep its Confirmed State (the real-world cancellation did not un-happen), showing the state with a note that the user should verify the charge truly stopped.

### Requirement 37: Cancellation Safety Constraints

**User Story:** As a user, I want absolute honesty about what the app can and cannot do, so that I never believe a real charge was stopped when it wasn't.

#### Acceptance Criteria

1. THE Poltergeist app SHALL NEVER automatically cancel, modify, or attempt to cancel any subscription or provider account, and SHALL NEVER access bank accounts or provider accounts (hard constraint; client-side app with no such capability by design).
2. THE Poltergeist app SHALL NEVER display or record a cancellation as Confirmed without the Provider Confirmation Acknowledgment completed by a deliberate user action (Requirement 35, criterion 3).
3. THE Ghost Guide copy and all UI text SHALL never imply the app performed a cancellation; guidance SHALL be phrased as "you" acting with the provider, consistent with Requirement 30, criterion 3.
4. WHEN a Subscription enters the Confirmed State, THE Poltergeist UI SHALL frame the state as user-attested ("I confirmed this with the provider") rather than app-verified, and the ghost-guide narration SHALL remain cheeky and non-shaming (steering tone).
5. THE Cancellation Assistant SHALL contain no code path that sends provider credentials, bank credentials, or transaction data to any server; the only externally reachable elements are the explicit-click external links of Requirement 34.

### Requirement 38: Cancellation Notes and Follow-Up Reminders

**User Story:** As a user, I want to jot notes and set reminders while chasing a cancellation, so that nothing falls through the cracks.

#### Acceptance Criteria

1. WHEN the user opens a Subscription's detail view, THE Poltergeist UI SHALL offer a free-form Cancellation Note editor; WHEN the note is saved, THE Poltergeist app SHALL persist it via the existing localStorage architecture keyed by Subscription id.
2. WHEN the user sets a Follow-Up Reminder date on a Subscription, THE Poltergeist app SHALL persist the date via the same localStorage pattern and SHALL surface the reminder in the graveyard view and Ghost Guide when the date is due.
3. THE Follow-Up Reminder SHALL be in-app only: THE Poltergeist app SHALL NOT use push notifications, service workers, or any background scheduling; due reminders SHALL appear only while the app is open.
4. WHEN a Follow-Up Reminder is due, THE Poltergeist UI SHALL display it with a distinct due marker (haunted-theme styling) and SHALL offer a shortcut to that Subscription's cancellation guidance (Requirement 34).
5. WHEN the user clears or completes a Follow-Up Reminder, THE Poltergeist app SHALL remove or mark it done via an explicit user action and SHALL NOT resurrect it on reload.

### Requirement 39: Cancellation Status Visualization and Filtering

**User Story:** As a user, I want the three cancellation states visible at a glance, so that I can see which zombies are mid-exorcism.

#### Acceptance Criteria

1. WHEN a Subscription is displayed, THE Poltergeist UI SHALL render a distinct badge and styling per Cancellation Lifecycle state (Detected, Requested, Confirmed) consistent with the haunted aesthetic and steering palette.
2. THE Status Filter (Requirement 28) SHALL be extended with cancellation-lifecycle filtering where sensible (for example filtering to Requested or Confirmed Subscriptions), in addition to the existing active, exorcised, and all options.
3. WHEN a Subscription's Cancellation Lifecycle state changes, THE Ghost Guide SHALL narrate the change with a category- and state-appropriate, non-shaming message (steering tone).
4. FOR ALL graveyard states and cancellation-lifecycle filter settings, THE number of displayed Tombstone Cards SHALL equal the number of Subscriptions whose lifecycle state matches the filter (completeness property, mirroring Requirement 28, criterion 4).

### Requirement 40: Cancellation Assistant Persistence

**User Story:** As a user, I want my cancellation progress, notes, and reminders to survive reloads, so that the chase continues where it left off.

#### Acceptance Criteria

1. THE Poltergeist app SHALL persist Cancellation Lifecycle states, Cancellation Notes, and Follow-Up Reminders via the existing localStorage architecture (extending the `poltergeist.exorcised` pattern), keyed by Subscription id and storing ids and metadata only.
2. THE persisted payload SHALL contain no transaction data, amounts, or Payment History rows beyond merchant names already permitted by Requirement 31, criterion 4 (privacy steering).
3. IF localStorage is unavailable or throws, THEN THE Poltergeist app SHALL catch the error, keep the Cancellation Assistant fully functional in memory for the session, and surface the persistence "resting in peace" message (Storage Failure Fallback, Requirement 31, criterion 3).
4. WHEN the app loads, THE Poltergeist app SHALL restore lifecycle states, notes, and reminders and reconcile them against currently detected Subscriptions, dropping unknown ids (Requirement 31, criterion 2 pattern).
5. FOR ALL sessions ending in the same lifecycle, note, and reminder state, THE state restored on next load SHALL be identical (persistence round-trip property).

### Requirement 41: Cancellation Assistant Test Suite

**User Story:** As a developer, I want thorough tests for the cancellation workflow, so that the safety constraints and state machine can never silently regress.

#### Acceptance Criteria

1. WHEN the test suite runs, THE property-based tests SHALL verify that only legal Cancellation Lifecycle transitions occur: generated transition sequences are applied and any Detected → Confirmed jump (or any transition without its required user action or acknowledgment) SHALL be rejected (state-machine legality property).
2. WHEN the test suite runs, THE property-based tests SHALL verify lifecycle order-invariance (Requirement 35, criterion 6), note and reminder persistence round-trips (write, reload, compare), and the Storage Failure Fallback for the new payload (localStorage throwing leaves the assistant usable in memory).
3. WHEN the test suite runs, THE tests SHALL verify the no-false-claim copy invariants: the in-app-only disclosure (Requirement 30) and the Provider Confirmation Acknowledgment copy are present, and no UI string or ghost-guide narration asserts the app performed or verified a cancellation.
4. WHEN the test suite runs, THE tests SHALL verify URL guidance presence per service: merchants in the extended KNOWN_SERVICES data show their Verified Cancellation URL; all other merchants show instructions plus a Provider Search Link, each rendered with `target="_blank" rel="noopener"` and no auto-navigation (Requirement 34, criterion 6).
5. WHEN the test suite runs, THE unit tests SHALL cover each lifecycle transition, revert, and the Confirmed → exorcise hand-off (Requirement 36), the acknowledgment gating, and reminder due/complete rendering.

## Traceability Additions for the Cancellation Assistant (Requirements 33–41)

- Lifecycle state, notes, and reminders extend `src/state/types.ts` (per-Subscription `cancellationState`, `note`, `reminderDate`) with new reducer actions in `src/state/reducer.ts` (MARK_REQUESTED, CONFIRM_CANCELLATION, REVERT_LIFECYCLE, SET_NOTE, SET_REMINDER, COMPLETE_REMINDER), all persisted via the existing `poltergeist.exorcised` localStorage helper pattern with try/catch fallback.
- The Provider Confirmation Acknowledgment gating lives in the confirmation flow in `src/components/GravestoneCard.tsx` (or a dedicated detail-view component, e.g. `src/components/CancellationAssistant.tsx`), reusing the Confirmation Step pattern of Requirement 26.
- Verified Cancellation URLs and curated top-20 entries extend KNOWN_SERVICES in `src/lib/cancel.ts`; the Provider Search Link is constructed from the merchant name as a search URL and rendered with `target="_blank" rel="noopener"` on explicit user click only.
- Annual Equivalent display reuses `src/lib/calc.ts` conversions and Rounding (Requirements 12–16); lifecycle entries are appended to the Operation History (Requirement 29) via the existing log mechanism.
- Tests live in `tests/unit/cancel-assistant.test.tsx` (transitions, acknowledgment gating, copy invariants, URL rendering) and `tests/properties/cancel-assistant.permutation.test.ts` (legal-sequence state machine, order invariance, persistence round trip, guidance presence per service).


## Price Creep Detector and Renewal Radar (Requirements 42–48)

### Requirement 42: Price Change Analysis

**User Story:** As a user, I want to see exactly how a subscription's price moved over time, so that slow price creep never slips past me.

#### Acceptance Criteria

1. WHEN a Subscription is detected, THE Price Creep Detector SHALL analyze its Payment History and produce one Price Change Record for every pair of consecutive cycles whose amounts differ, covering both increases and decreases.
2. WHEN a Price Change Record is produced, THE Price Creep Detector SHALL compute the absolute difference (current amount minus previous amount) and the percentage change (absolute difference divided by previous amount, times 100), applying the Rounding conventions of Requirements 12–16 (half-up, 2 decimal places, once per computation).
3. WHEN a Subscription's Payment History contains cycles with identical amounts, THE Price Creep Detector SHALL produce no Price Change Record for those cycles.
4. FOR ALL generated recurring series with per-cycle amount variation at or below the 20% tolerance, THE Price Creep Detector SHALL emit a Price Change Record for every cycle pair whose rounded amounts differ, and no record for cycle pairs whose rounded amounts are equal (property-based test).
5. WHEN the Payment History rows are permuted, THE set of Price Change Records (previous amount, new amount, date, absolute difference, percentage) SHALL be identical, since analysis operates on the date-sorted history (order-invariance property).

### Requirement 43: Annualized Creep Impact

**User Story:** As a user, I want to know what a price increase costs me per year, so that I can judge whether the zombie got hungrier.

#### Acceptance Criteria

1. WHEN a Price Change Record describes an increase, THE Price Creep Detector SHALL compute the Annualized Creep Impact as the per-period delta multiplied by the periods per year of the Subscription's Payment Frequency (12 for monthly, 4 for quarterly, 1 for yearly), consistent with the Monthly/Annual Equivalent conversions of Requirements 12–16.
2. WHEN a Price Change Record describes a decrease, THE Price Creep Detector SHALL compute the corresponding annualized reduction using the same formula and SHALL display it as a saving, distinct from increases.
3. THE Price Creep Detector SHALL report each Subscription's net Annualized Creep Impact as the sum over its Price Change Records of the annualized effect of the latest sustained amount level versus the first observed amount level, applying Rounding once on the final result.
4. FOR ALL generated Payment Histories, THE Annualized Creep Impact of a single increase from amount A to amount B on a monthly Subscription SHALL equal (B − A) × 12 rounded half-up to cents, and analogously ×4 for quarterly and ×1 for yearly (property-based test).
5. WHEN an Annualized Creep Impact is displayed anywhere in the Poltergeist UI, THE Poltergeist UI SHALL attach the Estimate Label to it, since the figure is derived from observed history, not a confirmed future price.

### Requirement 44: Classifier Integration

**User Story:** As a user, I want price-increased subscriptions to be flagged by the classifier with the creep evidence visible, so that the Price Increased category is backed by real numbers.

#### Acceptance Criteria

1. WHEN the Price Creep Detector finds at least one increasing Price Change Record for a Subscription, THE Zombie Classifier SHALL treat that evidence as firing the Price Increased rule of Requirement 17, criterion 3.
2. WHEN the Price Increased rule fires, THE Classification Explanation SHALL include the triggering Price Change Records (previous amount, new amount, date) and the Annualized Creep Impact, per the transparency rules of Requirement 18.
3. WHEN a Subscription's Payment History shows only decreases or no Price Change Records, THE Zombie Classifier SHALL NOT fire the Price Increased rule.
4. FOR ALL identical Payment Histories, THE creep evidence supplied to the Zombie Classifier and the resulting (category, risk, confidence) triple SHALL be identical (determinism, consistent with Requirement 17, criterion 8).
5. THE Price Creep Detector SHALL pass its evidence to the Zombie Classifier as in-memory data within the detection pipeline, without any persistence of transaction amounts (Requirement 10, criterion 3).

### Requirement 45: Price Change History Display

**User Story:** As a user, I want a per-subscription price-change history, so that I can see what it was, what it became, and when.

#### Acceptance Criteria

1. WHEN a Subscription's detail view or Gravestone Card is displayed, THE Poltergeist UI SHALL render its Price Change History: a chronological list of Price Change Records showing, for each change, the previous amount, the new amount, the cycle date, the absolute difference, and the percentage change.
2. WHEN a Subscription has no Price Change Records, THE Poltergeist UI SHALL display a stable-amount indication instead of an empty list, in the ghost guide's voice.
3. THE Poltergeist UI SHALL visually distinguish increases from decreases (increases using the warning palette consistent with the Risk Level styling of Requirement 22) and SHALL render all currency and percentage values using the Rounding rules of Requirements 12–16.
4. WHEN the Price Change History is displayed alongside the Money Drain Calculator, THE Poltergeist UI SHALL show each Subscription's net Annualized Creep Impact with the Estimate Label, so creep figures are never confused with Actual Savings or confirmed costs.
5. FOR ALL Payment Histories, THE rendered Price Change History SHALL list every Price Change Record exactly once, sorted by cycle date ascending (completeness property).

### Requirement 46: Renewal Projections

**User Story:** As a user, I want upcoming renewal estimates with a sensible horizon, so that nothing renews without warning.

#### Acceptance Criteria

1. WHEN a Subscription is detected, THE Renewal Radar SHALL project its upcoming payment dates by extending the recurrence pattern of Requirement 7 (frequency interval plus average observed drift) across a Renewal Projection Horizon of the next 90 days from the current date.
2. WHEN a projected renewal date falls within the Lead Time (default 14 days, user-configurable) before that date, THE Renewal Radar SHALL raise a Radar Warning for the Subscription.
3. WHEN the user changes the Lead Time, THE Renewal Radar SHALL recompute all Radar Warnings within the same render pass, with no manual refresh, and the set of active warnings SHALL depend only on the final Lead Time value (idempotence).
4. WHEN a Subscription's recent Payment History shows a Price Change Record within the current frequency period, THE Renewal Radar SHALL attach an unusual-payment-change indicator to that Subscription's Radar Warning.
5. FOR ALL detected Subscriptions, every projected renewal date SHALL carry the Estimate Label and SHALL be presented as an estimate, never as a confirmed billing date (honesty constraint, Requirement 30 in spirit).
6. FOR ALL generated recurring series with drift within the tolerances of Requirement 3 and with gaps of one missing cycle, THE Renewal Radar SHALL still project renewal dates consistent with the detected frequency and observed drift, and the projections SHALL be deterministic for a given Payment History (property-based test).

### Requirement 47: Renewal Radar Dashboard

**User Story:** As a user, I want a dedicated radar dashboard, so that I can see all approaching renewals and price changes in one haunted control room.

#### Acceptance Criteria

1. WHEN the Renewal Radar is displayed, THE Poltergeist UI SHALL render a dashboard containing: active Radar Warnings (with warning indicators), one Radar Timeline per warned Subscription showing past charges and projected renewals, and filters for upcoming payments and price changes.
2. THE Renewal Radar's filters SHALL allow restricting the dashboard to Subscriptions with renewals within the horizon, Subscriptions with Price Change Records, or both, and FOR ALL filter settings the displayed set SHALL equal exactly the matching Subscriptions (completeness property).
3. THE Poltergeist UI SHALL render every Radar Timeline using only plain CSS and inline SVG; the app SHALL NOT add any chart or visualization library (steering constraint, consistent with Requirement 14, criterion 3).
4. WHEN the underlying detection state changes (new transactions parsed, Subscription exorcised, restored, or permanently removed), THE Renewal Radar SHALL recompute its warnings, timelines, and filters from the live state within the same render pass, with no stale values.
5. THE Renewal Radar SHALL persist no transaction data, projected dates, or price-change figures; only user preferences (the Lead Time and filter choice) may use the existing localStorage pattern, subject to the Storage Failure Fallback (Requirements 31 and 40).
6. WHEN the Renewal Radar is empty (no renewals within the horizon and no price changes), THE Poltergeist UI SHALL display a friendly empty-state message in the ghost guide's voice.

### Requirement 48: Price Creep and Renewal Radar Test Suite

**User Story:** As a developer, I want thorough unit and property-based tests for the creep and radar features, so that their math and honesty guarantees never regress.

#### Acceptance Criteria

1. WHEN the test suite runs, THE unit tests SHALL cover Price Change Record computation (absolute difference, percentage change, Rounding half-up ties) and Annualized Creep Impact for each Payment Frequency with exact expected cent values.
2. WHEN the test suite runs, THE property-based tests SHALL verify creep analysis on generated series with fluctuating amounts within the 20% tolerance: every amount-differing cycle pair yields exactly one correct record, and equal-amount pairs yield none.
3. WHEN the test suite runs, THE property-based tests SHALL verify renewal-window math: generated series with irregular billing intervals (drift within the tolerances of Requirement 3) and one-cycle gaps produce deterministic projections, and Radar Warnings fire exactly when a projected date is within the Lead Time.
4. WHEN the test suite runs, THE property-based tests SHALL verify Lead Time idempotence: for any sequence of Lead Time changes ending at the same value, the active Radar Warnings are identical.
5. WHEN the test suite runs, THE tests SHALL verify the Estimate Label invariant: every projected renewal date and every Annualized Creep Impact shown anywhere in the UI carries estimate wording, and no string presents a projected date as a confirmed billing date.
6. WHEN the test suite runs, THE property-based tests SHALL verify creep and radar order invariance: permuting the input transactions leaves Price Change Records, Annualized Creep Impact, projected dates, and Radar Warnings identical.
7. WHEN the test suite runs, THE tests SHALL verify that the Renewal Radar persists no transaction-derived data and recomputes from live state after detection changes (privacy and no-staleness).

## Traceability Additions for the Price Creep Detector and Renewal Radar (Requirements 42–48)

- The Price Creep Detector lives in a new pure module `src/lib/creep.ts` (Price Change Records, absolute/percentage deltas, Annualized Creep Impact), reusing the Rounding and conversion helpers of `src/lib/calc.ts` (Requirements 12–16); its output extends the `Subscription` shape in `src/state/types.ts` with `priceChanges` and `annualizedCreepImpact` fields, computed inside `SET_TRANSACTIONS` alongside detection, never persisted.
- The Zombie Classifier (`src/lib/classify.ts`, Requirements 17–23) consumes the creep evidence as an additional rule input for the Price Increased category, and the Classification Explanation includes the triggering records per Requirement 44.
- The Renewal Radar's projection logic lives in a new pure module `src/lib/radar.ts` (renewal windows, Lead Time, 90-day horizon) building on the next-payment-date logic of Requirement 7; the dashboard is a new component (e.g. `src/components/RenewalRadar.tsx`) with CSS/SVG timelines (no chart libraries, steering), fed from `src/state/AppContext.tsx` and recomputed on every detection change; only the Lead Time and filter preferences use the existing localStorage pattern with try/catch fallback.
- Price-change display targets `src/components/GravestoneCard.tsx` and the Subscription detail view (Requirement 33), showing the Price Change History and net Annualized Creep Impact with the Estimate Label; radar warnings link to the cancellation guidance of Requirement 34 for one-click action.
- Tests live in `tests/unit/creep.test.ts`, `tests/unit/radar.test.ts`, and `tests/properties/creep-radar.permutation.test.ts` (order invariance, tolerance-fluctuation coverage, renewal-window and Lead Time idempotence, estimate-label and no-persistence invariants), alongside the existing suites.
