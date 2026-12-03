# Design Document — Ghost Guide Onboarding

## Overview

This feature upgrades Poltergeist's static Ghost Guide into an interactive 7-step onboarding tour with spotlights, contextual first-use tooltips, and achievement badges. The implementation is entirely additive: no existing files outside `src/styles/theme.css` and `src/App.tsx` are modified in any breaking way, and no new external libraries are introduced. Tour state lives in a local `useReducer` inside `OnboardingGuide`; the existing `AppContext` reducer is read (via `useApp`) but never changed.

### Key non-goals

- No changes to `src/lib/sample.ts`, `src/lib/csv.ts`, `src/lib/detect.ts`, or `src/state/reducer.ts`.
- No changes to `src/components/GhostGuide.tsx` that break its existing API.
- No backend, no analytics, no network requests.
- No new npm dependencies.

### Design decisions

| Decision | Choice | Rationale |
|---|---|---|
| Tour state location | Local `useReducer` in `OnboardingGuide` | The tour is UI-only; polluting the app reducer with onboarding actions couples two unrelated concerns. Local state is easier to test and reset. |
| Spotlight technique | CSS `box-shadow` ring via a React `ref` + class toggle | Avoids `document.querySelector`; the ref is passed down from `OnboardingGuide` via context so spotlight targets are components that opt-in by accepting `spotlightRef`. |
| Step definitions | Plain data array in `src/lib/onboarding.ts` | Keeps logic (OnboardingGuide) separate from content; a content author can add/reorder steps without touching React code. |
| localStorage merge | Read-merge-write pattern | Prevents a tooltip write from wiping an achievement flag; monotone accumulation property is trivially testable. |
| Achievement toast | Fixed-position, `pointer-events: none` | Never blocks interaction (Req 8.2); auto-dismisses after 3 s via `setTimeout`. |
| Exorcise detection at step 6 | Subscribe to AppContext `exorcised` map changes | The tour reducer watches `state.exorcised`; when the size of the exorcised set increases while at step 6, it advances. No new action type needed. |

---

## Module Layout (new files only)

```
src/
  components/
    OnboardingGuide.tsx      # tour controller, owns OnboardingContext
    OnboardingStep.tsx       # renders one step (bubble, nav, spotlight wiring)
    AchievementToast.tsx     # timed badge notification
  lib/
    onboarding.ts            # TOUR_STEPS, OnboardingState, localStorage helpers,
                             # achievement defs
src/styles/theme.css         # append ob-* classes (existing file, additive only)
tests/
  unit/
    onboarding.test.ts       # unit tests for onboarding.ts helpers
  unit/
    onboarding.interaction.test.tsx  # step progression, exorcise detection
```

---

## Architecture

The feature is structured as an additive overlay layer. `OnboardingGuide` mounts alongside the existing `GhostGuide` and `AppProvider` in `App.tsx`. It reads from `AppContext` without writing to it except to auto-load Sample_CSV at step 3 via `dispatch(SET_TRANSACTIONS)`. All tour-specific state lives in `OnboardingGuide`'s local `useReducer`. The spotlight mechanism wires React refs through an `OnboardingContext` so existing components can opt in without coupling to tour logic. The localStorage helper module (`onboarding.ts`) is a pure utility with no React dependency, making it testable in isolation.

---

## Components and Interfaces

### `OnboardingGuide` (tour controller)

The root onboarding component. Mounted once inside `App.tsx` alongside `GhostGuide`. It:

1. Reads `AppContext` (read-only: `state.transactions.length`, `state.exorcised`, `dispatch` for auto-loading Sample_CSV).
2. Owns a local `useReducer<OnboardingTourState, OnboardingAction>` (see below).
3. Provides `OnboardingContext` to children so `OnboardingStep` can call `dispatch` without prop drilling.
4. Renders:
   - `<OnboardingStep>` when the tour is active.
   - A "Replay tour" button when `tourCompleted` is true and the tour is not active.
   - `<AchievementToast>` for each pending badge.
