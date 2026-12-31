## Why

OFFY currently compares an ad-set attribution mix with a retained acquisition label. Neither a recent label nor an aggregate count proves that a specific order followed a paid click within seven days. Operators also need to see which links and checkout joins lack evidence.

## What Changes

- Compare Meta website purchases after a seven-day click separately from the original ad-set report.
- Record the first and most recent consented paid click and its capture time without persisting additional click identifiers. Distinguish uncertain, expired, conflicting and unverified cases.
- Review ad destination parameters read-only and explain missing checkout joins per order. Keep current storefront behavior and attribution history intact.

## Capabilities

### Modified Capabilities

- meta-funnel

## Impact

Local-only changes to the consented client context, private checkout evidence, admin report and tests. No external writes, schema migration, retrospective relabelling, new Purchase sends, ad edits or deployment.
