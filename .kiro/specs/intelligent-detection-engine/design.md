# Design Document — Intelligent Detection Engine (Poltergeist v2)

## Overview

Poltergeist v2 upgrades the browser-only subscription graveyard from monthly-only detection to an intelligent, multi-frequency engine, and adds five feature families on top of it:

1. **Intelligent Detection Engine** (Req 1–11): merchant grouping that tolerates bank-description noise, monthly/quarterly/yearly frequency classification with per-frequency drift and amount tolerances, one-time-purchase exclusion, confidence scoring, next-payment estimation, and payment histories — all pure, all client-side, evolving `src/lib/detect.ts`.
2. **Zombie Classifier** (Req 17–23): a transparent rule-based engine in a new `src/lib/classify.ts` assigning one of six categories with risk, confidence, and evidence-based explanations, plus manual overrides persisted to localStorage.
3. **Money Drain Calculator** (Req 12–16): monthly/annual equivalent math with exact half-up cent rounding in a new `src/lib/calc.ts`, a cancellation set with live recomputation, and plain CSS/SVG charts.
4. **Interactive Graveyard** (Req 24–32): separated active/exorcised graveyards, tombstone cards, restore, confirmation-gated permanent removal, transaction history view, status filters, and an append-only operation history log.
5. **Cancellation Assistant** (Req 33–41): a subscription detail view, verified cancellation URLs for the top-20 services with an instructions/search fallback, a Detected → Requested → Confirmed lifecycle with safety constraints, notes and in-app follow-up reminders.
6. **Price Creep Detector + Renewal Radar** (Req 42–48): per-cycle price-change records with annualized impact, and a 90-day renewal radar with configurable lead time, estimate labeling, and CSS/SVG timelines.

Everything stays client-side (steering privacy rule), small, and plain-CSS. No chart or state-management libraries are added. The v1 contracts (`parseCsv`/`toCsv`, `Transaction[]` input, reducer purity, `poltergeist.exorcised` persistence pattern) are preserved and extended, never replaced.

### Key non-goals

- No backend, no network requests carrying user data (Req 10, 37). The only external navigations are user-clicked cancellation/search links opened via `target="_blank" rel="noopener"`.
- No real cancellation capability, ever (Req 37, hard constraint). The app only tracks and guides.
- No push notifications, service workers, or background scheduling (Req 38). Reminders surface only while the app is open.
- No persistence of transaction data, amounts, or payment histories (Req 31.4, 40.2).

### Design decisions and rationale

| Decision | Choice | Rationale |
|---|---|---|
| Frequency classification | Interval-model fitting with per-frequency tolerance bands, best-fit selection | Deterministic, testable with property generators, and resolves the "12-month-spaced data looks like 3 charges" ambiguity by comparing fit error (Req 1.3). |
| Detection pipeline shape | `detect → classify → calc-derive → creep-derive → enrich` as chained pure functions inside `SET_TRANSACTIONS` | Each stage is independently property-testable; the reducer stays pure. |
| Currency math | Integer cents internally, half-up rounding once per conversion via `src/lib/calc.ts` | Avoids float dust; makes Req 12.3 / 16 exact and property-testable. |
| State management | Extend the existing `useReducer` + Context; no store library | Reducer purity is what makes exorcise/restore/lifecycle invariance properties directly testable. |
| Charts | Hand-rolled CSS bars + inline SVG donut/timeline | Steering forbids visualization libraries (Req 14.3, 47.3). |
| Persistence | One versioned localStorage key per concern, extending the v1 pattern, with try/catch fallback | Ids and metadata only; migration reads the v1 `poltergeist.exorcised` snapshot once (Req 31.1). |
| Confirmed-state gating | State-machine transitions validated in the reducer by a pure `canTransition` guard | Illegal sequences (e.g., Detected → Confirmed) are rejected by construction (Req 35.5). |
| Radar "current date" | Injected as `now: number` parameter into pure projection functions | Keeps `radar.ts` deterministic and property-testable; the component supplies `Date.now()`. |

## Architecture

### Module layout (additions and changes)

