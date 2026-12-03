# Design Document — Ghost Detective

## Overview

Ghost Detective adds a forensic investigation panel to Poltergeist. Clicking "Investigate" on any gravestone card opens a slide-in drawer (`GhostDetective.tsx`) that presents the raw evidence behind a detected subscription: the actual transaction rows, a visual date timeline, cycle-by-cycle interval and amount analysis, a 0–1 confidence score with explanation, plain-language classification reasoning, uncertainty signals, and a recommended next action with reasoning. The user can accept the recommendation (which may trigger an exorcise) or reject it and flag the detection as a false positive. False-positive ids persist in `localStorage` under a new key alongside the existing exorcised store.

### Key non-goals

- `detect.ts`, `csv.ts`, and `reducer.ts` are not modified.
- No new npm libraries. All new logic is plain TypeScript; all new UI is plain CSS.
- The confidence formula and recommendation rules are deterministic from data already present on the `Subscription` type — nothing fetched, nothing random.
- No backend; all state is in the browser.

### Design decisions and rationale

| Decision | Choice | Rationale |
|---|---|---|
| Panel state location | Local `useState` in `GravestoneList.tsx` | The open/close state of an investigation panel is ephemeral UI state, not app-domain state. Keeping it local avoids polluting the app reducer and makes testing straightforward. |
| investigate.ts as pure function | `investigateSubscription(sub: Subscription): InvestigationReport` | Pure functions are trivially property-testable, composable, and do not couple UI with computation. The same report object is passed as a prop to `GhostDetective`. |
| Confidence formula | Product of three normalized factors (cycle ratio, drift factor, amount factor) | Simple, monotone in each dimension, always in [0,1] by construction, and maps directly to the existing detection rules in `detect.ts`. |
| Recommendation thresholds | score ≥ 0.8 and 0 uncertainties → exorcise; score ≥ 0.5 and ≤ 1 uncertainty → keep; otherwise investigate-further | Generous but conservative: only recommends exorcise when evidence is strong and clean. |
| False positive storage | Separate key `poltergeist.falsepositives` | Keeps false-positive ids orthogonal to the exorcised snapshot; both are small string arrays. |
| Timeline rendering | Flexbox/CSS absolute positioning within a relative container | No canvas, no SVG library needed; proportional placement is a one-liner CSS calc. |
| ARIA | `role="dialog"`, `aria-modal="true"`, `aria-label` from subscription name | Meets basic accessibility requirements without a third-party focus-trap library; focus management handled by a `useEffect` that focuses the close button on open. |

## Architecture

### Module layout (additions only)

```
poltergeist/
  src/
    lib/
      investigate.ts           # pure: Subscription → InvestigationReport
    components/
      GhostDetective.tsx        # investigation panel (drawer)
      InvestigationTrigger.tsx  # "Investigate" button on each card
  tests/
    unit/
      investigate.test.ts       # example + edge-case tests for investigate.ts
    properties/
      investigate.properties.test.ts  # fast-check properties (P1–P6)
```

`GravestoneList.tsx` and `GravestoneCard.tsx` gain minimal additions: `GravestoneList` owns the `activeId: string | null` state and passes open/close callbacks down; `GravestoneCard` renders `InvestigationTrigger`.

### Data flow

```mermaid
flowchart LR
    A[User clicks Investigate] --> B[GravestoneList: setActiveId]
    B --> C[investigate.ts: investigateSubscription]
    C --> D[InvestigationReport]
    D --> E[GhostDetective renders report]
    E -->|Accept + exorcise| F[dispatch EXORCISE]
    E -->|Reject → confirm| G[saveFalsePositive to localStorage]
    G --> H[GravestoneList filters hidden ids]
```

## Components and Interfaces

### investigate.ts (`src/lib/investigate.ts`)

This is the only new pure-function module. It takes a `Subscription` (which already carries all transaction data) and returns an `InvestigationReport`. No imports from React, no side effects.

