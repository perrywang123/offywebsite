## 1. Isolation

- [x] 1.1 Test read-only credential validation, scoped ad inspection, missing destinations, failures and redaction before implementation.
- [x] 1.2 Test opening, refreshing, date changes, optional files and order evidence isolation before implementation.

## 2. Integration

- [x] 2.1 Read available report inputs and ad creatives using only the configured accounts, bounding requests and isolating partial failures.
- [x] 2.2 Show automatic comparison with explicit sources, safe filters and separate optional file controls.

## 3. Verification

- [x] 3.1 Document local setup, run automated gates and verify the local experience. Record any external authorization gaps separately.

## Verification notes

The local admin reads live Shopify orders from the authorized shop. Date switching, both target order searches, optional historical review, authentication and blocked writes were checked. The full suite passed with four workers after unrelated deployment script tests exceeded their time limits at the default concurrency. Type checks, lint, formatting and build passed.

The live Meta reporting scope check succeeded. The original pin used the business console ID. Pairing now verifies the reporting app and user and pins the application-scoped ID. The one-time token was no longer visible after an incomplete verification, so no new grant was persisted. Live Meta creative coverage, token lifetime and the current OFFY production session still need verification. Their integration tests used isolated fixtures. No release or business-data write was performed.
