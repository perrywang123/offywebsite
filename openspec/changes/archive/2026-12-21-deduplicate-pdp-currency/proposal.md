## Why

On market-specific product links the title price repeats the currency when the formatter already prints a code such as SGD, MYR or THB.

## What Changes

Show the currency code exactly once beside the product title. Keep the small suffix for symbol-only prices and the existing formatted price on ordinary links. Use the live currency regardless of destination.

## Capabilities

### Modified Capabilities

- `market-localization`: clarify how the product heading labels a market offer.

## Impact

Only the product detail heading, its tests and design contract change. Shared pricing, mobile purchase bar, cart, checkout, feed output, structured data and Shopify stay unchanged. Local verification only.
