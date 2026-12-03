# Implementation Plan: Ghost Detective

## Overview

Add a forensic investigation panel to the existing Poltergeist app. The panel opens from each gravestone card, shows the raw evidence behind a detected subscription, and gives the user a confidence score, plain-language reasoning, and a recommendation. Implementation proceeds in dependency order: the pure `investigate.ts` computation layer first, then the false-positive store, then the UI components, then CSS, then property tests. No existing files in `src/lib/detect.ts`, `src/lib/csv.ts`, or `src/state/reducer.ts` are modified.

## Tasks

- [ ] 1. Add InvestigationReport types to investigate.ts
  - [ ] 1.1 Create `src/lib/investigate.ts` with exported types
    - Define `CycleEvidence`, `AmountEntry`, `Recommendation`, and `InvestigationReport` types exactly as specified in `design.md` "investigate.ts API"
    - Export a stub `investigateSubscription(sub: Subscription): InvestigationReport` that throws `"not implemented"` — lets downstream tests fail fast
    - _Requirements: 5.4, 6.1_
  - [ ] 1.2 Add `src/lib/falsepositives.ts` with localStorage helpers
    - Implement `loadFalsePositives(): Set<string>`, `saveFalsePositive(id: string): void` (idempotent; swallows localStorage errors), and `isFalsePositive(id: string): boolean`
    - Use key `poltergeist.falsepositives` storing a JSON `string[]`
    - _Requirements: 9.2, 9.5_

- [ ] 2. Implement investigateSubscription pure function
  - [ ] 2.1 Build cycle evidence computation
    - Iterate `sub.transactions` (sort a copy by date ascending, never mutate); for each consecutive pair compute `expectedDateMs = addMonths(prev.date, 1)`, `driftDays = daysBetween(next.date, expectedDateMs)`, `amountChangePct`; set `driftPassed`, `amountPassed`, `borderline` flags
    - Guard division by zero in amount change: when `prev.amount === 0` use absolute difference
    - _Requirements: 5.1, 5.3_
  - [ ] 2.2 Build amount entries
    - Map each transaction to `{ transaction, deviationFromMedian, deviationPct }` using `sub.monthlyCost` as median; guard `monthlyCost === 0` by returning `deviationPct = 0`
    - _Requirements: 5.2_
  - [ ] 2.3 Compute confidence score
    - Implement the formula: `cycleCount / maxCycles * driftFactor * amountFactor` where `maxCycles = cycleCount + 1`, `driftFactor = clamp(1 - meanDriftDays / 14, 0, 1)`, `amountFactor = clamp(1 - (meanAmountVariancePct / 100) / 0.4, 0, 1)`
    - Return 0 when `cycles` is empty (edge case: fewer than 2 transactions)
    - _Requirements: 6.1, 6.4_
  - [ ] 2.4 Build confidence explanation, classification rules, and uncertainties
    - Explanation: template string with cycle count, mean drift (1 dp), mean amount variance (1 dp), score (2 dp)
    - Rules: list of plain-language strings for each fired rule (count ≥ 3, all drift ≤ 7, all amount ≤ 20%)
    - Uncertainties: add one entry per triggered condition (count < 5, any drift > 4 days, any deviation > 10%)
    - _Requirements: 6.2, 7.1, 7.2, 7.3_
  - [ ] 2.5 Derive recommendation and reasoning
    - `"exorcise"` when score ≥ 0.8 and uncertainties empty; `"keep"` when score ≥ 0.5 and ≤ 1 uncertainty; `"investigate-further"` otherwise
    - Reasoning string must reference the score and uncertainty count in plain language
    - _Requirements: 8.1, 8.2_