```
poltergeist/
  src/
    lib/
      csv.ts               # UNCHANGED (parseCsv/toCsv, Req 9)
      normalize.ts         # EXTENDED: merchantKey() canonicalization (Req 2)
      dates.ts             # EXTENDED: addMonths, addQuarter, addYear, drift stats
      detect.ts            # REWRITTEN internals: grouping, frequency fit, confidence
      classify.ts          # NEW: rule-based zombie classifier (Req 17–23)
      calc.ts              # NEW: equivalents, totals, rounding, savings (Req 12–16)
      creep.ts             # NEW: price change records, annualized impact (Req 42–45)
      radar.ts             # NEW: renewal projections, warnings, lead time (Req 46–47)
      cancel.ts            # EXTENDED: verified URLs, top-20 curation (Req 34)
      messages.ts          # EXTENDED: new ghost-guide copy keys
    state/
      types.ts             # EXTENDED: new Subscription/AppState fields, actions
      reducer.ts           # EXTENDED: graveyard, lifecycle, notes, reminders actions
      graveyardActions.ts  # NEW: action-creator + persistence helpers
      csvActions.ts        # existing (SET_TRANSACTIONS pipeline)
    components/
      GravestoneList.tsx   # EXTENDED: sections, filters, multi-select
      GravestoneCard.tsx   # EXTENDED: tombstone card fields, actions, history
      DrainCalculator.tsx  # NEW: dashboard (Req 12–16)
      charts/              # NEW: BarChart.tsx, DonutChart.tsx, Timeline.tsx (CSS/SVG)
      RenewalRadar.tsx     # NEW: radar dashboard (Req 47)
      SubscriptionDetail.tsx # NEW: detail view + cancellation assistant (Req 33–41)
      ConfirmDialog.tsx    # NEW: reusable confirmation step (Req 26, 35)
      OperationHistory.tsx # NEW: log view (Req 29)
  tests/
    properties/            # fast-check suites (see Testing Strategy)
    unit/
```

### Data flow

```mermaid
flowchart LR
    A[CSV upload / sample] --> B[csv.ts parseCsv]
    B -->|Transaction[]| C[detect.ts<br/>group + frequency + confidence]
    C -->|Subscription[]| D[creep.ts<br/>price changes]
    D --> E[classify.ts<br/>zombie verdict + overrides]
    E --> F[calc.ts / radar.ts<br/>equivalents, savings, projections]
    F --> G[state reducer<br/>SET_TRANSACTIONS]
    G --> H[GravestoneList / DrainCalculator / RenewalRadar]
    H -->|Exorcise, Restore, Lifecycle, Notes, Toggles| G
    G --> I[graveyardActions.ts<br/>localStorage: ids + metadata only]
```

Detection and derivation are pure: `detectSubscriptions(tx)` → `deriveCreep(subs)` → `classifySubscriptions(subs, overrides)` → derived displays. All order-invariance properties (Req 1.4, 2.3, 11.1, 19.3, 42.5, 48.6) hold by construction because every stage sorts internally and never reads input order.

## Components and Interfaces

### 1. Detection engine (`src/lib/detect.ts`)

Signature unchanged: `detectSubscriptions(transactions: Transaction[]): Subscription[]`. Internals replaced:

**Step 1 — Canonical merchant key** (`normalize.ts`, new `merchantKey(raw: string): string`):
Building on the existing `normalizeDescription`, additionally strips: leading/trailing reference-number tokens (`\b\d{4,}\b`), trailing abbreviations, known bank prefixes, and case/punctuation (Req 2.1, 2.2). Two noise-variants of the same vendor produce equal keys; the property generator of Req 2.5 validates this directly.

**Step 2 — Grouping**: map key → transactions (date-sorted copy). Deterministic; group membership independent of row order (Req 2.3).

**Step 3 — Cadence extraction per group** (Req 2.4): find maximal runs of consecutive transactions that fit *some* frequency model; each qualifying run is evaluated independently of the group's leftovers, so a group can yield one subscription built from the recurring subset only.

**Step 4 — Frequency model fitting** (Req 1.1–1.3): for each candidate frequency `f ∈ {monthly(1m), quarterly(3m), yearly(12m)}` with tolerance band `T_f ∈ {7, 14, 30}` days:

- Walk run chronologically; for each consecutive pair compute `expected = addPeriod(prev.date, f)` and `drift = |actual − expected|` in days; a pair is a valid cycle iff `drift ≤ T_f` and `amountChange ≤ 0.20` (Req 3, 4).
- Fit score = max observed drift ratio (`drift/T_f`) summed with amount-change ratio; the frequency with the **lowest fit error** wins (Req 1.3): yearly data charged 12 months apart yields ~0 error for `yearly` and ≥ 3×T error for `monthly`, so `yearly` wins. Minimum 3 occurrences per candidate (Req 5.1–5.3).
- Ambiguity resolution is deterministic: tie on fit error → prefer the longer interval (yearly > quarterly > monthly), then lexicographic id.

**Step 5 — Subscription assembly**: median cost (Req 4.3), duration, name (most-common raw, title-cased), plus new fields:

- `frequency: 'monthly' | 'quarterly' | 'yearly'`
- `confidence: number` — see formula below
- `nextPaymentDate: number` — last date + nominal interval adjusted by average observed signed drift (Req 7.1): `next = addPeriod(last, f) + mean(signedDrift)`; clamped so monthly ∈ [28, 35], quarterly ∈ [88, 95], yearly ∈ [360, 375] days after last (Req 7.2); deterministic (Req 7.4).
- `monthlyEquivalent` / `annualEquivalent` derived later by `calc.ts`.

