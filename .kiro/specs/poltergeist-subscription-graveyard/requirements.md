# Requirements Document

## Introduction

Poltergeist is a haunted graveyard web app that helps users find and "exorcise" zombie subscriptions. The user uploads a bank statement CSV (columns: date, description, amount). The app detects recurring monthly charges, even when the charge date drifts by a few days, and displays each detected subscription as a gravestone card showing the subscription name, monthly cost, and how long the subscription has been charging. Each gravestone provides cancellation steps, a copyable cancellation message, and an "Exorcise" button that adds the subscription's monthly cost to a "souls saved" counter. A friendly ghost guide narrates the experience with funny messages. All processing happens in the browser; no user data is sent to any server. A "Try sample data" button loads a built-in sample CSV so anyone can test the app instantly.

## Glossary

- **Poltergeist**: The web application described in this document.
- **Bank Statement CSV**: A CSV file with a header row and columns `date`, `description`, `amount`, where each data row represents one bank transaction.
- **Transaction**: A single row of the Bank Statement CSV containing a date, a description, and an amount.
- **Recurring Monthly Charge**: A group of Transactions with the same (normalized) description and amounts that occur once per month, allowing the charge date to drift by up to 7 days from the previous cycle.
- **Date Drift**: The difference, in days, between the expected charge date (one month after the previous charge) and the actual charge date.
- **Subscription**: A detected Recurring Monthly Charge, represented in the UI as a gravestone card.
- **Gravestone Card**: The UI element displaying a Subscription's name, monthly cost, duration (how long it has been charging), cancel steps, cancellation message, and Exorcise button.
- **Souls Saved Counter**: A running total of the monthly costs of all exorcised Subscriptions, displayed in pumpkin-orange.
- **Exorcise**: The user action of marking a Subscription as cancelled, which adds its monthly cost to the Souls Saved Counter and marks the Gravestone Card as exorcised (toxic green).
- **Ghost Guide**: The in-app narrator that displays spooky-but-friendly messages throughout the user experience.
- **Sample CSV**: A built-in Bank Statement CSV bundled with the app, containing synthetic recurring and non-recurring transactions.
- **CSV Parser**: The component that parses a Bank Statement CSV file into a list of Transactions.
- **Recurrence Detector**: The component that groups Transactions into Recurring Monthly Charges.

## Requirements

### Requirement 1: CSV Upload and Parsing

**User Story:** As a user, I want to upload my bank statement CSV, so that Poltergeist can analyze my transactions.

#### Acceptance Criteria

1. WHEN the user selects a CSV file, THE Poltergeist CSV Parser SHALL read the file entirely in the browser and parse it into a list of Transactions without sending the file to any server or API.
2. WHEN a valid Bank Statement CSV (header `date,description,amount`) is provided, THE Poltergeist CSV Parser SHALL produce a list of Transactions, one per data row, each with a parsed date, description, and numeric amount.
3. IF a file is provided that is not valid CSV or lacks any required column, THEN THE Poltergeist CSV Parser SHALL display a funny error message (e.g. "That file wasn't a spreadsheet, it was a ghost. Try a CSV.") and clear the upload so the user can retry.
4. IF a data row has a date or amount that cannot be parsed, THEN THE Poltergeist CSV Parser SHALL skip that row and report the count of skipped rows to the user in a Ghost Guide message.
5. FOR ALL valid Bank Statement CSV files, parsing then printing Transactions back to CSV then parsing again SHALL produce an equivalent list of Transactions (round-trip property).
6. THE Poltergeist CSV Parser SHALL produce the same list of Transactions regardless of the order of data rows in the input file (row order invariance property).

### Requirement 2: Recurring Monthly Charge Detection

**User Story:** As a user, I want Poltergeist to detect my recurring monthly charges automatically, so that I can see which subscriptions are draining my account.

#### Acceptance Criteria

1. WHEN a parsed transaction list contains a group of at least 3 Transactions with the same normalized description and consistent amounts occurring once per month, THE Poltergeist Recurrence Detector SHALL identify the group as a Recurring Monthly Charge.
2. WHEN a monthly charge's date drifts by up to 7 days earlier or later than the expected date (one month after the previous charge), THE Poltergeist Recurrence Detector SHALL still identify the group as a Recurring Monthly Charge (date-drift tolerance property).
3. WHEN the rows of a Bank Statement CSV are reordered in any permutation, THE Poltergeist Recurrence Detector SHALL detect the same set of Recurring Monthly Charges as with the original order (row order invariance property).
4. WHEN a Transaction group occurs fewer than 3 times, THE Poltergeist Recurrence Detector SHALL exclude the group from Recurring Monthly Charges.
5. IF the amount of a nominally recurring charge varies by more than 20% between cycles, THEN THE Poltergeist Recurrence Detector SHALL exclude that group from Recurring Monthly Charges.
6. WHEN a Recurring Monthly Charge is detected, THE Poltergeist Recurrence Detector SHALL compute the monthly cost as the median amount of the group's Transactions and the duration as the time span from the first to the last Transaction of the group.
7. FOR ALL generated transaction lists containing a synthetic monthly series with date drift within 7 days, THE Poltergeist Recurrence Detector SHALL detect that series as a Recurring Monthly Charge (property-based test).

### Requirement 3: Gravestone Card Display

**User Story:** As a user, I want each detected subscription shown as a gravestone card, so that I can see what is haunting my bank account.

#### Acceptance Criteria