5. Watches `AppContext.state` via `useEffect` for:
   - New transactions (triggers `first_upload` achievement check).
   - New exorcised ids (triggers `first_exorcise` achievement check and step-6 auto-advance).
6. Auto-loads Sample_CSV at step 3 by calling `parseCsv(SAMPLE_CSV)` and dispatching `SET_TRANSACTIONS` to `AppContext.dispatch`, only when `state.transactions.length === 0`.

### `OnboardingStep` (step display)

Stateless beyond consuming `OnboardingContext`. Renders:
- Ghost speech bubble (`ob-speech-bubble`).
- Optional body text (`ob-body-text`).
- `<progress>` or text indicator: "Step N of 7" (`ob-progress`).
- Back button (hidden on step 1).
- Next button (hidden on step 6 when `waitingForExorcise` is true; hidden on step 7).
- Skip Tour button (hidden on step 7).
- When step 7: a "Replay tour" / "Done" pair of buttons.

The spotlight is applied by `OnboardingGuide` via a `spotlightRef` passed through context; `OnboardingStep` does not touch refs directly.

### `AchievementToast` (badge notification)

Props: `achievement: AchievementDef | null`, `onDismiss: () => void`.

- Renders at `position: fixed; top: 1rem; right: 1rem` with `pointer-events: none` (Req 7.5).
- When `achievement` is non-null, starts a 3-second `setTimeout` and calls `onDismiss` on expiry (Req 7.4).
- Uses `role="status"` and `aria-live="polite"` for accessibility.
- CSS class `ob-achievement-toast`.

---

## Data Models

```ts
// src/lib/onboarding.ts

export type TourStep = {
  id: number;
  title: string;
  speechBubble: string;
  bodyText?: string;
  spotlightTarget?: string;
  waitForAction: boolean;
};

export type OnboardingState = {
  tourCompleted?: boolean;
  tooltip_upload?: boolean;
  tooltip_investigate?: boolean;
  tooltip_exorcise?: boolean;
  achievement_first_upload?: boolean;
  achievement_first_exorcise?: boolean;
  achievement_tour_complete?: boolean;
};

export type AchievementDef = {
  id: keyof Pick<OnboardingState,
    'achievement_first_upload' |
    'achievement_first_exorcise' |
    'achievement_tour_complete'>;
  name: string;
  description: string;
  emoji: string;
};

// src/components/OnboardingGuide.tsx — local to component, not exported

type OnboardingTourState = {
  active: boolean;
  currentStep: number;         // 1–7
  waitingForExorcise: boolean;
  pendingAchievement: AchievementDef | null;
};

type OnboardingAction =
  | { type: 'START' }
  | { type: 'NEXT' }
  | { type: 'BACK' }
  | { type: 'SKIP' }
  | { type: 'EXORCISE_DETECTED' }
  | { type: 'SHOW_ACHIEVEMENT'; achievement: AchievementDef }
  | { type: 'DISMISS_ACHIEVEMENT' };
```

---

## Step Definitions Schema

Defined in `src/lib/onboarding.ts` as `TOUR_STEPS: TourStep[]`.

```ts
export type TourStep = {
  id: number;             // 1–7, unique
  title: string;          // short heading displayed above bubble
  speechBubble: string;   // ghost narrator text (spooky-but-friendly)
  bodyText?: string;      // optional supplementary paragraph
  spotlightTarget?: string; // ref key: 'uploadZone' | 'gravestoneList' | 'exorciseButton' | 'soulsSaved' | null
  waitForAction: boolean; // true only on step 6
};
```

### TOUR_STEPS content

| id | title | spotlightTarget | waitForAction |
|----|-------|-----------------|---------------|
| 1 | Welcome | — | false |
| 2 | Upload your statement | `'uploadZone'` | false |
| 3 | Detection demo | `'gravestoneList'` | false |
| 4 | Understanding classifications | `'gravestoneList'` | false |
| 5 | The Ghost Detective | `'gravestoneList'` | false |
| 6 | Exorcise one! | `'exorciseButton'` | true |
| 7 | Haunting complete | `'soulsSaved'` | false |

