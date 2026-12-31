## Why

Operators currently have to trigger comparisons manually and export ad configuration even when read access is available. An offline review can be mistaken for a live connection.

## What Changes

- Automatically query OFFY, Shopify and Meta on entering authenticated comparison, applying dates and refreshing a visible report. Keep a manual retry.
- Validate read-only Meta grants, bound the ad account and inspect creative settings via Graph GET. Degrade independently on missing permissions, incomplete creatives or source failure.
- Show source freshness and distinguish manual file overrides. Support local live verification without deploying or transmitting credentials to the client.

## Capabilities

### Modified Capabilities

- meta-funnel

## Impact

Admin reporting, local read-only setup and documentation. No storefront, purchase, business writes, ad management, database migration or production release.
