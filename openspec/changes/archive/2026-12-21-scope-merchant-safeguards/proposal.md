## Why

A feed validation policy must not prevent customers from viewing a live product or completing a valid checkout. The owner approved a narrower scope after comparing the release with 5a8c105.

## What Changes

- Keep the three feed currencies and on-hold spelling support. Use live Shopify prices on product pages without imposing feed rules.
- Record explicit conflicts in Shopify cart responses for US, GB and SG without changing the checkout result. Keep destination confirmation and existing purchase safeguards.
- Restore existing replenishment semantics and the conditional Guardian Angel redirect. Preserve campaign and market parameters on permanent product redirects.

## Capabilities

### Modified Capabilities

- google-merchant-feed
- market-localization
- search-visibility

## Impact

Storefront, merchant feed and checkout diagnostics only. Local verification with simulated carts. No Shopify writes, deployment, schema migration or changes to admin configuration.
