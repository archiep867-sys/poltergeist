# Requirements Document

## Introduction

The Ghost Guide Onboarding feature upgrades Poltergeist's existing static Ghost Guide into an interactive, 7-step walkthrough that teaches new users what a zombie subscription is, how to upload their bank statement, and how to exorcise their first subscription. The tour is non-blocking and fully skippable. It also introduces contextual first-use tooltips on key UI elements and an achievement badge system that rewards first upload, first exorcise, and completing the full tour. All state (tour completion, tooltip suppression, earned badges) is persisted in `localStorage` under the key `poltergeist.onboarding`. No new external libraries are added; no user data leaves the browser.

## Glossary

- **Onboarding_Tour**: The 7-step interactive walkthrough managed by the OnboardingGuide component.
- **Tour_Step**: One entry in the Onboarding_Tour sequence, containing a ghost speech bubble, an optional target-element selector for the spotlight ring, and navigation controls.
- **Spotlight**: A CSS `box-shadow` ring added to the target element of a Tour_Step via a class toggle, visually highlighting it without JS DOM manipulation outside the React component tree.
- **Progress_Indicator**: The "Step N of 7" text visible throughout the Onboarding_Tour.
- **OnboardingGuide**: The new React component that owns tour state and renders the overlay, Tour_Step display, and Progress_Indicator.
- **OnboardingStep**: The React component that renders a single Tour_Step (speech bubble, back/next buttons, skip button).
- **AchievementToast**: The React component that briefly displays an earned badge notification.
- **Tooltip**: A single-sentence contextual hint shown exactly once per session on first interaction with a key UI element (CSV upload zone, Investigate button, Exorcise button). Suppressed after the first display.
- **Achievement**: A named badge earned by completing a key action (first upload, first exorcise, full tour). Stored in `localStorage` under `poltergeist.onboarding`.
- **Onboarding_State**: The object stored in `localStorage` at key `poltergeist.onboarding`, containing tour-completion status, tooltip-seen flags, and earned achievement ids.
- **Sample_CSV**: The built-in CSV string exported from `src/lib/sample.ts`, used at Tour_Step 3 when no user data has been uploaded.

## Requirements

### Requirement 1: Onboarding Tour Activation and Persistence

**User Story:** As a first-time user, I want an interactive tour to start automatically on my first visit, so that I understand how Poltergeist works without reading a manual.

#### Acceptance Criteria

1. WHEN the Poltergeist app loads and `poltergeist.onboarding` in `localStorage` does not contain a `tourCompleted: true` flag, THE OnboardingGuide SHALL automatically start the Onboarding_Tour from Tour_Step 1.
2. WHEN the Poltergeist app loads and `poltergeist.onboarding` contains `tourCompleted: true`, THE OnboardingGuide SHALL not start the Onboarding_Tour automatically and SHALL show only a "Replay tour" button.
3. WHEN the user completes Tour_Step 7 (Completion), THE OnboardingGuide SHALL write `tourCompleted: true` into `poltergeist.onboarding` in `localStorage`.
4. WHEN the user clicks the Skip Tour button at any Tour_Step, THE OnboardingGuide SHALL write `tourCompleted: true` into `poltergeist.onboarding` in `localStorage` and dismiss the tour immediately.
5. IF `localStorage` is unavailable, THEN THE OnboardingGuide SHALL start the tour as though it is a first visit and suppress all persistence writes without throwing an error or blocking the app.

### Requirement 2: Tour Step Navigation and Progress

**User Story:** As a user in the tour, I want back, next, and skip controls plus a progress indicator, so that I can move through the tour at my own pace and bail out at any time.

#### Acceptance Criteria

1. WHEN the Onboarding_Tour is active, THE Progress_Indicator SHALL display "Step N of 7" where N is the current 1-based step index.
2. WHEN the user clicks the Next button on a Tour_Step that is not the final step, THE OnboardingGuide SHALL advance to the next Tour_Step.
3. WHEN the user clicks the Back button on a Tour_Step that is not the first step, THE OnboardingGuide SHALL return to the previous Tour_Step.
4. THE OnboardingGuide SHALL not render a Back button on Tour_Step 1.
5. THE OnboardingGuide SHALL not render a Next button on Tour_Step 6 (Exorcise) until the user has clicked Exorcise on at least one Subscription.
6. WHEN the Onboarding_Tour is active, THE OnboardingGuide SHALL render a Skip Tour button on every Tour_Step except Tour_Step 7 (Completion).
7. THE OnboardingStep SHALL display the ghost speech-bubble text and optional explanatory body text for the current Tour_Step.

