## Why

Shoppers need a short shipping notice for products that Shopify allows them to order while stock is being replenished.

## What Changes

- Read the `custom.product_status` product metafield for the current Shopify market.
- Show a compact Restocking label with general shipping copy above the existing purchase buttons and on the corresponding shopping bag item.
- Keep Shopify as the authority for publication and purchase availability. A draft product remains inaccessible to shoppers.

## Capabilities

### New Capabilities

- None.

### Modified Capabilities

- `commerce`: Show the shipping notice for a published, purchasable product whose current Shopify status is restocking.

## Impact

- Storefront product and catalog reads, product detail purchase controls, and the shopping bag.
- No changes to cart creation, payment or Shopify product configuration.
