## ADDED Requirements

### Requirement: Diagnose CAPI at the sending role

Authenticated diagnostics SHALL separate sender configuration from synchronized AddToCart receipts. A non-sending host SHALL NOT report its own disabled CAPI switch as storefront configuration. The read MUST NOT disclose credentials, identifiers or payloads in the summary, trigger delivery or change checkout and Purchase ownership.

#### Scenario: Active remote sender evidence

- **WHEN** the active split admin has caught up to the latest heartbeat within 60 seconds
- **THEN** show a site-wide rolling 24-hour summary of non-test AddToCart events independent of report filters, distinguishing receipts, queued, failed and unconfigured events, and the latest receipt time
- **AND** identify the storefront sender and distinguish receipt from deduplication and attribution

#### Scenario: Uncertain or idle remote sender

- **WHEN** synchronization is missing, stale, behind, from the future or inactive
- **THEN** show unconfirmed status without inferring sender health from past receipts
- **WHEN** current synchronization has no eligible events
- **THEN** show no sample without inferring an outage or success

#### Scenario: Local sender

- **WHEN** the process owns CAPI delivery
- **THEN** retain local configuration diagnostics and test-mode warnings

#### Scenario: Local read-only verification

- **WHEN** the local operator checks one Shanghai reporting day with the existing temporary OFFY session
- **THEN** permit only a fixed authenticated diagnostics GET for that date with internal tests excluded, return only validated numeric receipt aggregates and the observation time, and withhold incomplete or inconsistent results
