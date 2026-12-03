# Implementation Plan: Ghost Guide Onboarding

## Overview

Add an interactive 7-step onboarding tour, contextual first-use tooltips, and an achievement badge system to Poltergeist. The implementation is fully additive: no existing lib or state files are changed. New files are `src/lib/onboarding.ts`, `src/components/OnboardingGuide.tsx`, `src/components/OnboardingStep.tsx`, and `src/components/AchievementToast.tsx`. CSS classes are appended to the existing `theme.css`. Tour state lives in a local `useReducer` inside `OnboardingGuide`; `AppContext` is read-only except for the sample-data auto-load at step 3. All persistence uses `localStorage` under the key `poltergeist.onboarding` via a read-merge-write helper.

## Tasks

- [ ] 1. Create `src/lib/onboarding.ts` — types, TOUR_STEPS, localStorage helpers, achievement defs
  - Define `TourStep`, `OnboardingState`, and `AchievementDef` types
  - Export `TOUR_STEPS: TourStep[]` with all 7 step objects (id, title, speechBubble, bodyText, spotlightTarget, waitForAction)
  - Export `loadOnboardingState(): OnboardingState` — JSON.parse with try/catch, returns `{}` on any failure, never throws
  - Export `saveOnboardingState(partial: Partial<OnboardingState>): void` — read-merge-write pattern, swallows storage errors
  - Export `getAchievementDefs(): AchievementDef[]` — returns the 3 achievement definitions (first_upload, first_exorcise, tour_complete)
  - _Requirements: 9.1, 9.2, 9.3, 9.4, 10.1, 10.2, 10.3, 10.4_

- [ ] 2. Write unit tests for `src/lib/onboarding.ts`
  - Test `loadOnboardingState` with: valid JSON, corrupted JSON, missing key, `null`, array, non-object — covers Property 5
  - Test `saveOnboardingState` merge: two sequential writes both preserve fields (Property 2)
  - Test `saveOnboardingState` monotonicity: a `true` field is never reverted by a subsequent write (Property 2)
  - Test `getAchievementDefs` returns exactly 3 entries, each with non-empty name, description, and emoji
  - Test `TOUR_STEPS`: 7 steps, non-empty speechBubble on each, exactly one `waitForAction: true`, ids are {1..7} (Property 7)
  - **Property 2: Onboarding state is monotone-accumulating — Validates: Requirements 9.4**
  - **Property 5: Corrupted storage does not crash the app — Validates: Requirements 1.5, 9.2**
  - **Property 7: TOUR_STEPS schema integrity — Validates: Requirements 10.1, 10.2, 10.3**

- [ ] 3. Implement the tour reducer and OnboardingContext
  - Define `OnboardingTourState` and `OnboardingAction` types local to `OnboardingGuide`
  - Implement `tourReducer(state, action): OnboardingTourState` covering all 7 action types (START, NEXT, BACK, SKIP, EXORCISE_DETECTED, SHOW_ACHIEVEMENT, DISMISS_ACHIEVEMENT)
  - Enforce bounds: step stays in [1, 7]; NEXT on step 6 is a no-op while `waitingForExorcise`; EXORCISE_DETECTED at step 6 → step 7
  - Export `OnboardingContext` and `useOnboardingContext()` hook
  - Export `useOnboardingSpotlight(key: string): React.RefObject<HTMLElement>` hook for opt-in spotlight registration
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 6.1, 6.2, 6.3_

- [ ] 4. Write unit tests for the tour reducer
  - START → `active: true`, `currentStep: 1`, `waitingForExorcise: false`
  - NEXT × 5 → step 6; NEXT at step 6 with `waitingForExorcise: true` → step stays 6 (Property 3)
  - EXORCISE_DETECTED at step 6 → step 7 (Property 3)
  - BACK at step 1 → step stays 1 (Property 1)
  - NEXT at step 7 → `active: false`
  - SKIP at any step → `active: false`
  - **Property 1: Tour step sequencing is bounded — Validates: Requirements 2.2, 2.3, 2.4**
  - **Property 3: Step 6 does not advance without exorcise — Validates: Requirements 2.5, 6.1, 6.3**