```ts
// src/lib/investigate.ts

import type { Subscription, Transaction } from '../state/types';
import { addMonths, daysBetween } from './dates';

export type CycleEvidence = {
  prev: Transaction;
  next: Transaction;
  expectedDateMs: number;   // addMonths(prev.date, 1)
  driftDays: number;        // daysBetween(next.date, expectedDateMs)
  amountChangePct: number;  // |next.amount - prev.amount| / |prev.amount| * 100
  driftPassed: boolean;     // driftDays <= 7
  amountPassed: boolean;    // amountChangePct <= 20
  borderline: boolean;      // any rule passed but was 4 <= driftDays <= 7 or 10 <= amountChangePct <= 20
};

export type AmountEntry = {
  transaction: Transaction;
  deviationFromMedian: number;      // transaction.amount - monthlyCost
  deviationPct: number;             // |deviation| / monthlyCost * 100
};

export type Recommendation = 'exorcise' | 'keep' | 'investigate-further';

export type InvestigationReport = {
  subscription: Subscription;
  cycles: CycleEvidence[];          // length = transactions.length - 1
  amounts: AmountEntry[];           // length = transactions.length
  confidenceScore: number;          // [0, 1]
  confidenceExplanation: string;
  classificationRules: string[];    // plain-language fired rules
  uncertainties: string[];          // plain-language uncertainty signals
  recommendation: Recommendation;
  recommendationReasoning: string;
};

export function investigateSubscription(sub: Subscription): InvestigationReport;
```

**Algorithm for `investigateSubscription`:**

1. **Cycle evidence**: iterate `sub.transactions` (already date-sorted) from index 1; for each pair compute `expectedDateMs`, `driftDays`, `amountChangePct`. Set `driftPassed = driftDays <= 7`, `amountPassed = amountChangePct <= 20`. Set `borderline = (driftPassed && driftDays >= 4) || (amountPassed && amountChangePct >= 10)`.

2. **Amount entries**: map each transaction to its deviation from `sub.monthlyCost`. Guard division by zero: if `sub.monthlyCost === 0`, `deviationPct = 0`.

3. **Confidence score**:
   - `cycleCount = cycles.length` (= `transactions.length - 1`)
   - `maxCycles = cycleCount + 1`
   - `meanDriftDays = average(cycles.map(c => c.driftDays))`
   - `meanAmountVariancePct = average(cycles.map(c => c.amountChangePct))`
   - `driftFactor = clamp(1 - meanDriftDays / 14, 0, 1)`
   - `amountFactor = clamp(1 - (meanAmountVariancePct / 100) / 0.4, 0, 1)`
   - `score = clamp((cycleCount / maxCycles) * driftFactor * amountFactor, 0, 1)`
   - Score is always in [0, 1] by construction due to clamping.

4. **Confidence explanation**: template string referencing `cycleCount`, `meanDriftDays` (rounded to 1 dp), and `meanAmountVariancePct` (rounded to 1 dp). Example: `"Found 5 monthly cycles. Charge dates averaged 2.3 days off the expected date. Amounts varied by an average of 1.2%. Overall confidence: 0.87."`.

5. **Classification rules** (plain language, always included when rule fired):
   - `"Appeared ${transactions.length} times — meets the minimum of 3."`
   - `"All charge dates landed within 7 days of the expected monthly date."` (if all driftPassed)
   - `"All charge amounts stayed within 20% of each other."` (if all amountPassed)

6. **Uncertainties** (each condition that applies):
   - `"Only ${n} occurrences — more data would increase certainty."` when `transactions.length < 5`
   - `"At least one charge was ${maxDrift} days off the expected date."` when any `driftDays > 4`
   - `"At least one charge was ${maxDevPct.toFixed(1)}% higher or lower than the typical amount."` when any `|deviationPct| > 10`

7. **Recommendation**:
   - `"exorcise"` if `score >= 0.8 && uncertainties.length === 0`
   - `"keep"` if `score >= 0.5 && uncertainties.length <= 1`
   - `"investigate-further"` otherwise

8. **Recommendation reasoning**: template string referencing score and uncertainty count. Example: `"Confidence is 0.87 with no warning signals — this looks like a real subscription worth cancelling."` or `"Confidence is 0.61 but 2 warning signals were found — keep an eye on it before acting."`.

### False Positive Store (`src/lib/falsepositives.ts`)

