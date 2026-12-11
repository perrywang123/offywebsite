## Why

SWAN QUEEN is a Shopify buy-six reward. The storefront needs a claim flow that verifies the qualifying bag before it offers the reward or hands the bag to Shopify.

## What Changes

- Read the SWAN QUEEN automatic buy-X-get-Y rule and reward availability from Shopify.
- Give the gift product a desktop and mobile claim action with the verified purchase threshold and current bag progress.
- Gate the saved gift in the bag and recheck the rule, quantities and zero reward line total before redirecting to Shopify.
- Exercise the changes in the local integration storefront using an isolated Shopify fixture.

## Capabilities

- Modified `commerce`: add the SWAN QUEEN gift claim flow and reuse the tote's rule and bag checks.

## Impact

- Shopify Storefront reads, the existing signed gift rule service, product details, bag and Shopify checkout.
- The local preview can exercise the claim flow with a zero-priced variant.