- [ ] 3. Unit tests for investigate.ts
  - [ ]* 3.1 Write example-based unit tests in `tests/unit/investigate.test.ts`
    - Perfect subscription (5 charges, drift 0–3 days, identical amounts): assert `confidenceScore >= 0.8`, `uncertainties.length === 0`, `recommendation === "exorcise"`
    - Low-confidence subscription (3 charges, drift 6–7 days, amounts vary ~18%): assert score < 0.8, at least 2 uncertainties, recommendation is `"keep"` or `"investigate-further"`
    - Exactly 3 transactions (minimum): assert `cycles.length === 2`, `amounts.length === 3`
    - Zero-drift subscription: assert `driftFactor === 1` by checking score approaches upper bound
    - Edge case — 0 or 1 transactions: assert `confidenceScore === 0`, `recommendation === "investigate-further"`
    - `saveFalsePositive` / `loadFalsePositives` round-trip: save two ids, load, both present; save same id twice, load, appears once
    - _Requirements: 5.1, 5.2, 6.1, 6.2, 7.1, 7.2, 8.1, 9.5_
  - [ ]* 3.2 Write property-based tests in `tests/properties/investigate.properties.test.ts`
    - Add `fc.subscription()` and `fc.permutedSubscription()` generators to `tests/properties/generators.ts`
    - **P1: Score range invariant — Validates: Requirements 6.4, 10.1**: for any generated `Subscription`, score ∈ [0, 1]
    - **P2: Recommendation exhaustion and consistency — Validates: Requirements 8.1, 10.2, 10.4**: recommendation is always one of the three values; score ≥ 0.8 + 0 uncertainties → "exorcise"
    - **P3: Order invariance — Validates: Requirements 10.3**: permuted transactions → same score, recommendation, cycle count
    - **P4: Cycle count accuracy — Validates: Requirements 5.1, 5.2, 3.3**: `cycles.length === n - 1`, `amounts.length === n`
    - **P5: Drift and amount values match date arithmetic — Validates: Requirements 5.1, 5.4**: each cycle entry's `expectedDateMs` and `driftDays` match `addMonths`/`daysBetween` output
    - **P6: False positive idempotence — Validates: Requirements 9.5, 10.5**: repeated `saveFalsePositive(id)` → id appears once; flagging id `a` does not affect id `b`
    - **P7: Uncertainty conditions fire correctly — Validates: Requirements 7.2, 7.3**: single-condition subscriptions produce exactly one uncertainty; clean subscription produces zero
    - **P8: Confidence explanation completeness — Validates: Requirements 6.2**: explanation non-empty and contains cycle count, drift value, variance value, score
    - Each test tagged `// Feature: ghost-detective, Property N: <description>` with `{ numRuns: 100 }`
    - _Requirements: 10.1, 10.2, 10.3, 10.4, 10.5_

- [ ] 4. InvestigationTrigger component
  - [ ] 4.1 Create `src/components/InvestigationTrigger.tsx`
    - Props: `{ subscriptionId: string; onInvestigate: (id: string) => void; isActive: boolean }`
    - Renders `<button class="gd-trigger">🔍 Investigate</button>`; adds `gd-trigger--active` class when `isActive`
    - No internal state; pure presentation component
    - _Requirements: 1.1, 1.3_
  - [ ] 4.2 Add InvestigationTrigger to GravestoneCard.tsx
    - Import and render `<InvestigationTrigger>` in the card footer alongside the existing Exorcise button
    - Add optional `isUnderInvestigation?: boolean` prop to `GravestoneCard`; apply a CSS class (e.g., `gravestone--active`) when true
    - _Requirements: 1.1, 1.2, 1.3_

- [ ] 5. GravestoneList state changes
  - [ ] 5.1 Add investigation and false-positive state to GravestoneList.tsx
    - Add `const [activeId, setActiveId] = useState<string | null>(null)`
    - Add `const [falsePositiveIds, setFalsePositiveIds] = useState<Set<string>>(() => loadFalsePositives())`
    - Filter out subscriptions whose id is in `falsePositiveIds` before mapping to cards
    - Pass `onInvestigate={setActiveId}` and `isActive={activeId === sub.id}` to each card
    - _Requirements: 1.2, 9.3_
  - [ ] 5.2 Wire GhostDetective rendering in GravestoneList.tsx
    - When `activeId` is non-null: call `investigateSubscription` on the matching subscription, render `<GhostDetective report={report} onClose={...} onAccept={...} onRejectAsFalsePositive={...} />`
    - `onAccept`: if recommendation is `"exorcise"`, dispatch `EXORCISE` action then close panel; otherwise just close
    - `onRejectAsFalsePositive`: call `saveFalsePositive(id)`, add id to `falsePositiveIds` state, close panel, dispatch Ghost Guide message
    - _Requirements: 8.5, 8.6, 9.1, 9.3, 9.4_