A small utility module (not `investigate.ts`) handles localStorage I/O for false positives:

```ts
export const FALSE_POSITIVE_STORAGE_KEY = 'poltergeist.falsepositives';

export function loadFalsePositives(): Set<string>;
export function saveFalsePositive(id: string): void;   // idempotent: does not duplicate
export function isFalsePositive(id: string): boolean;
```

`saveFalsePositive` loads the current array, adds the id only if absent, writes back. Best-effort: a localStorage error is swallowed and the app works in-memory only. This mirrors the pattern in `reducer.ts` (`saveExorcised`).

### GhostDetective.tsx (`src/components/GhostDetective.tsx`)

Props:
```ts
type GhostDetectiveProps = {
  report: InvestigationReport;
  onClose: () => void;
  onAccept: (recommendation: Recommendation) => void;
  onRejectAsFalsePositive: (id: string) => void;
};
```

Internal behaviour:
- On mount (or when `report` changes), focus the close button via `useRef` + `useEffect`.
- Keyboard handler on the drawer root: `Escape` calls `onClose`.
- Renders six sections in order:
  1. **Header** — subscription name, normalized key, close button (×), magnifying glass icon (CSS `::before` pseudo-element on the header).
  2. **Raw Evidence** — transaction count, date range, then a table/list of all transactions (date, description, amount).
  3. **Timeline** — `<div class="gd-timeline">` with one `.gd-node` per transaction, `left: calc(...)` from the proportional date position; connecting lines via `::after` pseudo-elements on each node except the last.
  4. **Interval & Amount Analysis** — cycle table (expected date, actual date, drift, pass/borderline/fail badge) + amount table (amount, deviation, percentage).
  5. **Confidence & Reasoning** — filled bar (`<div class="gd-confidence-bar" style="--score: 0.87;">`) with tier label; Confidence Explanation paragraph; classification rules list; uncertainties list (amber `.gd-uncertainty` class).
  6. **Recommendation** — banner (`.gd-rec-exorcise` / `.gd-rec-keep` / `.gd-rec-dig`) with label and reasoning; "Accept" and "Reject this conclusion" buttons.

ARIA: `role="dialog"`, `aria-modal="true"`, `aria-label={report.subscription.name + ' investigation'}`.

### InvestigationTrigger.tsx (`src/components/InvestigationTrigger.tsx`)

Props:
```ts
type InvestigationTriggerProps = {
  subscriptionId: string;
  onInvestigate: (id: string) => void;
  isActive: boolean;
};
```

Renders a `<button>` with class `gd-trigger` (and `gd-trigger--active` when `isActive`). Label: `🔍 Investigate`. No internal state.

### GravestoneList.tsx changes

Adds `const [activeId, setActiveId] = useState<string | null>(null)` and `const [falsePositiveIds, setFalsePositiveIds] = useState<Set<string>>(() => loadFalsePositives())`. Filters out subscriptions whose id is in `falsePositiveIds` before rendering cards. Passes `onInvestigate={setActiveId}` and `isActive={activeId === sub.id}` to each card. When `activeId` is non-null, calls `investigateSubscription` on the matching subscription and renders `<GhostDetective>`.

### GravestoneCard.tsx changes

Renders `<InvestigationTrigger>` inside the card footer alongside the existing Exorcise button. Gains an optional `isUnderInvestigation` boolean prop that applies a CSS class for the active-card highlight (Req 1.3).

## Data Models

```ts
// All new types live in src/lib/investigate.ts (not in types.ts — these
// are view-layer derived types, not app state types).

export type CycleEvidence = { ... };   // see above
export type AmountEntry = { ... };     // see above
export type Recommendation = 'exorcise' | 'keep' | 'investigate-further';
export type InvestigationReport = { ... };  // see above
```

No new fields are added to `AppState`, `Transaction`, or `Subscription`.

### localStorage schema extension

Existing key (unchanged):
```
poltergeist.exorcised  →  { ids: string[], soulsSaved: number }
```

New key (additive, never conflicts with the existing key):
```
poltergeist.falsepositives  →  string[]   (array of subscription ids)
```

## Styling