1. WHEN the Recurrence Detector identifies one or more Recurring Monthly Charges, THE Poltergeist UI SHALL display one Gravestone Card per Subscription, styled as a gravestone on a dark purple/near-black background.
2. THE Poltergeist UI SHALL display on each Gravestone Card the Subscription name (normalized description), monthly cost in pumpkin-orange, and duration (how long it has been charging, in months).
3. WHEN the list of Subscriptions changes, THE Poltergeist UI SHALL sort the Gravestone Cards by monthly cost in descending order.

### Requirement 4: Cancellation Steps and Copyable Cancellation Message

**User Story:** As a user, I want cancel steps and a ready-to-send cancellation message for each subscription, so that I can exorcise it without hunting for instructions.

#### Acceptance Criteria

1. WHEN a Gravestone Card is displayed, THE Poltergeist UI SHALL show the subscription's cancellation steps, with one entry per step in an ordered list.
2. WHEN the user clicks the copy button on a Gravestone Card, THE Poltergeist UI SHALL copy a pre-written cancellation message (including the subscription name) to the clipboard and confirm with a Ghost Guide message such as "Cancellation message copied. Go haunt their inbox."
3. THE Poltergeist UI SHALL provide cancellation steps for the top 20 common subscription services by name; for any other subscription, THE Poltergeist UI SHALL display generic cancellation steps (find the service's account settings or contact support).

### Requirement 5: Exorcise and Souls Saved Counter

**User Story:** As a user, I want to exorcise subscriptions and see my total savings, so that I feel the reward of cancelling them.

#### Acceptance Criteria

1. WHEN the user clicks the Exorcise button on a Gravestone Card, THE Poltergeist UI SHALL mark that Subscription as exorcised (toxic-green styling) and add its monthly cost to the Souls Saved Counter.
2. WHILE a Subscription is exorcised, THE Poltergeist UI SHALL hide the Exorcise button on its Gravestone Card and display an "exorcised" label.
3. WHEN the user clicks Exorcise on the same Subscription more than once (including after page reload in the same browser session), THE Poltergeist UI SHALL add the monthly cost to the Souls Saved Counter exactly once (idempotence property).
4. THE Poltergeist UI SHALL display the Souls Saved Counter in pumpkin-orange on every screen where Gravestone Cards are shown.

### Requirement 6: Ghost Guide Narration

**User Story:** As a user, I want a friendly ghost to narrate the experience, so that hunting zombie subscriptions is fun rather than shaming.

#### Acceptance Criteria

1. WHEN the app loads, THE Poltergeist Ghost Guide SHALL display a spooky-but-friendly welcome message (e.g. "Boo! Let's dig up the subscriptions haunting your bank account.").
2. WHEN the user completes a significant action (upload, detection, exorcise, copy), THE Poltergeist Ghost Guide SHALL display a relevant funny message, with the most recent message replacing the previous one.
3. IF the user uploads an invalid file, THEN THE Poltergeist Ghost Guide SHALL display a funny, non-shaming error message (see Requirement 1, criterion 3).
4. THE Poltergeist Ghost Guide SHALL never display a message that shames or frightens the user; all messages SHALL be cheeky and helpful.

### Requirement 7: Sample Data

**User Story:** As a visitor without a statement handy, I want a built-in sample CSV, so that I can try Poltergeist instantly.

#### Acceptance Criteria

1. WHEN the user clicks the "Try sample data" button, THE Poltergeist UI SHALL load the built-in Sample CSV and process it exactly as an uploaded Bank Statement CSV.
2. THE Poltergeist Sample CSV SHALL contain at least 3 recurring subscription series (with date drift), at least 2 non-recurring transactions, and at least 6 months of data.
3. WHEN the Sample CSV is processed, THE Poltergeist Recurrence Detector SHALL detect at least 2 Recurring Monthly Charges.

### Requirement 8: Browser-Only Privacy

**User Story:** As a user, I want all processing in my browser, so that my financial data never leaves my device.

#### Acceptance Criteria

1. THE Poltergeist app SHALL perform all parsing, detection, and UI logic entirely in the browser.
2. THE Poltergeist app SHALL make zero network requests containing user transaction data; the only external requests permitted are static asset fetches from the app's own origin during load.

### Requirement 9: Property-Based Test Suite

**User Story:** As a developer, I want property-based tests for the detection logic, so that refactors do not silently break recurrence detection.

#### Acceptance Criteria

1. WHEN the test suite runs, THE Poltergeist property-based tests (fast-check) SHALL verify that for any permutation of the rows of a valid Bank Statement CSV, the set of detected Recurring Monthly Charges is identical (row order invariance).
2. WHEN the test suite runs, THE Poltergeist property-based tests (fast-check) SHALL verify that for any generated monthly series with per-cycle date drift in the range of 0 to 7 days, the Recurrence Detector detects the series as a Recurring Monthly Charge (date-drift tolerance).
3. WHEN the test suite runs, THE Poltergeist property-based tests (fast-check) SHALL verify the CSV round-trip property (Requirement 1, criterion 5).
4. WHEN the test suite runs, THE Poltergeist property-based tests (fast-check) SHALL verify that exorcising a Subscription twice adds its cost to the Souls Saved Counter exactly once (Requirement 5, criterion 3).
5. WHEN the test suite runs, THE Poltergeist property-based tests (fast-check) SHALL verify that the number of Transactions grouped into Recurring Monthly Charges is less than or equal to the total number of Transactions (metamorphic property).