Step speech-bubble text summary (full text in `onboarding.ts`):

1. **Welcome** — "Boo! Poltergeist hunts zombie subscriptions — charges that keep rising from the grave month after month..."
2. **Upload** — "Your bank statement is a CSV with three columns: date, description, and amount. Drag it onto the upload zone..."
3. **Detection Demo** — "Watch closely... I'm summoning some sample subscriptions right now. See how I group charges that repeat each month..."
4. **Classification** — "Every zombie has a personality. Active ones charge the same amount every month. Potentially Forgotten ones have been quiet lately. Price Increased ones cost more than they used to..."
5. **Ghost Detective** — "Spot the Investigate button on a gravestone? Click it to see the evidence panel: every transaction that makes me suspect this charge is recurring..."
6. **Exorcise** — "Here's the moment of truth. Click Exorcise on any subscription to banish it forever and claim back those coins..."
7. **Completion** — "You did it! 🎉 The graveyard is quieter now. Check the Souls Saved counter — that's real money back in your pocket..."

---

## Local Tour State

```ts
// Inside OnboardingGuide — not exported to AppContext

type OnboardingTourState = {
  active: boolean;           // is the tour overlay visible?
  currentStep: number;       // 1–7
  waitingForExorcise: boolean; // true while at step 6 and no exorcise has fired
  pendingAchievement: AchievementDef | null; // queued toast
};

type OnboardingAction =
  | { type: 'START' }
  | { type: 'NEXT' }
  | { type: 'BACK' }
  | { type: 'SKIP' }
  | { type: 'EXORCISE_DETECTED' }
  | { type: 'SHOW_ACHIEVEMENT'; achievement: AchievementDef }
  | { type: 'DISMISS_ACHIEVEMENT' };
```

Reducer rules (pure function, fully testable):
- `START` → `active: true, currentStep: 1, waitingForExorcise: false`.
- `NEXT` on step < 6 → increment step.
- `NEXT` on step 6 → no-op if `waitingForExorcise`; otherwise increment.
- `EXORCISE_DETECTED` while `active && currentStep === 6` → `currentStep: 7, waitingForExorcise: false`.
- `BACK` on step > 1 → decrement step.
- `SKIP` → `active: false`; persist `tourCompleted: true`.
- Completing step 7 (`NEXT` on step 7) → `active: false`; persist `tourCompleted: true`; queue `achievement_tour_complete` if not already earned.

---

## localStorage Schema

Key: `poltergeist.onboarding`

```ts
export type OnboardingState = {
  tourCompleted?: boolean;
  tooltip_upload?: boolean;
  tooltip_investigate?: boolean;
  tooltip_exorcise?: boolean;
  achievement_first_upload?: boolean;
  achievement_first_exorcise?: boolean;
  achievement_tour_complete?: boolean;
};
```

### Helper functions (`src/lib/onboarding.ts`)

```ts
export function loadOnboardingState(): OnboardingState
export function saveOnboardingState(partial: Partial<OnboardingState>): void
export function getAchievementDefs(): AchievementDef[]
```

`loadOnboardingState`: reads and JSON-parses `poltergeist.onboarding`. On any error or non-object result, returns `{}`. Always returns an object (never throws, never returns null).

`saveOnboardingState(partial)`: reads the current stored object (empty on failure), merges `partial` into it with `{ ...existing, ...partial }`, and writes the result back as JSON. Never deletes existing keys. Swallows `localStorage` errors (private mode support, Req 1.5).

`getAchievementDefs()`: returns the static array of `AchievementDef` objects; deterministic and pure.

```ts
export type AchievementDef = {
  id: keyof Pick<OnboardingState,
    'achievement_first_upload' |
    'achievement_first_exorcise' |
    'achievement_tour_complete'>;
  name: string;         // "First Upload"
  description: string;  // "You faced the spreadsheet and survived."
  emoji: string;        // "📂" / "⚰️" / "🏆"
};
```

---

## Spotlight CSS Technique

The spotlight is a `box-shadow` ring on the target element. No JS touches elements outside the React tree.

