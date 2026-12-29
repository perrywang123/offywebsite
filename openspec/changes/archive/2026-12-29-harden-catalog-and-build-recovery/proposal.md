## Why

The P3 review found two out-of-memory kills in the 1536 MiB builder on the 8 GB production host and eight intermittent list failures with no usable cause classification.

## What Changes

- Choose a bounded default by Docker host capacity with explicit overrides and the current free memory reserve. Keep off-host prebuilt releases available.
- Permit at most one extra read of a transiently failed Shopify page per bag list request within its time budget. Emit safe diagnostic categories for final failures.

## Capabilities

### Modified Capabilities

- deployment: automatic builder ceiling and memory preflight.
- commerce: narrowly scoped bag list recovery.

## Impact

Local fixes only. No changes to running services, checkout, background jobs, customer interface or upstream data. No release or migration.
