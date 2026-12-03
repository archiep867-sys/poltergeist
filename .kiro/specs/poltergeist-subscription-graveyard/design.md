# Design Document — Poltergeist (Subscription Graveyard)

## Overview

Poltergeist is a browser-only React + Vite web app. The user uploads (or samples) a bank statement CSV; the app parses it in the browser, detects recurring monthly charges, and renders each detected subscription as a gravestone card with cancellation steps, a copyable cancellation message, and an "Exorcise" button that feeds a souls-saved counter. A ghost guide narrates with cheeky, non-shaming messages. No data ever leaves the browser.

### Key non-goals

- No backend, no analytics, no network requests carrying user data (Requirement 8).
- No account linking or real bank integration; CSV only.
- No persistence beyond localStorage for exorcise state in the current session/browser.

### Design decisions and rationale

| Decision | Choice | Rationale |
|---|---|---|
| CSV parsing | [papaparse](https://www.papaparse.com/) | Battle-tested, browser-native, handles quoted fields, CRLF, and per-row error callbacks for skip counting (Req 1.4). |
| Property tests | [fast-check](https://github.com/dubzzz/fast-check) | Stated in requirements (Req 9); integrates with Vitest. |
| State management | React `useReducer` + Context | Small app; no external store needed. The reducer is a pure function, which makes the exorcise-idempotence property directly testable. |
| Styling | Plain CSS (single stylesheet with CSS custom properties) | Steering doc mandates plain CSS; theme colors as variables keep the palette swappable. |
| Date handling | `Date` + UTC ms, month arithmetic via "add month" helper | Simple, no dependency. |
| Detection output | Set of subscriptions derived from sorted transactions | Deterministic, order-invariant by construction, which makes the permutation-invariance property hold naturally. |

## Architecture

### Module layout

```
poltergeist/
  src/
    main.tsx                  # entry, mounts App
    App.tsx                   # layout, wires context providers
    state/
      types.ts                # Transaction, Subscription, AppState
      reducer.ts              # pure app reducer (upload, detect, exorcise, message)
      AppContext.tsx          # Context + provider hook
    lib/
      csv.ts                  # parseCsv (papaparse wrapper), toCsv (serializer)
      normalize.ts            # description normalization
      detect.ts               # recurrence detection algorithm
      cancel.ts               # cancellation steps + message templates
      sample.ts               # built-in sample CSV string
      dates.ts                 # month arithmetic, drift calculation
    components/
      GhostGuide.tsx
      UploadPanel.tsx
      GravestoneCard.tsx
      GravestoneList.tsx
      SoulsSavedCounter.tsx
      SampleDataButton.tsx
    styles/theme.css
  tests/
    properties/               # fast-check property tests (one per design property)
    unit/                     # example/edge tests
    fixtures/                 # sample-CSV structural test
```

### Data flow

```mermaid
flowchart LR
    A[File input / Sample button] --> B[csv.ts parse]
    B -->|Transactions| C[detect.ts group + detect]
    C -->|Subscriptions| D[state reducer]
    D --> E[GravestoneList]
    E -->|Exorcise / Copy| D
    D --> F[GhostGuide + SoulsSavedCounter]
```

All steps are pure functions from `Transaction[]` to derived data; the reducer only stores raw transactions and exorcise state, so UI order/permutation can never change detection results.

## Components and Interfaces

### CSV parsing (`src/lib/csv.ts`)

- `parseCsv(text: string): ParseResult` where `ParseResult = { ok: true; transactions: Transaction[]; skipped: number } | { ok: false; error: string }`.
  - Uses papaparse with `header: true`, `skipEmptyLines: true`.
  - Validates header contains `date`, `description`, `amount` (case-insensitive). Missing column returns `{ ok: false, error: "That file wasn't a spreadsheet, it was a ghost. Try a CSV." }` (Req 1.3).
  - Per-row: parse date (accepts `YYYY-MM-DD`, `MM/DD/YYYY`, `DD-MM-YYYY` disambiguated by trying ISO first) and amount (strip currency symbols, parse float). Any failure increments `skipped` and drops the row (Req 1.4). The skipped count is surfaced as a Ghost Guide message.
  - Rejects empty results (no data rows) with the same funny error branch.
- `toCsv(transactions: Transaction[]): string` — emits canonical `date,description,amount` rows, dates as `YYYY-MM-DD`, amounts as plain decimals. Used for the round-trip property and nothing else.

File reading in `UploadPanel` uses `FileReader`/`file.text()` only. No `fetch` anywhere in the app for user data (Req 8).

### Description normalization (`src/lib/normalize.ts`)

- `normalizeDescription(s: string): string`: trim, lowercase, collapse whitespace, strip trailing transaction noise: standalone 4-digit+ digit runs that look like reference numbers (`\b\d{4,}\b` removed), trailing dates, and common bank suffixes (`recurring`, `autopay`, `ach`, trailing `xx####` card fragments). Deterministic and pure — two transactions from the same vendor normalize to the same key.

### Recurrence detection (`src/lib/detect.ts`)

```ts
detectSubscriptions(transactions: Transaction[]): Subscription[]
```

**Algorithm** (pure; input order irrelevant because it sorts internally):

1. Sort a copy of transactions by date ascending (never mutate input).
2. Group by `normalizeDescription(description)` AND amount bucket? No — group by normalized description only; amount consistency is checked per cycle later (a description with wildly different amounts gets excluded, not split).
3. For each group with fewer than 3 transactions, discard (Req 2.4).
4. Walk the group's transactions chronologically; for each consecutive pair compute:
   - `expected = addMonths(prev.date, 1)`;
   - `driftDays = |actual - expected|` in days;
   - `amountChange = |amount - prev.amount| / |prev.amount|` (guard division by zero: if prev is 0, use absolute difference).
5. A pair is a *valid cycle* iff `driftDays <= 7` and `amountChange <= 0.20`.
6. Find the maximal run of consecutive valid cycles. If the run covers all transactions in the group (i.e., every consecutive pair is valid), the group qualifies; otherwise the group is excluded (simple, conservative, deterministic). A run of N transactions means N-1 valid cycles, so the minimum is 3 transactions / 2 cycles.
7. Qualifying group becomes a `Subscription`:
   - `monthlyCost = median(amounts)` (Req 2.6);
   - `durationMs = last.date - first.date`; `durationMonths = round(durationMs / 30.44 days)` displayed as "N months";
   - `id` = normalized description (stable identity for exorcise state);
   - `name` = the most common raw description (title-cased for display).
8. Result sorted by monthly cost descending before rendering (Req 3.3).

Why "all pairs must be valid" rather than best-run: it is deterministic, simpler to reason about in property tests, and a group with a broken middle cycle is genuinely suspicious of being non-recurring. Exclusion of >20% variance (Req 2.5) falls out of step 5.

### Cancellation content (`src/lib/cancel.ts`)

- `KNOWN_SERVICES: Record<string, string[]>` — top 20 common services (Netflix, Spotify, Adobe, Amazon Prime, YouTube Premium, iCloud, Dropbox, Google One, Hulu, Disney+, HBO Max, Audible, Xbox Game Pass, PlayStation Plus, Nintendo Switch Online, NordVPN, HelloFresh, Blue Apron, Dollar Shave Club, Peloton), keyed by substring match on normalized name.
- `getCancellationSteps(sub: Subscription): string[]` — returns known steps for a match, else generic steps: ["Open the service's website or app and sign in.", "Go to Account or Subscription settings.", "Find 'Cancel subscription' and confirm.", "No luck? Email their support and ask them to cancel immediately."].
- `cancellationMessage(sub: Subscription): string` — template: `"Hello, please cancel my {name} subscription (approx. ${cost}/month) effective immediately and confirm by reply. Thank you."` The message always contains the subscription name (Req 4.2).
- Copy uses `navigator.clipboard.writeText` with a fallback to a hidden-textarea `execCommand('copy')`; success triggers the Ghost Guide message "Cancellation message copied. Go haunt their inbox."

### State (`src/state/reducer.ts`)

```ts
type AppState = {
  transactions: Transaction[];       // raw parsed rows
  subscriptions: Subscription[];     // derived by detect.ts on upload
  exorcised: Record<string, boolean>; // keyed by subscription id
  soulsSaved: number;                // sum of costs of exorcised
  guideMessage: string;
  error: string | null;
};
```

Actions: `SET_TRANSACTIONS` (recomputes subscriptions via `detectSubscriptions`), `EXORCISE { id }`, `SET_GUIDE_MESSAGE`, `SET_ERROR`.

`EXORCISE` is idempotent by construction: if `exorcised[id]` is already true, the reducer returns state unchanged (Req 5.3); otherwise it sets the flag and adds `monthlyCost` to `soulsSaved` (Req 5.1). `exorcised` is mirrored to `localStorage` (key `poltergeist.exorcised`, storing `{ids, soulsSaved}`) and restored on load; costs re-derived from the detected subscriptions at restore time, so stale amounts never persist.

### UI components

- **GhostGuide**: fixed-position speech bubble, displays `guideMessage`, swaps with a fade animation (most recent replaces previous, Req 6.2). All copy lives in a `messages.ts` map keyed by event (welcome, uploaded, detected N, exorcised, copied, skipped rows, invalid file). Every message is written cheeky and helpful; no shaming copy exists in the map (Req 6.4).
- **UploadPanel**: drag-and-drop zone + file input, triggers `file.text()` → `parseCsv` → dispatch. On `{ ok: false }`, shows error and resets the input (Req 1.3).
- **GravestoneList**: maps subscriptions (cost-desc) to `GravestoneCard`.
- **GravestoneCard**: gravestone-shaped card (rounded-top rectangle, `::before` for the RIP cross). Shows name, monthly cost in pumpkin-orange, duration in months. When exorcised: toxic-green border/label, Exorcise button hidden (Req 5.2). Contains the cancel steps `<ol>` and copy button.
- **SoulsSavedCounter**: always rendered alongside the list (Req 5.4), pumpkin-orange, with a small 👻 and `$` formatting.
- **SampleDataButton**: dispatches the same pipeline with `SAMPLE_CSV` text (Req 7.1).

### Theme (`src/styles/theme.css`)

CSS custom properties: `--bg: #1a0f2e` (dark purple/near-black), `--text: #f5f0fa` (ghost white), `--pumpkin: #ff8c1a`, `--toxic: #7CFC00`, `--stone: #3d3d47`. Gravestone cards use `--stone` with a light top bevel; exorcised cards switch border/color to `--toxic`. Subtle `float` keyframe on the ghost guide. No CSS framework.

## Data Models

```ts
// src/state/types.ts
export type Transaction = {
  date: number;            // UTC epoch ms
  description: string;     // raw
  amount: number;          // positive = charge (debits). Credits ignored by detection.
};

export type Subscription = {
  id: string;              // normalized description
  name: string;            // display name (title-cased raw)
  monthlyCost: number;     // median amount
  durationMonths: number;  // first..last span / 30.44
  transactions: Transaction[]; // group members, sorted
  steps: string[];         // from cancel.ts (derived, not stored)
};

export type ParseResult =
  | { ok: true; transactions: Transaction[]; skipped: number }
  | { ok: false; error: string };
```

`Transaction` uses a numeric date so median/comparison logic is trivial and the fast-check round-trip compares structurally.

## Sample CSV (`src/lib/sample.ts`)

A `SAMPLE_CSV` string constant with header `date,description,amount` and ~9 months of data containing:

- **Netflix** — monthly, $15.99, drift of 0-6 days per cycle (9 charges).
- **Spotify** — monthly, $9.99, drift 0-5 days (8 charges).
- **Adobe Creative Cloud** — monthly, $54.99, drift 1-7 days (7 charges).
- **Ghostly Gym** — 2 occurrences only (must NOT be detected; validates min-3 rule).
- **One-time groceries, coffee shop, gas** — 6 non-recurring noise transactions.
- **Flaky Widgets** — 5 monthly charges where one jumps from $20 to $29 (>20% — must NOT be detected; validates amount rule).

Dates are fixed literals in the string (no generation), spanning at least 6 months (Req 7.2). Processing must detect exactly 3 subscriptions (Req 7.3 requires ≥2; 3 gives margin).

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

The pipeline (`parseCsv`, `toCsv`, `detectSubscriptions`, reducer, `cancellationMessage`, `getCancellationSteps`) is pure-function logic with large input spaces, so property-based testing with fast-check is the right tool. UI rendering, clipboard side effects, and theme styling are covered by example and snapshot tests (see Testing Strategy).

**Prework summary (from acceptance-criteria analysis):** Requirements 1.1, 6.x, 7.x, 8.x are smoke/example/integration; requirements 1.2-1.5, 2.1-2.7, 3.3, 4.2-4.3, 5.1-5.3, 9.1-9.5 yield properties. After reflection, duplicates were consolidated (1.6/2.3/9.1 → permutation invariance; 2.2/2.7/9.2 → drift tolerance inside the detection characterization; 5.3/9.4 → exorcise idempotence).

### Property 1: CSV round-trip

For any list of valid Transactions, serializing with `toCsv` and parsing with `parseCsv` yields an equivalent list of Transactions (same count, dates, descriptions, amounts).

**Validates: Requirements 1.5, 1.2, 9.3**

### Property 2: Parse skip accounting

For any CSV text with H well-formed data rows and M malformed data rows (bad date or bad amount) under a valid header, `parseCsv` returns H transactions, `skipped == M`, and no transaction duplicates a malformed row.

**Validates: Requirements 1.4, 1.2**

### Property 3: Invalid content rejected

For any CSV-like text whose header does not contain all of `date`, `description`, `amount`, `parseCsv` returns `{ ok: false }` and never returns a partial transaction list.

**Validates: Requirements 1.3, 6.3**

### Property 4: Permutation invariance

For any valid CSV text, and for any permutation of its data rows, the set of detected Subscriptions (ids, monthly costs, durations) is identical to the set detected from the original order, and the parsed Transactions are a permutation of the original.

**Validates: Requirements 1.6, 2.3, 9.1**

### Property 5: Detection characterization

For any synthetic monthly series S (charges at ~30-day intervals) embedded in arbitrary noise transactions: `detectSubscriptions` detects S iff (a) S has at least 3 transactions, (b) every consecutive pair's amount change is ≤ 20%, and (c) every consecutive pair's drift from `addMonths(prev, 1)` is ≤ 7 days. Equivalently: a generated series with drift in [0, 7] days, ≥ 3 charges, and stable amounts is always detected; a series with < 3 charges, or one >20% amount jump, or one drift > 7 days is never detected.

**Validates: Requirements 2.1, 2.2, 2.4, 2.5, 2.7, 9.2**

### Property 6: Detected subscription fields

For any generated valid monthly series, the detected Subscription's `monthlyCost` equals the median of the series' amounts and `durationMonths * 30.44 days` equals `last.date - first.date` (within rounding).

**Validates: Requirements 2.6**

### Property 7: Cancellation content

For any Subscription, `cancellationMessage(sub)` contains the subscription's display name and its monthly cost, and `getCancellationSteps(sub)` returns the known steps when the name matches a `KNOWN_SERVICES` key and the generic steps otherwise.

**Validates: Requirements 4.2, 4.3**

### Property 8: Gravestone sort order

For any set of detected Subscriptions, the list passed to `GravestoneList` is ordered by monthly cost descending (ties broken by id for determinism).

**Validates: Requirements 3.3**

### Property 9: Exorcise idempotence and accounting

For any AppState, any detected Subscription, and any sequence of zero or more `EXORCISE { id }` actions followed by one more: `soulsSaved` increases by exactly the subscription's monthly cost the first time and is unchanged on repeats; `exorcised[id]` is true afterward; other subscriptions' state is untouched.

**Validates: Requirements 5.1, 5.3, 9.4**

### Property 10: Grouped ≤ total (metamorphic)

For any transaction list, the total number of Transactions across all detected Subscriptions is less than or equal to the number of input Transactions, and every grouped Transaction appears in the input.

**Validates: Requirements 9.5**

## Error Handling

| Case | Behavior |
|---|---|
| Non-CSV / missing header (Req 1.3) | Funny error message via Ghost Guide + inline alert; file input cleared. |
| Malformed rows (Req 1.4) | Row skipped; Ghost Guide: "N rows were too spooky to read — skipped." |
| Empty file / zero data rows | Same funny-error branch as invalid CSV. |
| File read failure (rare) | Ghost Guide: "The file vanished like a ghost. Try again." |
| No subscriptions detected | Non-error state: Ghost Guide: "No zombies found. Your bank account is at peace... for now." + empty-cemetery illustration area. |
| Clipboard API unavailable | Hidden-textarea fallback; if that fails, show the message inline with a "select and copy" hint. |
| localStorage unavailable (private mode) | Try/catch; app works without persistence, exorcise state lives in memory only. |

## Testing Strategy

**Dual approach:** fast-check property tests for the pure pipeline (lib + reducer), plus example-based unit and DOM tests for UI behavior. Property tests run with `{ numRuns: 100 }` minimum, each tagged with a comment `// Feature: poltergeist-subscription-graveyard, Property N: <text>` and one test per design property above.

### Generator design (fast-check)

- `fc.transaction()`: builds `{date, description, amount}` with arbitrary ISO date within 2020-2030, printable-ASCII description, amount in cents `0.01–999.99` (integer cents → divide by 100, avoids float generation artifacts).
- `fc.monthlySeries()`: generates a series of 3-12 charges: start date, per-cycle drift integer in `[-7, 7]` (the 0-7 band per Req 9.2 uses `fc.integer({min:0, max:7})`), amount with per-cycle variation ≤ 20% (or deliberately > 20% for the negative case), and a description. The generator computes actual dates via `addMonths` + drift so validity holds by construction; the property asserts detection, and a paired "invalid" generator (drift 8-30, or one amount jump > 20%, or length 1-2) asserts non-detection.
- `fc.noise()`: 0-20 random transactions (never forming 3+ monthly cadence by construction — random dates make accidental monthly cadence vanishingly unlikely; series descriptions are generated from a separate alphabet than noise descriptions to avoid collisions).
- `fc.csvText()`: renders generated transactions to CSV, optionally with CRLF/quoted-description variants to stress the parser; permutations via `fc.shuffle` on the row list.
- `fc.appState()` / `fc.subscription()`: for the reducer properties.

### Test files

- `tests/properties/csv.roundtrip.test.ts` — P1
- `tests/properties/csv.skips.test.ts` — P2, P3
- `tests/properties/detect.permutation.test.ts` — P4
- `tests/properties/detect.characterization.test.ts` — P5, P6, P10
- `tests/properties/cancel.content.test.ts` — P7
- `tests/properties/ui.sort.test.ts` — P8 (sort selector function)
- `tests/properties/state.exorcise.test.ts` — P9
- `tests/unit/messages.test.ts` — every guide message is non-empty; known message keys exist.
- `tests/unit/copy.test.ts` — mock `navigator.clipboard`, click copy, assert called with message (Example).
- `tests/unit/components.test.tsx` — render `App` with sample CSV (via clicking "Try sample data"): cards appear, cost-desc order, exorcise marks card + counter, button hidden after (Req 7.1, 7.3, 5.2, 3.1).
- `tests/fixtures/sample.test.ts` — SMOKE: `SAMPLE_CSV` parses with `skipped == 0`, spans ≥ 6 months, has ≥ 3 recurring series and ≥ 2 noise transactions, detection yields exactly 3 subscriptions (Req 7.2, 7.3).
- No test issues network calls; `requirement 8` is covered by a build-time check (no `fetch(`/`XMLHttpRequest` outside static-asset load) reviewed in CI plus a Content-Security-Policy `connect-src 'self'` meta tag in `index.html`.

### Commands

- `npx vitest --run` (single execution, no watch).