**Mechanism:**

1. `OnboardingGuide` maintains a `Map<string, React.RefObject<HTMLElement>>` called `spotlightRefs`, populated when child components register themselves via `useOnboardingSpotlight(key)` (a custom hook exported from `OnboardingGuide`).
2. When the current step changes, `OnboardingGuide` runs a `useEffect` that:
   - Removes `ob-spotlight` from the previously active ref.
   - Adds `ob-spotlight` to the ref matching the new step's `spotlightTarget`.
3. On tour end (SKIP or complete), removes `ob-spotlight` from all refs.

**Registration hook:**

```ts
// exported from OnboardingGuide or a new context file
export function useOnboardingSpotlight(key: string): React.RefObject<HTMLElement>
```

Existing components (`UploadPanel`, `GravestoneList`, `GravestoneCard`, `SoulsSavedCounter`) call `useOnboardingSpotlight` with the matching key to opt in. This avoids `document.querySelector` entirely (Req 4.4).

**CSS (appended to theme.css):**

```css
/* ob-spotlight: pumpkin-orange focus ring for onboarding tour */
.ob-spotlight {
  box-shadow: 0 0 0 4px var(--pumpkin), 0 0 0 7px rgba(255, 140, 26, 0.25);
  border-radius: 4px;
  transition: box-shadow 0.2s ease;
  position: relative;
  z-index: 10;
}
```

---

## Achievement System

Achievements are checked in `OnboardingGuide` via `useEffect` hooks watching `AppContext.state`:

| Achievement id | Trigger | Condition |
|---|---|---|
| `achievement_first_upload` | `state.transactions.length` changes from 0 to > 0 | flag not yet set |
| `achievement_first_exorcise` | `Object.keys(state.exorcised).length` changes from 0 to > 0 | flag not yet set |
| `achievement_tour_complete` | Tour reducer reaches SKIP on step 7 | flag not yet set |

On trigger: `saveOnboardingState({ [id]: true })`, then dispatch `SHOW_ACHIEVEMENT` to the tour reducer, which sets `pendingAchievement`. `AchievementToast` renders and auto-dismisses after 3 s.

---

## Data Flow

```mermaid
flowchart TD
    A[App.tsx] --> B[AppProvider]
    A --> C[OnboardingGuide]
    C -->|reads state.transactions, state.exorcised| B
    C -->|dispatch SET_TRANSACTIONS for sample| B
    C --> D[OnboardingStep]
    C --> E[AchievementToast]
    D -->|NEXT / BACK / SKIP| C
    C -->|saveOnboardingState| F[localStorage poltergeist.onboarding]
    C -->|useOnboardingSpotlight refs| G[UploadPanel / GravestoneList / GravestoneCard / SoulsSavedCounter]
```

---

## Correctness Properties

*A property is a characteristic that holds true across all valid executions. These properties are tested with Vitest unit and interaction tests (no fast-check needed here: the input spaces are small and the logic is enumerable).*

### Property 1: Tour step sequencing is bounded

For any sequence of `NEXT` and `BACK` actions applied to the tour reducer starting from `START`, the `currentStep` value is always in the range [1, 7] and never decrements below 1 or increments above 7.

**Validates: Requirements 2.2, 2.3, 2.4**

### Property 2: Onboarding state is monotone-accumulating

For any sequence of `saveOnboardingState(partial)` calls in any order, the resulting `poltergeist.onboarding` object contains every field that was written as `true` during the sequence; no field written as `true` is subsequently absent or `false`.

**Validates: Requirements 9.4**

### Property 3: Step 6 does not advance without exorcise

For any sequence of `NEXT` actions applied to the tour reducer while `currentStep === 6` and `waitingForExorcise === true`, `currentStep` remains 6 until `EXORCISE_DETECTED` is dispatched.

**Validates: Requirements 2.5, 6.1, 6.3**

### Property 4: Achievements are granted at most once

For any sequence of `EXORCISE_DETECTED` or upload-trigger events, an achievement is granted (i.e., `saveOnboardingState` is called with its flag) exactly once, even when the triggering action occurs multiple times.