**Confidence formula** (Req 6.1–6.4), each component in [0,1]:

```
intervalFit = 1 − (maxDrift / T_f)                 // 1.0 at zero drift
amountFit   = 1 − (maxAmountChange / 0.20)         // 1.0 at zero change
countFit    = min(1, (n − 2) / 2)                  // 0 at n=3, 1 at n≥4
confidence  = 0.5·intervalFit + 0.3·amountFit + 0.2·countFit   // clamped [0,1]
```

A perfect series scores `0.5 + 0.3 + 0.2·countFit ≥ 0.9` when n ≥ 4; for n = 3 with perfect intervals/amounts it is exactly 0.9 (Req 6.2's floor). Edge-of-tolerance series have `intervalFit` and/or `amountFit` near 0, so a perfect series always scores strictly higher (Req 6.3). The formula is pure arithmetic on sorted history, so it is permutation-invariant (Req 6.4).

### 2. Zombie classifier (`src/lib/classify.ts`)

```ts
classifySubscriptions(subs: Subscription[], overrides: Record<string, CategoryId>): ClassifiedSubscription[]
```

Pure, rule-based, deterministic (Req 17.8, 18.3). Rule table with stable ids, evaluated per subscription; all fired rules are collected; the winner is chosen by fixed priority (Req 19.1):

| Priority | Rule id | Fires when | Category |
|---|---|---|---|
| 1 | `DUP` | Another detected subscription shares the merchant key (or near-identical normalized name) at the same frequency | Duplicate Subscription |
| 2 | `OUTLIER` | A transaction amount is > 2×median or < 0.5×median of the merchant's own history (borderline zone 1.8–2× → insufficient) | Unusual Payment |
| 3 | `PRICE_UP` | ≥ 1 increasing Price Change Record from `creep.ts` (Req 44.1) | Price Increased |
| 4 | `FORGOT` | ≥ 6 cycles, stable amounts (no price changes), still active | Potentially Forgotten |
| 5 | `CLEAN` | Clean recurring behavior, no other rule | Active Subscription |
| — | `AMBIG` | History < 3 cycles, single amount data point, sparse dates, or any borderline-strong evidence (Req 20.2) | Needs Investigation |

`AMBIG` (Needs Investigation) is checked first: if the evidence is insufficient or borderline, it wins over every strong category (Req 20.1–20.3). Risk Level derives from the winning rule (`DUP`/`PRICE_UP` → high, `OUTLIER`/`FORGOT` → medium, `CLEAN` → low, `AMBIG` → unknown). Classification Confidence is a rule-specific score in [0,1] from evidence strength (e.g., number of price-change records, outlier ratio distance from threshold). The explanation lists **every** fired rule with evidence, referencing only observable data (Req 18.1–18.4, 19.2). A Manual Override replaces the displayed verdict, keeps the original visible, and is reversible (Req 21).

### 3. Money Drain Calculator (`src/lib/calc.ts`)

```ts
roundCents(x: number): number            // half-up, 2 dp, once per conversion
monthlyEquivalent(cost, frequency)       // monthly: cost; quarterly: cost/3; yearly: cost/12
annualEquivalent(cost, frequency)        // monthlyEquivalent * 12
totalMonthly(subs: Subscription[]): number   // Σ roundCents(monthlyEquivalent)
estimatedSavings(subs: Subscription[], cancellationSet: Set<string>): {monthly, annual}
```

All computation in integer cents where possible; the half-up tie is implemented via `Math.round(x * 100) / 100` on cent-exact inputs with a positive-value bias for exact `.005` ties (Req 12.2, 12.3, 16.1, 16.2, 16.5). `estimatedSavings` is a pure function of the final set, so toggle order is irrelevant (Req 13.3, 13.4). Exorcised subscriptions are excluded from both totals and the cancellation set (Req 24.2); Estimated and Actual Savings are separate elements and never double-count (Req 15).

**Components**: `DrainCalculator` (totals, cancellation-set checkboxes, savings vs the souls-saved Actual Savings element), `charts/BarChart` (spending by merchant and by frequency, plain CSS bars with percentage widths), `charts/DonutChart` (inline SVG, stroke-dasharray arcs), expensive-subscriptions breakdown ranked by monthly equivalent (Req 14). Zero-cent slices are omitted (Req 14.5).

### 4. Interactive graveyard (state + components)

Reducer additions (all pure; `Date.now()` is passed in by the action creator, never called inside):

- `EXORCISE { ids: string[], now }` — moves subscriptions to the exorcised set (idempotent per id), removes them from the cancellation set, appends one Operation Entry per id (Req 24.1, 24.3, 29.1).
- `RESTORE { id, now }` — reverse; removes contribution from Actual Savings (Req 26.1).
- `PERMANENTLY_REMOVE { id, now, confirmed: true }` — only reachable after the Confirmation Step dispatched `CONFIRM_REMOVAL`; deletes from both graveyards, the cancellation set, and persisted state (Req 26.2–26.4).
- `DISMISS_CONFIRMATION` — leaves state unchanged (Req 26.3).
- `SET_FILTER { filter: 'active' | 'exorcised' | 'all' | lifecycle-extensions }` (Req 28, 39.2).
- `TOGGLE_CANCEL_SELECT { id }` — cancellation-set membership (Req 13.1).
- `EXORCISE_ACKNOWLEDGED` — once-per-session in-app-only acknowledgment (Req 30.4).

A subscription is in exactly one graveyard: `active = subscriptions − exorcised − removed`; displayed lists derive from this, never stored separately (Req 24.2, 24.5). Actual Savings (`soulsSaved`) is re-derived from detected costs × exorcised ids, as in v1.

**Tombstone card** (Req 25): merchant name, monthly equivalent, frequency badge, annual equivalent, cancellation status, plus category badge/risk/confidence/explanation (Req 22.1–22.2), payment history (Req 8), next-payment date, confidence, and per-frequency monthly normalization for yearly subs (Req 7.3). Action set: exorcise (multi-select), restore, permanent removal (with `ConfirmDialog`), history view, detail view. **Operation History** (`OperationHistory.tsx`) renders newest-first with a shortcut back to the tombstone (Req 29). **Status Filter** completeness (Req 28.4, 39.4) is a derived selector: `displayed = all subs matching filter`.

**Honesty copy** (Req 30): the exorcise confirmation and every exorcised card state that the action is in-app tracking only; Real-World Cancellation Steps from `cancel.ts` are surfaced on exorcised cards; the souls-saved counter is framed as "tracked, pending real-world cancellation". The session acknowledgment is shown before the first exorcise (Req 30.4).

### 5. Cancellation Assistant

- **Detail view** (`SubscriptionDetail.tsx`, Req 33): all evidence in one place, same fields for active and exorcised, returns to prior graveyard state on close (filter/selection restored), currency via `calc.ts`.
- **Provider guidance** (Req 34): `KNOWN_SERVICES` in `cancel.ts` is extended to `Record<string, { steps: string[]; verifiedUrl?: string }>` with human-checked URLs for the top 20 services. `guidanceFor(sub)` returns exactly one primary action: the verified URL when present, otherwise instructions + a Provider Search Link (`https://duckduckgo.com/?q=<merchant>+cancel+subscription`), rendered `target="_blank" rel="noopener"`, opened only on explicit click (Req 34.4–34.6).
- **Lifecycle** (Req 35–37): states `Detected | Requested | Confirmed` per subscription, transitions only through explicit user actions; `Confirmed` requires the Provider Confirmation Acknowledgment; reverts append Operation Entries. A pure `canTransition(from, to, acknowledged)` guard is enforced in the reducer, making illegal transitions (e.g., Detected → Confirmed, or Confirmed without acknowledgment) impossible by construction (Req 35.5, 37.2). Confirmed-but-not-exorcised subscriptions still count in expenditure (Req 36.3); exorcise is offered, never automatic (Req 36.2); lifecycle state survives exorcise/restore (Req 36.4–36.5).
- **Notes & reminders** (Req 38): free-form note + per-subscription reminder date, persisted keyed by id, surfaced with a due marker and a shortcut to the cancellation guidance when due; in-app only.
- **Safety** (Req 37): no code path sends anything anywhere; all copy is "you" phrased; Confirmed is labeled user-attested.

### 6. Price Creep Detector + Renewal Radar

- **`creep.ts`** (Req 42–45): operates on the date-sorted payment history (order-invariant by construction, Req 42.5); one Price Change Record per consecutive cycle pair whose rounded amounts differ (absolute difference, percentage change, half-up rounding per computation). Annualized Creep Impact = per-period delta × periods/year (12/4/1), rounded once (Req 43.1–43.4). Decreases are computed identically and displayed as savings (Req 43.2). Every displayed figure carries the Estimate Label (Req 43.5, 45.4). Records flow to the classifier's `PRICE_UP` rule as in-memory evidence (Req 44).
- **`radar.ts`** (Req 46–47): `projectRenewals(sub, now, horizonDays = 90)` extends the Requirement-7 next-payment recurrence (interval + average drift) forward across the horizon; `radarWarnings(subs, now, leadTimeDays = 14)` fires when a projected date is within the lead time; a recent price change attaches an unusual-payment-change indicator (Req 46.4). Pure functions of `(history, now, leadTime)` → deterministic (Req 46.6); lead-time changes are idempotent because warnings are recomputed from live state each render (Req 46.3). `RenewalRadar.tsx` renders warnings, one CSS/SVG `Timeline` per warned subscription, filters (renewals / price changes / both) with exact completeness (Req 47.2), and an empty state (Req 47.6). Only lead-time and filter preferences persist (Req 47.5).

## Data Models

```ts
// src/state/types.ts (extensions)
export type Frequency = 'monthly' | 'quarterly' | 'yearly';
export type CategoryId = 'active' | 'forgotten' | 'price-increased'
  | 'duplicate' | 'unusual' | 'investigate';
export type RiskLevel = 'low' | 'medium' | 'high' | 'unknown';
export type LifecycleState = 'detected' | 'requested' | 'confirmed';
export type GraveyardFilter = 'active' | 'exorcised' | 'all' | 'requested' | 'confirmed';

export type PriceChangeRecord = {
  previousAmount: number; newAmount: number; date: number;
  absoluteDiff: number; percentChange: number;
};

export type Subscription = {
  // v1 fields retained (Req 9, traceability):
  id: string; name: string; monthlyCost: number; durationMonths: number;
  transactions: Transaction[]; steps: string[];
  // v2 detection fields:
  frequency: Frequency;
  confidence: number;                 // [0,1], Req 6
  nextPaymentDate: number;            // UTC ms, Req 7
  // v2 classifier fields:
  category: CategoryId; classifierCategory: CategoryId; // original verdict
  riskLevel: RiskLevel;
  classificationConfidence: number;
  classificationExplanation: { ruleId: string; evidence: string }[];
  override: CategoryId | null;
  // v2 creep fields (derived in SET_TRANSACTIONS, never persisted):
  priceChanges: PriceChangeRecord[];
  annualizedCreepImpact: number;      // negative = net saving
};

export type OperationEntry = {
  id: string; subscriptionId: string; subscriptionName: string;
  type: 'exorcise' | 'restore' | 'permanent-removal'
      | 'cancellation-requested' | 'cancellation-confirmed' | 'lifecycle-reverted';
  timestamp: number;
};

export type AppState = {
  transactions: Transaction[];
  subscriptions: Subscription[];
  exorcised: Record<string, boolean>;     // v1 pattern retained
  removed: Record<string, boolean>;       // permanently removed ids
  soulsSaved: number;                     // Actual Savings (exorcised only)
  operationHistory: OperationEntry[];
  cancellationSet: Record<string, boolean>;
  filter: GraveyardFilter;
  lifecycle: Record<string, LifecycleState>;
  notes: Record<string, string>;
  reminders: Record<string, { date: number; done: boolean }>;
  overrides: Record<string, CategoryId>;
  leadTimeDays: number;                   // radar preference (default 14)
  radarFilter: 'renewals' | 'price-changes' | 'both';
  exorciseAcknowledged: boolean;          // per-session, not persisted
  guideMessage: string; error: string | null;
};
```

### Persistence schema (localStorage, ids + metadata only)

| Key | Contents | Migration |
|---|---|---|
| `poltergeist.graveyard.v2` | `{ exorcisedIds, removedIds, soulsSaved }` | On first load, if absent, reads v1 `poltergeist.exorcised` snapshot and adopts its ids (Req 31.1); writes the v2 key thereafter. |
| `poltergeist.operations` | `{ entries: OperationEntry[] }` (append-only, capped ~500) | New. |
| `poltergeist.cancellations` | `{ lifecycle, notes, reminders }` keyed by subscription id | New (Req 40.1–40.2). |
| `poltergeist.overrides` | `{ id → CategoryId }` | New (Req 21.2). |
| `poltergeist.prefs` | `{ leadTimeDays, radarFilter }` | New (Req 47.5). |

Every read/write is wrapped in the v1 try/catch fallback: on failure the app continues fully in memory and the ghost guide reports that persistence is "resting in peace" (Req 31.3, 40.3). On load, stored ids are reconciled against detected subscriptions; unknown ids are dropped, and costs/amounts are always re-derived (Req 31.2, 40.4). No key ever stores transaction data, amounts, or histories (Req 31.4, 40.2, 47.5).

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

PBT applies to this feature: detection, calc, creep, radar, and the reducer are pure functions with large input spaces. UI rendering, confirmation dialogs, and copy invariants are covered by example-based tests (see Testing Strategy). Properties below are the consolidated set after reflection (duplicates merged as noted in the prework).

### Property 1: Full-pipeline permutation invariance

For any transaction list, any permutation of its rows produces identical detection output: the same subscriptions with the same ids, frequencies, median costs, confidences, next payment dates, price-change records, annualized creep impacts, and classification verdicts.

**Validates: Requirements 1.4, 2.3, 6.4, 19.3, 42.5, 48.6**

### Property 2: Frequency classification identity

For any synthetic series generated at cadence f ∈ {monthly, quarterly, yearly} with ≥ 3 occurrences, consistent amounts, and per-cycle drift within f's tolerance band (7/14/30 days), the engine classifies the series with frequency f; ambiguous cadences resolve to the best-fitting interval model.

**Validates: Requirements 1.1, 1.2, 1.3, 1.5, 3.1, 3.2, 3.3, 3.5**

### Property 3: Over-tolerance drift exclusion

For any series containing a single cycle whose drift exceeds its frequency's tolerance, the engine either excludes the series or splits it so no detected subscription contains the bad cycle, and the outcome is deterministic.

**Validates: Requirements 3.4**

### Property 4: Merchant-key normalization identity

For any merchant description string and any noise-augmented variant (added reference numbers, abbreviations, prefixes, suffixes, case/punctuation differences), `merchantKey` produces the same key; recurring subsets within a noisy group are evaluated independently of stray group members.

**Validates: Requirements 2.1, 2.2, 2.4, 2.5**

### Property 5: Detection characterization (amounts and occurrences)

For any embedded series: (a) with per-cycle amount variation ≤ 20% and ≥ 3 occurrences it is detected, and its reported cost is the median of its amounts (hence between min and max); (b) with a single-cycle amount jump > 20%, or fewer than 3 occurrences, or no cadence-conforming run of ≥ 3, it is not detected.

**Validates: Requirements 4.1, 4.2, 4.3, 4.4, 5.1, 5.2, 5.3, 5.4**

### Property 6: Anti-false-positive exclusion

For any generated one-time purchases (1 or 2 transactions with arbitrary descriptions, dates, amounts) mixed with a valid recurring series, the engine produces no subscription for the one-time purchases.

**Validates: Requirements 5.1, 5.2, 5.4**

### Property 7: Confidence bounds and monotonicity

For any detected subscription, confidence ∈ [0.0, 1.0]; for any perfect series (zero drift, zero amount change, ≥ 4 occurrences) confidence ≥ 0.9; for any otherwise-identical edge-of-tolerance series, confidence is strictly lower.

**Validates: Requirements 6.1, 6.2, 6.3**

### Property 8: Next-payment window math

For any detected subscription, the next estimated payment date falls 28–35 days (monthly), 88–95 days (quarterly), or 360–375 days (yearly) after its last transaction, and recomputing from the same history always yields the same date.

**Validates: Requirements 7.1, 7.2, 7.4**

### Property 9: Exact frequency conversions

For any cost C > 0 (in cents) and frequency f, the monthly equivalent equals C, C/3, or C/12 (quarterly/yearly) rounded half-up to cents, and the annual equivalent equals the monthly equivalent × 12 rounded half-up to cents.

**Validates: Requirements 12.2, 16.1, 16.5**

### Property 10: Model-based totals and subset savings

For any non-empty set of detected subscriptions with mixed frequencies, the total monthly expenditure equals the half-up-cent-rounded sum of monthly equivalents; for any subset (cancellation set), estimated monthly savings equal the same rounded sum over that subset, and estimated savings depend only on the final set (any toggle order yields identical results).

**Validates: Requirements 12.4, 13.2, 13.3, 13.4, 16.3, 16.4**

### Property 11: No double counting of savings

For any app state, each subscription's cost contributes to at most one of Estimated Savings and Actual Savings (exorcised subscriptions are excluded from expenditure totals and the cancellation set; every subscription appears in exactly one graveyard).

**Validates: Requirements 15.3, 24.2, 32.7**

### Property 12: Exorcise/restore state invariance

For any sequence of Exorcise and Restore actions ending in the same set of exorcised ids, the graveyard state, cancellation set, Actual Savings, and souls-saved counter are identical; exorcise then restore a subscription returns its state to pre-exorcise.

**Validates: Requirements 24.5, 26.1, 32.1**

### Property 13: Filter completeness

For any graveyard state and any filter setting (active, exorcised, all, or lifecycle filters), the set of displayed tombstone cards equals exactly the subscriptions whose status matches the filter.

**Validates: Requirements 28.4, 39.4, 47.2**

### Property 14: Operation-history faithfulness

For any generated sequence of Exorcise, Restore, Permanent Removal, and lifecycle operations, the Operation History contains exactly one append-ordered entry per executed operation in execution order, never collapsing or overwriting.

**Validates: Requirements 29.3, 29.5, 35.2, 35.4**

### Property 15: Lifecycle state-machine legality and invariance

For any generated sequence of transition attempts, only legal transitions (Detected → Requested → Confirmed, plus reverts Requested → Detected and Confirmed → Requested) are applied; any Detected → Confirmed jump or transition lacking its required explicit user action or acknowledgment is rejected; and any sequences ending in the same lifecycle state produce identical resulting state.

**Validates: Requirements 35.5, 35.6, 37.2, 41.1, 41.2**

### Property 16: Persistence round trips

For any graveyard, lifecycle, note, reminder, override, and preference state written to localStorage and reloaded (with the same detected subscriptions), the restored state is identical; unknown ids are dropped; a throwing localStorage leaves the app fully functional in memory.

**Validates: Requirements 21.2, 21.5, 31.5, 40.5**

### Property 17: Classification determinism and conservatism

For any payment history, the classifier produces a deterministic (category, risk, confidence) triple identical across runs and input permutations; for any generated subscription with insufficient or ambiguous evidence (short history, single amount data point, sparse dates, borderline outliers), the category is Needs Investigation.

**Validates: Requirements 17.8, 18.3, 19.3, 20.1, 20.2, 20.3, 44.4**

### Property 18: Sort selectors

For any subscription set, the graveyard sort is risk descending then classification confidence descending; payment histories are sorted date ascending with ties broken by amount then description.

**Validates: Requirements 8.2, 22.4**

### Property 19: Guidance presence per service

For any merchant in the extended KNOWN_SERVICES data, exactly one primary guidance action is presented (its Verified Cancellation URL); for any other merchant, exactly the instruction-plus-search fallback is presented.

**Validates: Requirements 34.6, 41.4**

### Property 20: Price-change record completeness

For any payment history with per-cycle amounts, every consecutive cycle pair whose rounded amounts differ yields exactly one Price Change Record (correct absolute difference and percentage change), equal-amount pairs yield none, and the rendered history lists each record exactly once, date ascending.

**Validates: Requirements 42.1, 42.2, 42.3, 42.4, 45.5, 48.2**

### Property 21: Annualized creep impact arithmetic

For any amount increase from A to B on a subscription of frequency f, the annualized creep impact equals (B − A) × periods-per-year(f) (12/4/1) rounded half-up to cents; decreases produce the corresponding negative (saving) value; a single-change history yields net impact equal to that change's annualized effect.

**Validates: Requirements 43.1, 43.2, 43.3, 43.4, 48.1**

### Property 22: Renewal projection determinism and window math

For any detected subscription with drift within tolerance and one missing cycle, projected renewal dates are deterministic, consistent with the detected frequency and observed drift, within the 90-day horizon; Radar Warnings fire exactly when a projected date is within the lead time; for any sequence of lead-time changes ending at the same value, the active warnings are identical.

**Validates: Requirements 46.2, 46.3, 46.6, 48.3, 48.4**

### Property 23: CSV round-trip (carried over)

For any list of valid transactions, `toCsv` then `parseCsv` yields an equivalent list; the detection pipeline consumes the same `Transaction[]` shape (regression).

**Validates: Requirements 9.1, 9.2, 9.3**

## Error Handling

| Case | Behavior |
|---|---|
| Over-tolerance drift / amount jump in a series (Req 3.4, 4.2) | Series excluded or split; deterministic; never crashes. |
| Empty transaction list / no detections | Empty graveyard, drain calculator zero state, radar empty state; friendly ghost-guide copy (Req 12.5, 47.6). |
| localStorage unavailable/throws (Req 31.3, 40.3) | try/catch on every read/write; app fully functional in memory; "persistence is resting in peace" guide message. |
| Unknown persisted ids on reload (Req 31.2, 40.4) | Dropped during reconciliation; costs re-derived from live detection. |
| Illegal lifecycle transition attempt (Req 35.5) | Reducer rejects via `canTransition` guard; state unchanged; UI never offers the illegal path. |
| Permanent-removal confirmation dismissed (Req 26.3) | State unchanged; dialog closes. |
| Missing verified URL for merchant (Req 34.3) | Instructions + Provider Search Link fallback; never an empty guidance block. |
| Malformed CSV rows / headers | Existing v1 behavior unchanged (Req 9.1): skip-counting and funny errors. |
| Zero-cent chart slice (Req 14.5) | Slice omitted; other proportions undistorted. |
| Radar with no horizon events (Req 47.6) | Empty-state message in ghost-guide voice. |
| External link rendering (Req 34.4) | Only explicit user click; `target="_blank" rel="noopener"`; no auto-navigation or fetching by the app. |

## Testing Strategy

**Dual approach.** fast-check property tests (minimum `numRuns: 100`) for the pure pipeline (`detect`, `normalize/merchantKey`, `calc`, `classify`, `creep`, `radar`, reducer, persistence helpers with a mocked storage); example-based unit and DOM tests for UI rendering, confirmation gating, copy invariants, and edge cases. Each property test is a single test tagged `// Feature: intelligent-detection-engine, Property N: <text>`. Run with `npx vitest --run` (no watch).

### Generator design (fast-check)

- `fc.frequency()`: one of monthly/quarterly/yearly.
- `fc.recurringSeries({minCycles: 3})`: start date (2020–2030), frequency, per-cycle signed drift sampled within `[-T_f, T_f]`, amounts in cents with per-cycle variation ≤ 20% (paired invalid generator: drift beyond band, or one > 20% jump, or 1–2 cycles). Dates computed via `addMonths`/`addQuarters`/`addYears` so validity holds by construction.
- `fc.noiseTransactions()`: 0–20 random transactions from a disjoint description alphabet.
- `fc.merchantNoise()`: base description plus random reference numbers, prefixes, suffixes, case/punctuation transforms.
- `fc.subscriptionSet()`: generated mixed-frequency subscription sets for calc/classify properties.
- `fc.subsetToggleSeq()`: sequences of toggle actions ending in a target set.
- `fc.operationSeq()`: interleaved exorcise/restore/remove/lifecycle action sequences.
- `fc.transitionSeq()`: legal and illegal lifecycle transition attempts with/without acknowledgment.
- `fc.lifecycleFilter()` / `fc.graveyardState()`: for completeness properties.
- `fc.amountPair()`: A, B in cents for creep-arithmetic properties.
- Permutations via `fc.shuffle` for Property 1.

### Test files

| File | Properties | Notes |
|---|---|---|
| `tests/properties/detect.permutation.test.ts` | P1 | extended: compare full enriched output |
| `tests/properties/detect.frequency.test.ts` | P2, P3, P5, P6, P8 | generators for cadences/drift |
| `tests/properties/merchant-key.test.ts` | P4 | normalization identity |
| `tests/properties/detect.confidence.test.ts` | P7 | paired perfect/edge generators |
| `tests/properties/calc.permutation.test.ts` | P9, P10, P11 | model-based totals, subsets, no double counting |
| `tests/properties/calc.toggles.test.ts` | P10 (idempotence) | toggle sequences |
| `tests/properties/graveyard.permutation.test.ts` | P12, P13, P14 | reducer properties |
| `tests/properties/lifecycle.permutation.test.ts` | P15 | state-machine legality |
| `tests/properties/persistence.roundtrip.test.ts` | P16 | mocked localStorage, throwing storage |
| `tests/properties/classify.permutation.test.ts` | P17, P18 | determinism, conservatism, sorts |
| `tests/properties/cancel-assistant.permutation.test.ts` | P19 | guidance presence over KNOWN_SERVICES |
| `tests/properties/creep-radar.permutation.test.ts` | P20, P21, P22 | record completeness, arithmetic, projections, lead-time idempotence |
| `tests/properties/csv.roundtrip.test.ts` | P23 | regression, unchanged from v1 |
| `tests/unit/` `detect.test.ts`, `calc.test.ts`, `classify.test.ts`, `creep.test.ts`, `radar.test.ts` | per-rule triggers, exact cent values, rounding ties (0.005, 10.995), priority pairs, edge tolerances | example-based |
| `tests/unit/graveyard.test.tsx` | exorcise/restore round trip, confirmation gating (dismiss unchanged), filter behavior, copy invariants (in-app-only disclosure, estimate labels, acknowledgment gating) | jsdom + testing-library |
| `tests/unit/cancel-assistant.test.tsx` | lifecycle transitions/reverts, confirmed→exorcise hand-off, notes/reminders due rendering, URL rendering with `target="_blank" rel="noopener"` | jsdom |
| `tests/unit/components.test.tsx` | tombstone card fields, category badges, drain dashboard, radar empty state, charts (CSS/SVG structure) | jsdom |
| SMOKE checks | no chart/state libs in `package.json` deps; no `fetch`/XHR outside static-asset load (grep + CSP meta `connect-src 'self'`); persisted payloads contain no transaction data (schema assertion on saved objects) | build-time |

### Requirement coverage notes

- UI display criteria (6.5, 7.3-UI, 8.1, 8.3, 13.1, 13.5, 14.1–14.2, 22.1–22.3, 25.x, 27.x, 28.1–28.3, 30.x, 33.x, 36.x, 38.x-UI, 39.1/39.3, 43.5, 45.1–45.4, 46.5, 47.1/47.6): example/DOM tests asserting presence and behavior.
- Safety invariants (10, 37.1, 37.5, 47.5): smoke/static checks + payload-shape tests.
- Meta test-suite requirements (11, 16, 23, 32, 41, 48) are satisfied by this suite itself.
