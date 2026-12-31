## ADDED Requirements

### Requirement: Read verified orders from the current management origin

The local comparison utility SHALL authenticate only at the current HTTPS management origin, require a fresh session after cutover and only read verified order summaries after authentication. It MUST NOT forward an old session or follow redirects, persist passwords, substitute offline records or represent an unavailable connection as zero matched orders.

#### Scenario: Management session expired

- **WHEN** the authenticated order read fails
- **THEN** mark the OFFY source unavailable, suppress OFFY comparisons and retain other successful sources independently.

### Requirement: Prioritize paid website link checks

The authenticated link panel SHALL match the selected report to current link findings by exact ad ID. It SHALL distinguish positive spend with observed incomplete or conflicting website tags from unverified, external and complete links. It SHALL show affected spend in report currency relative to all reported spend and allow focusing on paid items needing review, keeping archived items identified. It MUST NOT change order evidence, infer lost orders or fetch new data when filtering.

#### Scenario: A report contains mixed destinations

- **WHEN** there are paid ads with incomplete tags, unresolved links, duplicate names and archived ads alongside unpaid ads
- **THEN** count each affected paid ad once by ID, order the review by spend, show unverified coverage separately and keep the full list accessible.

#### Scenario: No trustworthy denominator

- **WHEN** the report lacks positive spend, the report has not been confirmed or links could not be read
- **THEN** do not present a percentage based on unavailable evidence. Preserve any independent diagnostics.

### Requirement: Distinguish an explicit Meta API block

The server SHALL recognize Graph errors with code 200 and subcode 5258005 as blocked access, separately from grant mismatch or a transport failure. It SHALL stop when the preflight cannot confirm the read-only grant, omit provider messages and keep independently verified subjects readable. The panel MUST NOT advise widening permissions or infer a blocked ad account or missing orders from this error.

#### Scenario: Meta blocks the preflight after a successful previous report

- **WHEN** the dedicated reader receives the explicit blocked response on scope or identity validation
- **THEN** return a sanitized blocked status and no live report or links without fetching Insights. Retain the separate Shopify and OFFY results and make verification guidance visible.