**Validates: Requirements 7.1, 7.2, 7.3, 7.6**

### Property 5: Corrupted storage does not crash the app

For any value stored at `poltergeist.onboarding` (including non-JSON strings, `null`, arrays, and empty string), `loadOnboardingState()` returns a plain object (never throws, never returns `null`) and `saveOnboardingState` overwrites the corrupted entry without throwing.

**Validates: Requirements 1.5, 9.2**

### Property 6: Spotlight ref-key uniqueness

The `TOUR_STEPS` array contains no two steps with the same non-null `spotlightTarget` value pointing to the same ref key simultaneously, ensuring that the class-toggle mechanism always targets exactly one element per step.

**Validates: Requirements 4.1**

### Property 7: TOUR_STEPS schema integrity

`TOUR_STEPS` has exactly 7 elements; every element has a non-empty `speechBubble`; exactly one element has `waitForAction: true`; ids form the set {1, 2, 3, 4, 5, 6, 7}.

**Validates: Requirements 10.1, 10.2, 10.3**

---

## Error Handling

| Case | Behavior |
|---|---|
| `localStorage` unavailable (private mode, quota exceeded) | `loadOnboardingState` returns `{}`; `saveOnboardingState` swallows the error. Tour works in memory only. |
| Corrupted `poltergeist.onboarding` JSON | Treated as empty; overwritten on next write. |
| `parseCsv(SAMPLE_CSV)` returns `{ ok: false }` at step 3 | Ghost Guide message: "Even my sample is haunted. That's embarrassing. Try uploading your own CSV." Tour continues to step 4. |
| Spotlight ref not found (component not mounted) | The `useEffect` guard checks `ref.current !== null` before toggling the class; no error thrown. |
| `AchievementToast` unmounted before timeout fires | `clearTimeout` in a cleanup function prevents the callback from calling `onDismiss` on an unmounted component. |

---

## Testing Strategy

All tests use Vitest. Property tests use fast-check only where the input space is large; the onboarding logic is small and enumerable, so example-based tests cover the properties above.

### Unit tests (`tests/unit/onboarding.test.ts`)

- `loadOnboardingState` with valid JSON, corrupted JSON, missing key, `null`, array, non-object — covers Property 5.
- `saveOnboardingState` merge order: write `{tourCompleted: true}`, then write `{tooltip_upload: true}` → result has both fields (Property 2).
- `saveOnboardingState` monotonicity: write `{achievement_first_upload: true}`, then write `{tourCompleted: true}` → first field still present (Property 2).
- `getAchievementDefs` returns array with exactly 3 elements, each with non-empty `name`, `description`, `emoji`.
- `TOUR_STEPS` schema: 7 steps, non-empty bubbles, exactly one `waitForAction: true`, ids 1–7 (Property 7).

### Tour reducer unit tests (`tests/unit/onboarding.test.ts`)

- `START` → step 1, active.
- `NEXT` × 5 from step 1 → step 6; `NEXT` while `waitingForExorcise` → no advance (Property 3).
- `EXORCISE_DETECTED` at step 6 → step 7 (Property 3).
- `BACK` at step 1 → step stays 1 (Property 1).
- `NEXT` at step 7 → tour inactive.
- `SKIP` at any step → tour inactive.

### Interaction tests (`tests/unit/onboarding.interaction.test.tsx`)

- Render `OnboardingGuide` with mock `AppContext`; tour starts on first visit.
- Tour does not start when `localStorage` has `tourCompleted: true`.
- Clicking "Replay tour" resets to step 1.
- At step 3 with empty transactions: `dispatch(SET_TRANSACTIONS)` is called with parsed sample.
- At step 3 with non-empty transactions: `dispatch` is not called.
- Exorcise detection at step 6: simulate `EXORCISE` action → step advances to 7.
- Achievement toast appears after first upload trigger.
- Achievement not re-granted on second upload.
- Tooltip suppressed when flag already set.

### Commands

- `npx vitest --run` (no watch mode).
