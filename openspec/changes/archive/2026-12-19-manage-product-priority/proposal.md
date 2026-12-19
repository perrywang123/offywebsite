## Why

Operators need to feature selected dolls across the two catalog discovery surfaces while retaining Shopify as the source of market availability.

## What Changes

- Add an authenticated 商品排序 workspace with a market picker, browser-tab drafts, comparison previews, explicit publication, undo and previous-version recovery.
- Store one global ordered set of Shopify product identities and the preceding published set in SQLite.
- Apply this set only at the home roster and all-products page, after Shopify resolves the market.

## Capabilities

### New Capabilities

- `product-priority`: shared product priority editing and application.

## Impact

The catalog list query reads product IDs and display-only metadata. The admin and storefront share a new table and the existing trusted admin API. No changes to Shopify, carts, prices, checkout, collection order, home promotions or routes.
