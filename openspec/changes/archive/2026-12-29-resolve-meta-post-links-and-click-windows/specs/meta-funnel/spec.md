## ADDED Requirements

### Requirement: Read post buttons and reported archived ads

The server SHALL include the top-level creative call-to-action link alongside existing destinations, remove duplicate URLs and inspect URL tags without navigating to them. Only unresolved IDs in the requested account's completed report MAY be checked with an additional bounded archive query. Identifiable archived creatives SHALL be marked in the link diagnostics. A failed archive lookup MUST NOT erase known results or imply that a URL lacks parameters.

#### Scenario: A post only exposes its button

- **WHEN** a post has no nested destination and exposes a website button or an external profile button
- **THEN** inspect the website URL and its tracking tags or label the external destination separately without returning the URL to the browser.

#### Scenario: A reported ad is absent from the ordinary listing

- **WHEN** the account's archived listing returns the missing ad with the expected account, ID and archived status
- **THEN** label it archived and check its destinations. If no reliable result is available, keep it unresolved and do not count it as missing parameters.

### Requirement: Read sparse click-window action rows

Meta reporting SHALL accept a requested 7-day click breakdown that omits a generic value. A website purchase action present in a report MUST include that report's own requested count. Breakdown fields SHALL NOT replace ad-set totals and SHALL NOT be used to attribute an individual order.

#### Scenario: Sparse breakdown fields

- **WHEN** a complete click report contains action rows with an explicit 7-day count and no generic value
- **THEN** return the separately validated website click purchases alongside unchanged ad-set totals.

#### Scenario: Missing requested field

- **WHEN** a website purchase metric is present but lacks its requested count
- **THEN** treat the affected report as unavailable. Preserve a valid primary report when only the secondary window fails.
