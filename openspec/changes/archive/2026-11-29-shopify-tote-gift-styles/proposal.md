## Why

Shopify publishes four styles of the Offy illustrated tote reward. The product page and bag currently use the first variant. The active Shopify discount grants one tote from these four styles for three qualifying pieces, with one use per order.

## What Changes

- Use the approved tote detail layout with explicit illustrated style selection, two columns on mobile and four on desktop.
- Store the selected gift variant with its bag line and verify the selection, current market availability and live Shopify offer before creating checkout.
- Use the existing signed gift rule reader for eligibility and the Shopify per-order use limit. Preserve ordinary product and checkout flows.

## Capabilities

### Modified Capabilities

- `commerce`: Read and present tote styles and carry the selected gift through the bag to Shopify checkout.

## Impact

- Tote detail route, Shopify product and discount reads, bag identity, and checkout validation.
- Shopify authoring remains read-only for this work. Tests create a cart only against the local simulator.
