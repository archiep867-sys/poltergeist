# Implementation Plan: Poltergeist (Subscription Graveyard)

## Overview

Build the browser-only React + Vite app from an empty workspace: scaffold the project, implement the pure pipeline (CSV parse/serialize, normalization, recurrence detection, cancellation content, sample data), the state reducer with idempotent exorcise, the themed gravestone UI with ghost guide narration, and the fast-check property-based test suite covering correctness properties P1–P10. All logic stays in pure, testable modules; UI components only wire the pipeline to the screen. Implementation language: TypeScript (per the design document's concrete TypeScript interfaces).

## Tasks

- [x] 1. Scaffold React + Vite project with TypeScript, Vitest, and fast-check
  - Run `npm create vite@latest . -- --template react-ts` in the workspace root (or scaffold equivalent `package.json`, `tsconfig.json`, `vite.config.ts` manually)
  - Install runtime deps `papaparse` and `@types/papaparse`; dev deps `vitest`, `fast-check`, `@testing-library/react`, `@testing-library/jest-dom`, `jsdom`
  - Configure Vitest with `jsdom` environment and `*.test.ts(x)` include patterns
  - Create directory structure: `src/state`, `src/lib`, `src/components`, `src/styles`, `tests/properties`, `tests/unit`, `tests/fixtures`
  - Add `npx vitest --run` as the single-execution test command; add a `test` script
  - _Requirements: 8.1 (browser-only baseline), 9.x (test infrastructure)_

- [x] 2. Core types and date utilities
  - [x] 2.1 Define core types in `src/state/types.ts`
    - `Transaction` (date as UTC epoch ms, raw description, amount), `Subscription` (id, name, monthlyCost, durationMonths, transactions, steps), `ParseResult` discriminated union, `AppState`, and action types
    - _Requirements: 2.6, 5.1_
  - [x] 2.2 Implement `src/lib/dates.ts`
    - `addMonths(dateMs, n)` month arithmetic, `daysBetween(a, b)`, and a `round(dateMs)` helper; all pure functions
    - _Requirements: 2.2, 2.6_

- [x] 3. CSV parsing and serialization
  - [x] 3.1 Implement `parseCsv` in `src/lib/csv.ts`
    - Wrap papaparse with `header: true`, `skipEmptyLines: true`; validate header contains `date`, `description`, `amount` case-insensitively; return funny error for invalid CSV or missing columns ("That file wasn't a spreadsheet, it was a ghost. Try a CSV.")
    - Parse dates accepting `YYYY-MM-DD`, `MM/DD/YYYY`, `DD-MM-YYYY` (ISO first); strip currency symbols from amounts; count and drop malformed rows in `skipped`; reject zero-data-row input via the error branch
    - _Requirements: 1.1, 1.2, 1.3, 1.4_
  - [x] 3.2 Implement `toCsv` serializer
    - Emit canonical `date,description,amount` rows, dates as `YYYY-MM-DD`, amounts as plain decimals; used by the round-trip property
    - _Requirements: 1.5_
  - [ ]* 3.3 Write property tests for CSV round-trip (P1), skip accounting (P2), and invalid-header rejection (P3)
    - `tests/properties/csv.roundtrip.test.ts`: for any generated valid Transactions, `parseCsv(toCsv(ts))` yields an equivalent list
    - `tests/properties/csv.skips.test.ts`: H well-formed + M malformed rows → H transactions, `skipped == M`; any bad header → `{ ok: false }`
    - Build `fc.transaction()`, `fc.csvText()` generators (CRLF/quoted variants, permutations via `fc.shuffle`)
    - **Property 1: CSV round-trip — Validates: Requirements 1.5, 1.2, 9.3**
    - **Property 2: Parse skip accounting — Validates: Requirements 1.4, 1.2**
    - **Property 3: Invalid content rejected — Validates: Requirements 1.3, 6.3**

- [x] 4. Description normalization
  - [x] 4.1 Implement `normalizeDescription` in `src/lib/normalize.ts`
    - Trim, lowercase, collapse whitespace, strip 4+ digit reference runs, trailing dates, `xx####` card fragments, and suffixes like `recurring`, `autopay`, `ach`; pure and deterministic
    - _Requirements: 2.1, 3.2_

- [x] 5. Recurrence detection
  - [x] 5.1 Implement `detectSubscriptions` in `src/lib/detect.ts`
    - Sort a copy by date (never mutate input); group by normalized description; discard groups with < 3 transactions; for each consecutive pair compute `driftDays` from `addMonths(prev, 1)` and `amountChange`; a cycle is valid iff `driftDays <= 7` and `amountChange <= 0.20`; qualify only groups where every consecutive pair is valid
    - Emit `Subscription` with `monthlyCost = median(amounts)`, `durationMonths = round((last - first) / 30.44 days)`, `id` = normalized description, `name` = most common raw description title-cased; return list sorted by monthly cost descending (ties by id)
    - _Requirements: 2.1, 2.2, 2.4, 2.5, 2.6, 3.3_
  - [x]* 5.2 Write property tests for permutation invariance (P4), detection characterization (P5), detected-fields (P6), and grouped-≤-total (P10)
    - `tests/properties/detect.permutation.test.ts`: any row permutation → identical subscription set (ids, costs, durations)
    - `tests/properties/detect.characterization.test.ts`: build `fc.monthlySeries()` (valid: ≥ 3 charges, drift 0–7 days, ≤ 20% amount change → detected) plus invalid variants (drift 8–30 days, one > 20% jump, length 1–2 → never detected); embed in `fc.noise()`; assert detected `monthlyCost` equals median and duration matches span; assert grouped transactions ⊆ input
    - **Property 4: Permutation invariance — Validates: Requirements 1.6, 2.3, 9.1**
    - **Property 5: Detection characterization — Validates: Requirements 2.1, 2.2, 2.4, 2.5, 2.7, 9.2**
    - **Property 6: Detected subscription fields — Validates: Requirements 2.6**
    - **Property 10: Grouped ≤ total (metamorphic) — Validates: Requirements 9.5**

- [x] 6. Cancellation content
  - [x] 6.1 Implement `src/lib/cancel.ts`
    - `KNOWN_SERVICES` record of the top 20 services (Netflix, Spotify, Adobe, Amazon Prime, YouTube Premium, iCloud, Dropbox, Google One, Hulu, Disney+, HBO Max, Audible, Xbox Game Pass, PlayStation Plus, Nintendo Switch Online, NordVPN, HelloFresh, Blue Apron, Dollar Shave Club, Peloton) with substring match on normalized name; generic steps otherwise
    - `cancellationMessage(sub)` template always containing the subscription name and monthly cost
    - _Requirements: 4.1, 4.2, 4.3_
  - [ ]* 6.2 Write property test for cancellation content (P7)
    - `tests/properties/cancel.content.test.ts`: message contains name and cost; known names → known steps, unknown → generic steps
    - **Property 7: Cancellation content — Validates: Requirements 4.2, 4.3**

- [x] 7. State reducer with idempotent exorcise
  - [x] 7.1 Implement `src/state/reducer.ts` and `src/state/AppContext.tsx`
    - `AppState` with transactions, subscriptions, exorcised map, soulsSaved, guideMessage, error; actions `SET_TRANSACTIONS` (recompute via `detectSubscriptions`), `EXORCISE { id }` (no-op if already exorcised; else set flag and add monthlyCost to soulsSaved), `SET_GUIDE_MESSAGE`, `SET_ERROR`
    - Mirror exorcise state to `localStorage` key `poltergeist.exorcised` (`{ids, soulsSaved}`) in try/catch; restore on load, re-deriving costs from detected subscriptions
    - Context provider + `useApp()` hook in `AppContext.tsx`
    - _Requirements: 5.1, 5.3, 6.2_
  - [ ]* 7.2 Write property tests for exorcise idempotence (P9) and sort selector (P8)
    - `tests/properties/state.exorcise.test.ts`: any AppState, any subscription, repeated `EXORCISE` → soulsSaved increases exactly once by monthlyCost; other subscriptions untouched
    - `tests/properties/ui.sort.test.ts`: sort selector returns monthly-cost-descending order with id tiebreak
    - **Property 9: Exorcise idempotence and accounting — Validates: Requirements 5.1, 5.3, 9.4**
    - **Property 8: Gravestone sort order — Validates: Requirements 3.3**

- [x] 8. Checkpoint - Pure pipeline complete
  - Ensure all tests pass, ask the user if questions arise.

- [x] 9. Sample CSV
  - [x] 9.1 Implement `SAMPLE_CSV` in `src/lib/sample.ts`
    - Fixed-literal CSV spanning ≥ 9 months: Netflix ($15.99, drift 0–6, 9 charges), Spotify ($9.99, drift 0–5, 8 charges), Adobe Creative Cloud ($54.99, drift 1–7, 7 charges), Ghostly Gym (2 occurrences — must not be detected), 6 non-recurring noise rows, Flaky Widgets (5 charges with one $20 → $29 jump — must not be detected)
    - _Requirements: 7.2_
  - [x] 9.2 Write fixture smoke test for the sample CSV
    - `tests/fixtures/sample.test.ts`: parses with `skipped == 0`, spans ≥ 6 months, ≥ 3 recurring series, ≥ 2 noise transactions, detection yields exactly 3 subscriptions
    - _Requirements: 7.2, 7.3_

- [x] 10. Ghost guide messages
  - [x] 10.1 Implement `src/lib/messages.ts`
    - Message map keyed by event: welcome, uploaded, detected N, exorcised, copied, skipped rows, invalid file, no subscriptions; every entry non-empty, cheeky, and non-shaming
    - _Requirements: 6.1, 6.2, 6.3, 6.4_
  - [ ]* 10.2 Write unit test for messages
    - `tests/unit/messages.test.ts`: every message non-empty, all expected keys exist
    - _Requirements: 6.4_

- [x] 11. Theme and app shell
  - [x] 11.1 Create `src/styles/theme.css`, `index.html`, `src/main.tsx`, `src/App.tsx`
    - CSS custom properties: `--bg: #1a0f2e`, `--text: #f5f0fa`, `--pumpkin: #ff8c1a`, `--toxic: #7CFC00`, `--stone: #3d3d47`; single stylesheet, no framework; `float` keyframe for the ghost; CSP meta tag with `connect-src 'self'` in `index.html` (Req 8 network lockdown)
    - `App.tsx` wires the Context provider, upload panel, sample button, counter, list, and ghost guide
    - _Requirements: 3.1, 5.4, 8.1, 8.2_

- [x] 12. UI components
  - [x] 12.1 Implement `UploadPanel` and `SampleDataButton`
    - Drag-and-drop zone + file input; `file.text()` → `parseCsv` → dispatch; on error show message and reset the input; sample button runs the same pipeline with `SAMPLE_CSV`
    - _Requirements: 1.1, 1.3, 7.1_
  - [x] 12.2 Implement `GravestoneList`, `GravestoneCard`, `SoulsSavedCounter`, `GhostGuide`
    - Gravestone-shaped cards (rounded top, `::before` cross): name, monthly cost in pumpkin-orange, duration in months, cancel-steps `<ol>`, copy button (`navigator.clipboard` with textarea fallback, ghost confirmation); exorcised cards get toxic-green border and "exorcised" label with the Exorcise button hidden; counter in pumpkin-orange always beside the list; ghost guide as a fixed speech bubble swapping messages with a fade
    - _Requirements: 3.1, 3.2, 3.3, 4.1, 4.2, 5.1, 5.2, 5.4, 6.2_
  - [ ]* 12.3 Write unit and component tests
    - `tests/unit/copy.test.ts`: mock `navigator.clipboard`, click copy, assert called with the message
    - `tests/unit/components.test.tsx`: render `App`, click "Try sample data", assert cards appear in cost-desc order, exorcise marks the card and counter and hides the button
    - _Requirements: 4.2, 5.1, 5.2, 7.1, 7.3_

- [x] 13. Final checkpoint - Full suite green
  - Run `npx vitest --run`; ensure all property tests (P1–P10), unit tests, fixture smoke test, and the build (`npx vite build`) pass. Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional test sub-tasks and can be skipped for a faster MVP, though the property suite is the safety net for the detection logic, so skipping it is discouraged
- Each task references specific requirement criteria for traceability to requirements.md and design.md
- The pure pipeline (tasks 2–7) is fully testable before any UI exists; the checkpoint at task 8 locks it in
- All guide copy must follow the steering doc: cheeky, funny, never shaming
- No `fetch`/`XMLHttpRequest` anywhere in app code; the CSP meta tag enforces Req 8.2 at runtime

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2.1", "2.2"] },
    { "id": 2, "tasks": ["3.1", "4.1"] },
    { "id": 3, "tasks": ["3.2", "3.3"] },
    { "id": 4, "tasks": ["5.1"] },
    { "id": 5, "tasks": ["5.2", "6.1"] },
    { "id": 6, "tasks": ["6.2", "7.1"] },
    { "id": 7, "tasks": ["7.2"] },
    { "id": 8, "tasks": ["8"] },
    { "id": 9, "tasks": ["9.1", "10.1"] },
    { "id": 10, "tasks": ["9.2", "10.2", "11.1"] },
    { "id": 11, "tasks": ["12.1", "12.2"] },
    { "id": 12, "tasks": ["12.3"] },
    { "id": 13, "tasks": ["13"] }
  ]
}
```