- [ ] 5. Create `src/components/AchievementToast.tsx`
  - Props: `achievement: AchievementDef | null`, `onDismiss: () => void`
  - Render at `position: fixed; top: 1rem; right: 1rem` with `pointer-events: none`, `role="status"`, `aria-live="polite"`
  - Start a 3-second `setTimeout` when `achievement` is non-null; call `onDismiss` on expiry
  - Clean up the timeout in a `useEffect` return to prevent stale calls on unmount
  - Apply CSS class `ob-achievement-toast`
  - _Requirements: 7.4, 7.5_

- [ ] 6. Create `src/components/OnboardingStep.tsx`
  - Consume `OnboardingContext` for current step data, stepIndex, totalSteps, waitingForExorcise, and dispatch
  - Render ghost speech bubble (`ob-speech-bubble`), optional body text (`ob-body-text`), and "Step N of 7" indicator (`ob-progress`)
  - Render Back button (hidden on step 1), Next button (hidden on step 7; disabled on step 6 when `waitingForExorcise`), Skip Tour button (hidden on step 7), Done button (shown on step 7)
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7_

- [ ] 7. Create `src/components/OnboardingGuide.tsx` — tour controller
  - Instantiate `tourReducer` via `useReducer`; provide `OnboardingContext` to children
  - On mount: call `loadOnboardingState()` and dispatch START if `tourCompleted` is not `true`
  - Render "Replay tour" button when `tourCompleted && !active`; on click clear `tourCompleted` via `saveOnboardingState` and dispatch START
  - `useEffect` on `currentStep`: add `ob-spotlight` class to the ref registered for the step's `spotlightTarget`; remove it from the previous step's target; on tour end remove all spotlight classes
  - `useEffect` for step 3 auto-load: when `currentStep === 3` and `appState.transactions.length === 0`, call `parseCsv(SAMPLE_CSV)` and dispatch `SET_TRANSACTIONS` to `AppContext`; dispatch `SET_GUIDE_MESSAGE` with the sample-data narration
  - Persist `tourCompleted: true` via `saveOnboardingState` on SKIP and when NEXT fires at step 7
  - Render `<OnboardingStep />` when `active` and `<AchievementToast />` for `pendingAchievement`
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 3.1, 3.2, 3.3, 4.1, 4.2, 4.3, 8.1, 8.2, 8.3, 8.4_

- [ ] 8. Wire spotlight opt-in to existing components
  - In `UploadPanel.tsx`: call `useOnboardingSpotlight('uploadZone')` and attach the returned ref to the upload zone container
  - In `GravestoneList.tsx`: call `useOnboardingSpotlight('gravestoneList')` and attach to the list container
  - In `GravestoneCard.tsx`: call `useOnboardingSpotlight('exorciseButton')` on the first card's Exorcise button container
  - In `SoulsSavedCounter.tsx`: call `useOnboardingSpotlight('soulsSaved')` and attach to the counter element
  - _Requirements: 4.1, 4.2, 4.4_

- [ ] 9. Implement exorcise detection at step 6
  - In `OnboardingGuide`, add a `useEffect` watching `AppContext.state.exorcised`
  - When `Object.keys(state.exorcised).length` increases and `tourState.currentStep === 6`, dispatch `EXORCISE_DETECTED` to `tourReducer`
  - _Requirements: 6.1, 6.2, 6.3_

- [ ] 10. Implement achievement detection and granting
  - Add `useEffect` watching `AppContext.state.transactions.length`: when it increases from 0 and `achievement_first_upload` is not set in `loadOnboardingState()`, call `saveOnboardingState` and dispatch `SHOW_ACHIEVEMENT`
  - Add `useEffect` watching `Object.keys(AppContext.state.exorcised).length`: when it increases from 0 and `achievement_first_exorcise` is not set, apply the same pattern
  - In the NEXT-at-step-7 and SKIP-at-step-7 paths: check and grant `achievement_tour_complete` if not already earned
  - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.6_

