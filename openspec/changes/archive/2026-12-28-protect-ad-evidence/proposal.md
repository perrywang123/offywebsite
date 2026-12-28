## Why

The current 20,000-event bound can remove checkout associations well inside the advertised 30-day window. Next.js excludes the __shopify folder from routing. A Meta Purchase deduplication warning needs verification at the correct integration boundary.

## What Changes

- Keep consented detail for at most 30 rolling days, with a 120,000-row safety bound. Evict only older passive browsing observations under pressure. Surface partial coverage and retain only anonymous daily event volumes after raw expiry.
- Register the existing first-party Shopify paths with Next, constrain forwarding to the expected tracking paths, and check official Hydrogen cookie and consent transport.
- Retain the root Shopify page tracker and add product and collection views from resolved Storefront data. The Shopify analytics destination can skip generic views on recognized product and collection templates.
- Enforce the AddToCart-only outbox and audit Shopify-owned Purchase using read-only evidence. Avoid synthetic conversions.

## Capabilities

### Modified Capabilities

- meta-funnel

## Impact

Local storefront, diagnostics, a local SQLite migration for an index and anonymous daily counts, tests and operator notes. No external writes, live settings, checkout business rules, backfill or deployment.