All new CSS goes in `src/styles/theme.css` under a `/* Ghost Detective */` section comment. No new files; no inline `style` attributes beyond the `--score` custom property on the confidence bar.

New class names (all prefixed `gd-`):

| Class | Purpose |
|---|---|
| `.gd-panel` | The drawer: `position: fixed; right: 0; top: 0; height: 100%; width: min(480px, 100%); background: var(--bg); border-left: 2px solid var(--crimson); transform: translateX(0); transition: transform 0.25s ease;` |
| `.gd-panel--closed` | `transform: translateX(100%)` |
| `.gd-trigger` | Investigate button on each card |
| `.gd-trigger--active` | Highlighted state: `border-color: var(--pumpkin)` |
| `.gd-timeline` | Relative container for timeline nodes |
| `.gd-node` | Absolute-positioned circle node with `::after` right-edge line |
| `.gd-confidence-bar` | `width: calc(var(--score) * 100%)` within a fixed-width track |
| `.gd-uncertainty` | Amber `color: #ffb300` |
| `.gd-rec-exorcise` | `color: var(--pumpkin)` banner |
| `.gd-rec-keep` | `color: var(--text)` banner |
| `.gd-rec-dig` | `color: #ffb300` banner |

The horror/detective theme is achieved through the existing `--bg` (deep purple), `--crimson`/`--blood` (red connecting lines on the timeline), and `--text-bone` (ghostly off-white). No new colour variables are introduced.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — a formal statement about what the system should do.*

The `investigate.ts` module is a pure function over the existing `Subscription` type. `falsepositives.ts` is a small I/O helper. Property-based testing (fast-check) is appropriate for `investigate.ts`; example-based tests cover UI interactions and localStorage I/O.

### Property 1: Confidence Score range invariant

For any `Subscription` produced by `detectSubscriptions`, `investigateSubscription(sub).confidenceScore` is in the closed interval [0.0, 1.0].

**Formula proof sketch:** `cycleCount / maxCycles` ∈ (0, 1) for any non-empty cycle list; `driftFactor` and `amountFactor` are clamped to [0, 1]; the product of three values in [0, 1] is in [0, 1].

**Validates: Requirements 6.4, 10.1**

### Property 2: Recommendation exhaustion and consistency

For any `Subscription`, `investigateSubscription(sub).recommendation` is one of `"exorcise"`, `"keep"`, or `"investigate-further"`. Additionally, whenever `confidenceScore >= 0.8` and `uncertainties.length === 0`, the recommendation is `"exorcise"`. Whenever `confidenceScore >= 0.5` and `uncertainties.length <= 1`, the recommendation is `"keep"` or `"exorcise"`.

**Validates: Requirements 8.1, 10.2, 10.4**

### Property 3: Order invariance

For any `Subscription` `s` and any permutation `s'` of `s.transactions`, `investigateSubscription({...s, transactions: sortedCopy(s')})` produces the same `confidenceScore`, `recommendation`, `cycles`, and `amounts` as `investigateSubscription(s)`. (The function internally re-sorts by date, so order does not matter.)

**Validates: Requirements 10.3**

### Property 4: Cycle count accuracy

For any `Subscription` with `n` transactions, `investigateSubscription(sub).cycles.length === n - 1` and `investigateSubscription(sub).amounts.length === n`.

**Validates: Requirements 5.1, 5.2, 3.3**

### Property 5: Drift and amount values match date arithmetic

For every `CycleEvidence` entry in the report, `expectedDateMs === addMonths(prev.date, 1)` and `driftDays === daysBetween(next.date, expectedDateMs)`. Amount change percentage equals `Math.abs(next.amount - prev.amount) / Math.abs(prev.amount) * 100` (guarded for zero denom).

**Validates: Requirements 5.1, 5.4**

### Property 6: False positive idempotence

For any sequence of calls to `saveFalsePositive(id)` where `id` appears one or more times, the resulting stored array contains `id` exactly once. For any two distinct ids `a` and `b`, flagging `a` does not remove or modify the entry for `b`.

**Validates: Requirements 9.5, 10.5**

### Property 7: Uncertainty conditions fire correctly

