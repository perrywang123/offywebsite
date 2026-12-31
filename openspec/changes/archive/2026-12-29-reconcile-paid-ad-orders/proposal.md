## Why

Meta reports attributed conversions. The existing OFFY order list contains only orders with retained, verified checkout evidence. Comparing those counts without an independent Shopify denominator hides unmatched and conflicting records.

## What Changes

- Add a separate, on-demand comparison to the existing authenticated advertising dashboard. Keep the storefront, order writers, workers and deployment of stage one independent.
- Read bounded Shopify orders and OFFY checkout evidence. Display confirmed paid order numbers, refunds by currency, known gaps and unresolved categories.
- Read a single configured ad account through a dedicated read-only Insights connection. Also support browser-only Ads Manager CSV comparison when access is unavailable.

## Capabilities

### Modified Capabilities

- meta-funnel

## Impact

Admin-only UI and authenticated GET. No new persisted marketing identifiers or tables. No automated runs, changes to ads, tracking, orders, budgets or attribution settings. Missing or inconsistent inputs remain explicit.
