## ADDED Requirements

### Requirement: Independent seven-day website comparison

An explicit authenticated comparison SHALL keep the original Meta website purchase metric and request a separate seven-day click-only website metric for the same ad IDs, period and conversion time. It SHALL NOT infer seven-day counts from other action aliases, a combined attribution window, total purchases, or a partial or failed response.

#### Scenario: Distinct definitions

- **WHEN** both reports are complete for the same ads
- **THEN** the administrator can see both, and the primary difference uses only the seven-day click-only metric and verified, in-window local evidence. The historic label comparison remains separately identified.

#### Scenario: Missing seven-day evidence

- **WHEN** one metric, an ad, a page, a reliable click timestamp or a source is unavailable
- **THEN** the corresponding comparison is marked incomplete or unavailable, without zero-filling a missing report, estimating dates, or discarding the independent original report.

### Requirement: Bounded paid-click evidence

While marketing permission is granted, the storefront SHALL keep the first and latest paid ad ID and click time within the current bounded tracking context. A click must have a paid source, one unambiguous ad ID and a contemporaneous click marker on the same arrival. It SHALL NOT combine old labels with a new click, redate the same click on navigation, silently change ad ownership, or restore previously withdrawn tracking. The server SHALL restrict touchpoint evidence to allowed fields, valid ordering and plausible times. Only authorized reports may expose the reduced evidence.

#### Scenario: Multiple ads or an old label

- **WHEN** different paid ads precede an order, the most recent source is ambiguous, or a historical checkout only has a retained label
- **THEN** the report identifies the available evidence separately and excludes ambiguous or undated cases from confirmed seven-day matches. A click more than seven days before order creation is excluded.

#### Scenario: Checkout continuity

- **WHEN** permission is missing or revoked, storage fails or optional metadata is malformed
- **THEN** shopping and checkout remain available, no unauthorized tracking is added and no extra Purchase event is sent.

### Requirement: Read-only URL and checkout diagnosis

The operator SHALL be able to review the ad IDs and destination parameter status from a read-only configuration export and to distinguish missing checkout references, unverified linkage, missing retained events and verified linkage independently of marketing attribution. No report SHALL include customer identity, raw landing URLs, real click identifier values, credentials or signed checkout references.

#### Scenario: Incomplete exports

- **WHEN** a creative lacks a visible destination, omits required labels, repeats conflicting values, references another ad, or is absent from the export
- **THEN** operators can distinguish those states and do not assume that every blank field is a broken live link.

#### Scenario: Unlinked orders

- **WHEN** a paid order lacks a verified checkout association
- **THEN** show only observed evidence and its limitations. Never fabricate consent or infer order ownership from amount, time or name alone.

#### Scenario: Signed reference with no retained event

- **WHEN** a unique reference has no order proof after the ordinary key-only read
- **THEN** a bounded read-only lookup may verify only these references with an already existing key. It must not create a key, persist values, infer a paid link or recover deleted tracking. Failed supplemental reads must keep the primary report available.

#### Scenario: Explicit metric in a results export

- **WHEN** a CSV includes the exact offsite website purchase indicator and a distinct seven-day click results column
- **THEN** the explicit row count is available separately. Other metrics and empty rows stay unknown. A partial selection never becomes a full-account total or a computed gap.
