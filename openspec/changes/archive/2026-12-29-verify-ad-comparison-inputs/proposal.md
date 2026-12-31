## Why

A read-only sample returned orders from the prior Shanghai day for a Shopify filter containing unquoted UTC timestamps. The actual Ads Manager export uses Simplified Chinese headers and reports purchases without a separate website column.

## What Changes

- Quote both Shopify timestamps on every page. Keep rejecting incomplete or out-of-period results.
- Accept the observed Chinese ad report headers in the local CSV reader while preserving the time confirmation, ID precision, currency and website-only constraints.

## Capabilities

### Modified Capabilities

- `meta-funnel` — validate the reporting period and the metric type for local comparison.

## Impact

Only the unpublished comparison reader, its import guidance and tests change. No writes to Meta or Shopify, new permissions, customer-facing logic, deployments or stored samples.
