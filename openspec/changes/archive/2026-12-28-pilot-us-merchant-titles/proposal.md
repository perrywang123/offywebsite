## Why

US Shopping returned Mint Breeze for its full title while short searches for OFFY and isoffy missed the store. Test a brand-first title on a small fixed group before considering broader changes. Search placement is an external outcome.

## What Changes

- Select Mint Breeze, Pink Mallow, Petite Bunny, Burger Doll and Slowday by stable Shopify product ID across three series.
- Format only their US feed titles as `is.offy <design> Plush Bag Charm – OFFY <series>`. Keep the existing title rules for all controls.

## Capabilities

### Modified Capabilities

- google-merchant-feed

## Impact

Limit runtime changes to `src/server/catalog/merchant-feed.ts` and exercise the feed via `src/app/api/feeds/google-merchant.xml/route.test.ts`. Local verification uses read-only Shopify data. No storefront edits, Shopify writes, Merchant Center changes or deployment.