For a generated `Subscription` where exactly one uncertainty condition is true (e.g., fewer than 5 transactions but clean drift and amounts), the uncertainties list has exactly one entry that textually references the triggering condition. For a perfectly clean subscription (≥ 5 transactions, all drift ≤ 4 days, all amount deviation ≤ 10%), uncertainties is an empty array.

**Validates: Requirements 7.2, 7.3**

### Property 8: Confidence explanation completeness

For any `Subscription`, the `confidenceExplanation` string is non-empty and contains the string representation of `cycleCount`, a numeric drift value, a numeric amount variance value, and the rounded confidence score.

**Validates: Requirements 6.2**

## Error Handling

| Case | Behavior |
|---|---|
| `localStorage` unavailable when saving false positive | `saveFalsePositive` swallows the error; flag lives in `GravestoneList` component state for the session only |
| `localStorage` unavailable on load | `loadFalsePositives` returns an empty `Set`; no cards are hidden, app works normally |
| `Subscription.transactions` is empty or length 1 | `investigateSubscription` guards against this: `cycles` is `[]`, `confidenceScore` is 0, recommendation is `"investigate-further"` with appropriate reasoning |
| `sub.monthlyCost === 0` | `amountFactor` formula guards against division by zero by returning `deviationPct = 0` |
| Panel opened while another is open | `setActiveId(newId)` replaces the previous id; a single `GhostDetective` instance is rendered with the new report |

## Testing Strategy

### Unit / example tests (`tests/unit/investigate.test.ts`)

- Perfect subscription (5 charges, drift 0–3 days, amount identical): expect `confidenceScore >= 0.8`, `uncertainties.length === 0`, `recommendation === "exorcise"`.
- Low-confidence subscription (3 charges, drift 6–7 days, amounts vary ~18%): expect score < 0.8, at least 2 uncertainties, recommendation `"keep"` or `"investigate-further"`.
- Exactly 3 transactions (minimum): `cycles.length === 2`, `amounts.length === 3`.
- Zero drift subscription: `driftFactor === 1`, score approaches upper bound.
- `saveFalsePositive` / `loadFalsePositives` round-trip: save two ids, load, both present. Save same id twice, load, appears once.

### Property-based tests (`tests/properties/investigate.properties.test.ts`)

Each test tagged `// Feature: ghost-detective, Property N: <text>` with `{ numRuns: 100 }`.

- **P1** — Score range invariant (fast-check `fc.subscription()` → score in [0, 1]).
- **P2** — Recommendation exhaustion and threshold consistency.
- **P3** — Order invariance (permute `sub.transactions`, same report).
- **P4** — Cycle count accuracy (count matches `n-1` / `n`).
- **P5** — Drift and amount values match date arithmetic (structural check on each cycle entry).
- **P6** — False positive idempotence (repeated-flag sequences, check stored array).
- **P7** — Uncertainty condition triggers (generated subscriptions with known conditions).
- **P8** — Confidence explanation completeness (string contains expected numeric substrings).

### Generator additions

Extend `tests/properties/generators.ts` with:
- `fc.subscription()` — builds a `Subscription` from an `fc.monthlySeries()` (already defined for detect tests) with stable amounts ± ≤ 20%, fills `steps: []`.
- `fc.permutedSubscription()` — takes a generated subscription and returns `{...sub, transactions: shuffle(sub.transactions)}`.
- `fc.falsePositiveIds()` — `fc.array(fc.string({ minLength: 1 }), { minLength: 0, maxLength: 10 })` with optional duplicates for idempotence testing.

### Component tests (`tests/unit/upload.test.tsx` pattern)

Add to `tests/unit/` a `ghostdetective.test.tsx`:
- Render `GhostDetective` with a minimal `InvestigationReport` (mocked); assert section headings present, close button focusable, Escape key calls `onClose`, Accept button calls `onAccept`.
- Render `GravestoneList` with two subscriptions; click first "Investigate" button; assert drawer renders for that subscription; click second "Investigate"; assert drawer content updates.
- Click "Reject this conclusion"; assert confirmation prompt appears; confirm; assert `onRejectAsFalsePositive` called with correct id.

### Commands

- `npx vitest --run` (single execution, consistent with existing project convention).