### Requirement 3: Step Content and Sample Data Auto-Load

**User Story:** As a user at Tour_Step 3, I want to see real subscription detection happen, so that I understand what the app does before uploading my own data.

#### Acceptance Criteria

1. WHEN the tour reaches Tour_Step 3 (Detection Demo) and no user data has been uploaded (the app's transaction list is empty), THE OnboardingGuide SHALL automatically load the Sample_CSV through the existing `parseCsv` and dispatch pipeline without modifying `src/lib/sample.ts`, `src/lib/csv.ts`, or `src/state/reducer.ts`.
2. WHEN the tour reaches Tour_Step 3 and the user has already uploaded their own data (the transaction list is non-empty), THE OnboardingGuide SHALL use the existing data and not load the Sample_CSV.
3. WHEN Sample_CSV is auto-loaded at Tour_Step 3, THE OnboardingGuide SHALL display a Ghost Guide message indicating that sample data has been loaded (e.g. "I summoned some sample subscriptions so you can see how this works. Feel free to upload your own later.").

### Requirement 4: Spotlight Highlighting

**User Story:** As a user following the tour, I want the relevant UI element highlighted at each step, so that I know exactly what the guide is talking about.

#### Acceptance Criteria

1. WHEN a Tour_Step has a defined target element, THE OnboardingGuide SHALL add a CSS class `ob-spotlight` to that element, which applies a `box-shadow` ring (pumpkin-orange, 0 0 0 4px) around it via CSS only.
2. WHEN the user navigates away from a Tour_Step that had a spotlight, THE OnboardingGuide SHALL remove the `ob-spotlight` class from the previously highlighted element.
3. WHEN a Tour_Step has no defined target element, THE OnboardingGuide SHALL not add `ob-spotlight` to any element.
4. THE OnboardingGuide SHALL apply the spotlight ring exclusively via class toggle on the React element ref; it SHALL NOT use `document.querySelector` or any direct DOM manipulation outside the React component tree.

### Requirement 5: Contextual First-Use Tooltips

**User Story:** As a user who skipped or completed the tour, I want a brief one-time hint when I first hover over a key UI element, so that I always know what it does.

#### Acceptance Criteria

1. WHEN the user first hovers over the CSV upload zone and `poltergeist.onboarding` does not record `tooltip_upload: true`, THE OnboardingGuide SHALL display a Tooltip with the text "Drop a CSV with date, description, and amount columns" and write `tooltip_upload: true` to `poltergeist.onboarding`.
2. WHEN the user first hovers over an Investigate button and `poltergeist.onboarding` does not record `tooltip_investigate: true`, THE OnboardingGuide SHALL display a Tooltip with the text "See the evidence panel for this subscription" and write `tooltip_investigate: true` to `poltergeist.onboarding`.
3. WHEN the user first hovers over an Exorcise button and `poltergeist.onboarding` does not record `tooltip_exorcise: true`, THE OnboardingGuide SHALL display a Tooltip with the text "Mark this subscription cancelled and count the savings" and write `tooltip_exorcise: true` to `poltergeist.onboarding`.
4. WHEN a Tooltip has already been shown in a previous session (the corresponding flag is `true` in `poltergeist.onboarding`), THE OnboardingGuide SHALL suppress the Tooltip permanently for that element.
5. THE OnboardingGuide SHALL suppress all Tooltips for a UI element while the Onboarding_Tour is active and that element is the current spotlight target, to avoid visual overlap.

### Requirement 6: Interactive Exorcise Step

**User Story:** As a user at Tour_Step 6, I want the guide to wait for me to click Exorcise rather than auto-advancing, so that I practice the action myself.

#### Acceptance Criteria

1. WHILE the Onboarding_Tour is at Tour_Step 6 (Exorcise), THE OnboardingGuide SHALL listen for any `EXORCISE` action dispatched to the app state and treat it as the user completing Tour_Step 6.
2. WHEN the user dispatches an `EXORCISE` action while at Tour_Step 6, THE OnboardingGuide SHALL automatically advance to Tour_Step 7 (Completion) and display a congratulatory Ghost Guide message.
3. THE OnboardingGuide SHALL not advance from Tour_Step 6 to Tour_Step 7 by any means other than the user clicking Exorcise on a Subscription or clicking Skip Tour.

### Requirement 7: Achievements

**User Story:** As a user, I want to earn achievement badges for key actions, so that completing the tour feels rewarding.

#### Acceptance Criteria

1. WHEN the user uploads a bank statement CSV for the first time and `poltergeist.onboarding` does not record `achievement_first_upload`, THE OnboardingGuide SHALL grant the "First Upload" badge and write `achievement_first_upload: true` to `poltergeist.onboarding`.
2. WHEN the user exorcises a Subscription for the first time and `poltergeist.onboarding` does not record `achievement_first_exorcise`, THE OnboardingGuide SHALL grant the "First Exorcism" badge and write `achievement_first_exorcise: true` to `poltergeist.onboarding`.
3. WHEN the user advances past Tour_Step 7 (Completion) and `poltergeist.onboarding` does not record `achievement_tour_complete`, THE OnboardingGuide SHALL grant the "Ghost Hunter" badge and write `achievement_tour_complete: true` to `poltergeist.onboarding`.
4. WHEN an Achievement is granted, THE AchievementToast SHALL display the badge name and a short cheeky description for 3 seconds and then dismiss automatically.
5. THE AchievementToast SHALL not block any user interaction while visible; it SHALL render at a fixed screen position (top-right corner).
6. WHEN an Achievement has already been recorded in `poltergeist.onboarding`, THE OnboardingGuide SHALL not grant the same Achievement again, regardless of how many times the action is performed.

### Requirement 8: Replay and Non-Blocking Dismissal

**User Story:** As a returning user, I want to replay the tour at will and dismiss it at any time, so that the guide never traps me in a workflow I don't want.

#### Acceptance Criteria

1. WHEN `poltergeist.onboarding` contains `tourCompleted: true` and the user clicks the "Replay tour" button, THE OnboardingGuide SHALL reset the tour to Tour_Step 1 and clear `tourCompleted` from `poltergeist.onboarding`.
2. WHEN the Onboarding_Tour is active, THE app SHALL remain fully interactive behind the tour overlay; no Poltergeist feature SHALL be blocked or disabled by the tour.
3. WHEN the user interacts with the app directly (uploads a file, clicks Exorcise) while the tour is active on a step other than Tour_Step 6, THE OnboardingGuide SHALL not interfere with or override that action.
4. WHEN the user dismisses the tour via Skip Tour or completion, THE OnboardingGuide SHALL remove all spotlight rings and tooltip overlays from the UI immediately.

### Requirement 9: Onboarding State Schema and Storage Safety

**User Story:** As a developer, I want a well-defined localStorage schema for onboarding state, so that tour, tooltip, and achievement state can be loaded, merged, and cleared reliably.

#### Acceptance Criteria

1. THE Onboarding_State stored at `poltergeist.onboarding` SHALL be a JSON object with optional boolean fields: `tourCompleted`, `tooltip_upload`, `tooltip_investigate`, `tooltip_exorcise`, `achievement_first_upload`, `achievement_first_exorcise`, `achievement_tour_complete`.
2. WHEN reading `poltergeist.onboarding` and the stored value fails JSON parsing or is not an object, THE OnboardingGuide SHALL treat the state as empty (all fields false) and overwrite the corrupted entry on the next write.
3. WHEN writing to `poltergeist.onboarding`, THE OnboardingGuide SHALL merge the new fields into the existing object rather than overwriting the entire key, so that a tooltip write does not erase an achievement flag.
4. FOR ALL sequences of onboarding state writes (any order of tour completion, tooltip seen, and achievement grant events), the final `poltergeist.onboarding` object SHALL contain exactly the fields that were written and no field written as `true` SHALL revert to `false` or be deleted by a subsequent write (monotone accumulation property).

### Requirement 10: Tour Step Definitions and Schema Integrity

**User Story:** As a developer, I want each tour step defined as a plain data object, so that adding or reordering steps requires only a data change with no logic edits.

#### Acceptance Criteria

1. THE `src/lib/onboarding.ts` module SHALL export a `TOUR_STEPS` array of exactly 7 `TourStep` objects, each containing: a unique numeric `id` (1–7), a non-empty `title` string, a non-empty `speechBubble` string, an optional `bodyText` string, an optional `spotlightTarget` string (a React ref key or CSS selector hint used by OnboardingGuide), and a boolean `waitForAction` flag.
2. THE `TOUR_STEPS` array SHALL contain exactly one step with `waitForAction: true` (Tour_Step 6, Exorcise).
3. WHEN `TOUR_STEPS` is loaded, every step's `speechBubble` text SHALL be non-empty and SHALL follow the spooky-but-friendly tone (no shaming or frightening language).
4. THE `src/lib/onboarding.ts` module SHALL export helper functions: `loadOnboardingState()`, `saveOnboardingState(partial)`, and `getAchievementDefs()`, each with deterministic, pure-function behavior testable without a DOM.
