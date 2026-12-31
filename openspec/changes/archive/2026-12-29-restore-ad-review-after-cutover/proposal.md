## Why

The local read-only comparison still targets the retired management port. Its paid-link review currently requires an operator to match a separate spend table by hand.

## What Changes

- Update the local read-only connector to require fresh authentication at the current management origin. Fail closed on an expired session and keep the independent sources available.
- Recognize the explicit Graph API block observed during validation and show a separate troubleshooting step.
- In the existing link check, rank ads by spend and show the amount and share of reported spend with incomplete or conflicting website tags. Distinguish unknown results and support a paid review filter.
- Recheck the real comparison and the existing conflict cases without changing attribution.

## Capabilities

### Modified Capabilities

- meta-funnel

## Impact

Local review tooling, authenticated admin comparison and operator guidance only. No production rollout, credential transfer from the old origin, ad edit, storefront, database, tracking or checkout change.
