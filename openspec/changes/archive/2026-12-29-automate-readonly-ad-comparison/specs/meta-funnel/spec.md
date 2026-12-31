## ADDED Requirements

### Requirement: Live read-only comparison on opening

An authenticated operator opening the comparison SHALL request all available sources for the applied Shanghai interval without uploading a file. While visible the report SHALL periodically refresh, allow retry, and discard responses for stale dates. The ordinary closed dashboard and shopping flows SHALL NOT start these reads. Account-level results, verified checkout observations and click-window confirmations SHALL remain separate. Missing or stale evidence MUST NOT become an inferred match, a zero total or a live result.

#### Scenario: Date changes or unavailable source

- **WHEN** a different interval is applied while open, an old response arrives, or an upstream fails
- **THEN** only current successful inputs are shown with source status and missing comparisons are explicitly unavailable.

#### Scenario: Optional overrides

- **WHEN** a user chooses an export
- **THEN** its source is explicit and the file stays in the browser. Removing it restores the available API view.

### Requirement: Account-scoped automatic creative diagnostics

A dedicated Meta grant SHALL be checked for ads_read and absence of extra privileges except public_profile. The server SHALL use bounded GETs to the configured account for reported ads and inspect returned destinations, carousel and dynamic URLs, and URL tags without visiting destinations. The browser SHALL receive only the diagnostic projection. No API failures, unknown creatives, unpublished settings, or incomplete exports SHALL modify payment attribution. No integration may change advertising, customer or order data.

#### Scenario: Incomplete or conflicting creative

- **WHEN** an ad is missing, its links cannot be read, or its tags are inconsistent
- **THEN** show an explicit unresolved, incomplete or conflict state. Preserve valid report rows and do not disclose raw URLs, cookies or credentials.

#### Scenario: Restricted token

- **WHEN** a token is missing, invalid or has excess scope
- **THEN** avoid dependent calls and report the connection problem without a stale or simulated fallback.
