## Why
A legacy tote or a lost gift entitlement currently blocks checkout of unrelated paid items.

## What Changes
Reconcile both gifts against the active market, explain exclusions and let shoppers retry or explicitly check out without affected rewards. Preserve paid-line validation and server enforcement.

## Capabilities
### Modified Capabilities
- commerce: Separate optional gift failures from paid item failures in all bag checkout surfaces.

## Impact
Storefront bag state, drawer, cart page, fallback checkout and related tests. No Shopify changes, new storage keys or migrations.
