## Why

The management host intentionally lacks the storefront CAPI token. Its local switch currently produces a false outage warning after separation.

## What Changes

- Distinguish local configuration from remote delivery evidence in authenticated advertising diagnostics.
- Show a site-wide 24-hour AddToCart receipt summary only for a current, caught-up production replica. Treat missing sync, no eligible events, and partial delivery separately.
- Preserve the Shopify-owned checkout and Purchase path. Receipts alone cannot verify event deduplication or ad credit.
- Support local evidence collection via the existing temporary OFFY session using only aggregate counts from the authenticated diagnostic GET.

## Capabilities

### Modified Capabilities

- meta-funnel

## Impact

Read-only admin diagnostics and tests. No changes to collection, checkout, sending, credentials, replica protocol, database schema or live settings.