- [ ] 11. Implement contextual first-use tooltips
  - Add tooltip rendering in `OnboardingGuide` using an `ob-tooltip` CSS class positioned relative to the target element
  - On first hover of upload zone: check `tooltip_upload` in `loadOnboardingState()`; if unset, show tooltip and call `saveOnboardingState({ tooltip_upload: true })`
  - Repeat for Investigate button (`tooltip_investigate`) and Exorcise button (`tooltip_exorcise`)
  - Suppress all tooltips for the current spotlight target while the tour is active (Req 5.5)
  - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5_

- [ ] 12. Add `ob-*` CSS classes to `src/styles/theme.css`
  - `.ob-spotlight` — pumpkin-orange box-shadow ring (0 0 0 4px var(--pumpkin)), z-index 10, border-radius 4px, transition 0.2s ease
  - `.ob-speech-bubble` — ghost-white background, rounded corners, padding, matching ghost-guide font
  - `.ob-progress` — small ghost-white "Step N of 7" text display
  - `.ob-achievement-toast` — fixed top-right, pumpkin-orange accent, pointer-events none, fade-in/out animation
  - `.ob-tooltip` — small inline hint, ghost-white on dark background, positioned relative to its target
  - `.ob-replay-btn` — styled "Replay tour" button matching existing button conventions
  - _Requirements: 4.1, 7.4, 7.5_

- [ ] 13. Mount `OnboardingGuide` in `App.tsx`
  - Import and render `<OnboardingGuide />` inside `<AppProvider>`, alongside the existing `<GhostGuide />`
  - Confirm `GhostGuide.tsx` API is unchanged and both components coexist without conflict
  - _Requirements: 1.1, 8.2_

- [ ] 14. Write interaction tests for `OnboardingGuide`
  - Tour auto-starts on first visit (no `tourCompleted` in localStorage)
  - Tour does not start when localStorage has `tourCompleted: true`
  - Clicking "Replay tour" resets to step 1 and clears `tourCompleted`
  - Step 3 with empty transactions: `AppContext.dispatch` is called with `SET_TRANSACTIONS` containing parsed sample rows
  - Step 3 with non-empty transactions: `dispatch` is not called for `SET_TRANSACTIONS`
  - Exorcise detection: mock exorcised state change while at step 6 → step advances to 7
  - Achievement toast appears after first upload trigger; not re-granted on a second upload (Property 4)
  - Tooltip suppressed when flag already set in localStorage
  - Skip Tour persists `tourCompleted: true` and removes all spotlight classes
  - **Property 4: Achievements are granted at most once — Validates: Requirements 7.1, 7.2, 7.3, 7.6**
  - **Property 6: Spotlight ref-key uniqueness — Validates: Requirements 4.1**

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 1, "tasks": ["1"] },
    { "id": 2, "tasks": ["2", "3"] },
    { "id": 3, "tasks": ["4", "5", "6"] },
    { "id": 4, "tasks": ["7"] },
    { "id": 5, "tasks": ["8", "9", "10", "11", "12"] },
    { "id": 6, "tasks": ["13"] },
    { "id": 7, "tasks": ["14"] }
  ]
}
```

## Notes

- Tasks 2, 4, and 14 are test tasks (marked `*` optional in the prompt, but included here as first-class tasks because the properties they verify are required by Requirement 10.4 and the design's Testing Strategy).
- Task 8 touches existing component files (`UploadPanel.tsx`, `GravestoneList.tsx`, `GravestoneCard.tsx`, `SoulsSavedCounter.tsx`) but only adds `useOnboardingSpotlight` calls and ref attachments — no existing logic or props change.
- The `saveOnboardingState` merge pattern (task 1) means tasks 9, 10, and 11 can write to localStorage concurrently without clobbering each other's flags.
- If `localStorage` is unavailable, the tour runs entirely in memory; no task needs a special code path for this — it falls out of `saveOnboardingState`'s try/catch.
- CSS task 12 can be developed in parallel with tasks 7–11 once the class names are agreed in task 7.
