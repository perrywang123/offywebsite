## Why

Shoppers need an estimated shipping date for restocking products and a clear purchase restriction for products temporarily on hold. Shopify already stores both facts on the product.

## What Changes

- Read `custom.product_status` and `custom.expected_ship_date` from the current Shopify market.
- Show a compact restocking label and the estimated date on storefront product displays and in the bag. Keep existing purchase actions available for eligible products.
- Keep on-hold products browsable and block adding, increasing quantity, gift claims, and checkout for those products. Preserve previously saved bag lines so customers can remove them.
- Verify on a local storefront using published Shopify products before requesting production approval.

## Capabilities

### Modified Capabilities

- `commerce`: Shopify-backed shipping estimates and temporary purchase holds.

## Impact

Shopify product and collection queries, storefront home and product displays, the cart catalog and bag UI, gift eligibility, and checkout validation. Existing Shopify products and metafield definitions supply all data.