- [ ] 6. GhostDetective panel component
  - [ ] 6.1 Create `src/components/GhostDetective.tsx` — structure
    - Props: `{ report: InvestigationReport; onClose: () => void; onAccept: (rec: Recommendation) => void; onRejectAsFalsePositive: (id: string) => void }`
    - ARIA: `role="dialog"`, `aria-modal="true"`, `aria-label={report.subscription.name + ' investigation'}`
    - On mount, focus the close button via `useRef` + `useEffect`; `Escape` key calls `onClose`
    - Render six sections: Header, Raw Evidence, Timeline, Interval & Amount Analysis, Confidence & Reasoning, Recommendation
    - _Requirements: 2.1, 2.2, 2.4_
  - [ ] 6.2 Implement Raw Evidence section
    - Display subscription name, normalized key, transaction count, date range
    - List all transactions in chronological order (date, description, amount)
    - _Requirements: 3.1, 3.2, 3.3, 3.4_
  - [ ] 6.3 Implement visual Timeline section
    - `<div class="gd-timeline">` with one `.gd-node` per transaction
    - Position each node with `left: calc(...)` using the proportional date offset: `(t.date - first.date) / (last.date - first.date) * 100%`; use `left: 0` when all dates equal (single-point guard)
    - Connecting lines via CSS `::after` pseudo-elements on each node except the last; use `var(--crimson)` or `var(--blood)` for line colour
    - Each node has a `title` attribute for the hover tooltip (date + amount); keyboard-focusable via `tabIndex={0}`
    - _Requirements: 4.1, 4.2, 4.3, 4.4_
  - [ ] 6.4 Implement Interval & Amount Analysis section
    - Cycle table: columns — expected date, actual date, drift (days), status badge ("clean" / "borderline")
    - Amount table: columns — date, amount, deviation from median, deviation %
    - _Requirements: 5.1, 5.2, 5.3_
  - [ ] 6.5 Implement Confidence & Reasoning section
    - Confidence bar: `<div class="gd-confidence-bar" style={{"--score": report.confidenceScore} as CSSProperties}>` inside a fixed-width track
    - Tier label: "Strong evidence" (≥ 0.8), "Moderate evidence" (≥ 0.5), "Weak evidence" (< 0.5)
    - Confidence explanation paragraph
    - Classification rules list; uncertainties list with `.gd-uncertainty` class
    - _Requirements: 6.3, 7.1, 7.2, 7.4_
  - [ ] 6.6 Implement Recommendation section
    - Banner with class `gd-rec-exorcise` / `gd-rec-keep` / `gd-rec-dig` based on recommendation value
    - Display recommendation label ("Exorcise it" / "Keep watching" / "Dig deeper") and reasoning paragraph
    - "Accept" button calls `onAccept(report.recommendation)`; "Reject this conclusion" shows an inline confirmation prompt before calling `onRejectAsFalsePositive`
    - _Requirements: 8.3, 8.4, 8.5, 8.6, 9.1_

- [ ] 7. Ghost Detective CSS
  - [ ] 7.1 Add `/* Ghost Detective */` section to `src/styles/theme.css`
    - `.gd-panel`: fixed drawer, right-anchored, `width: min(480px, 100%)`, `transform: translateX(0)`, `transition: transform 0.25s ease`, `border-left: 2px solid var(--crimson)`; use `--bg` background
    - `.gd-panel--closed`: `transform: translateX(100%)`
    - `.gd-trigger`, `.gd-trigger--active`, `.gd-timeline`, `.gd-node` (with `::after` connecting line), `.gd-confidence-bar` (using `--score` custom property), `.gd-uncertainty`, `.gd-rec-exorcise`, `.gd-rec-keep`, `.gd-rec-dig`, `.gravestone--active` classes
    - No new colour variables — use only the existing palette (`--bg`, `--text`, `--pumpkin`, `--toxic`, `--stone`, `--crimson`, `--blood`, `--text-bone`)
    - _Requirements: 2.3, 4.4_

- [ ] 8. Component tests
  - [ ]* 8.1 Add `tests/unit/ghostdetective.test.tsx`
    - Render `GhostDetective` with a minimal `InvestigationReport` fixture (perfect subscription); assert all six section headings are present
    - Assert close button is focused on mount
    - Simulate Escape key; assert `onClose` called
    - Simulate Accept button click; assert `onAccept` called with the correct recommendation
    - Simulate "Reject this conclusion"; assert confirmation prompt appears; confirm; assert `onRejectAsFalsePositive` called with the subscription id
    - _Requirements: 2.2, 8.4, 8.5, 8.6, 9.1_
  - [ ]* 8.2 Add integration test for open/close and false-positive flow in `tests/unit/ghostdetective.test.tsx`
    - Render `GravestoneList` with two subscriptions from the existing sample data; click first "Investigate"; assert `GhostDetective` renders with correct subscription name; click second "Investigate"; assert content updates; click close; assert drawer is gone
    - Simulate reject + confirm on one subscription; assert it no longer appears in the card list
    - _Requirements: 1.2, 1.4, 9.3, 9.4_

- [ ] 9. Checkpoint — verify full test suite passes
  - Run `npx vitest --run` and confirm all tests pass, including:
    - All pre-existing tests in `tests/unit/` and `tests/properties/` (no regressions)
    - New unit tests: `tests/unit/investigate.test.ts`, `tests/unit/ghostdetective.test.tsx`
    - New property tests: `tests/properties/investigate.properties.test.ts`
  - Confirm TypeScript compiles without errors (`npx tsc --noEmit`)
  - _Requirements: 10.1–10.5 (all property tests green)_

- [ ] 10. Ghost Guide message wiring
  - [ ] 10.1 Add Ghost Detective messages to `src/lib/messages.ts`
    - `investigation_opened`: cheeky message when the panel opens (e.g., "Time to interrogate this ghost. Let's see the evidence.")
    - `false_positive_flagged`: confirmation message after user rejects (e.g., "Noted! That ghost has been dismissed from the case.")
    - `investigation_accepted_exorcise`: message when user accepts the exorcise recommendation
    - _Requirements: 9.4_
  - [ ] 10.2 Dispatch Ghost Guide messages from GravestoneList on investigation events
    - On `setActiveId` (panel opens): dispatch `SET_GUIDE_MESSAGE` with `investigation_opened` message
    - On `onRejectAsFalsePositive`: dispatch `SET_GUIDE_MESSAGE` with `false_positive_flagged` message
    - On `onAccept` with exorcise recommendation: dispatch `SET_GUIDE_MESSAGE` with `investigation_accepted_exorcise` message
    - _Requirements: 9.4_

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2"] },
    { "id": 1, "tasks": ["2.1", "2.2"] },
    { "id": 2, "tasks": ["2.3"] },
    { "id": 3, "tasks": ["2.4", "2.5"] },
    { "id": 4, "tasks": ["3.1", "3.2"] },
    { "id": 5, "tasks": ["4.1"] },
    { "id": 6, "tasks": ["4.2"] },
    { "id": 7, "tasks": ["5.1"] },
    { "id": 8, "tasks": ["5.2"] },
    { "id": 9, "tasks": ["6.1"] },
    { "id": 10, "tasks": ["6.2", "6.3", "6.4", "6.5", "6.6"] },
    { "id": 11, "tasks": ["7.1"] },
    { "id": 12, "tasks": ["8.1", "8.2"] },
    { "id": 13, "tasks": ["9"] },
    { "id": 14, "tasks": ["10.1", "10.2"] }
  ]
}
```

Tasks 3 and 8 are marked optional (`*`) — they contain test sub-tasks that extend coverage but are not required for the feature to function. Task 9 (checkpoint) depends on all prior tasks being complete.

## Notes

- Do not modify `src/lib/detect.ts`, `src/lib/csv.ts`, or `src/state/reducer.ts`.
- All new styles go in the `/* Ghost Detective */` section of `src/styles/theme.css`; no new CSS files.
- The `investigate.ts` module must import only from `../state/types`, `./dates`, and standard TypeScript — no React imports, no side effects.
- Property tests reuse the existing `fc.monthlySeries()` generator from `tests/properties/generators.ts`; extend it with `fc.subscription()` and `fc.permutedSubscription()` for Ghost Detective tests.
- Run `npx vitest --run` (not watch mode) to verify the full suite.
