## Why

Live OFFY reads revealed two gaps. Existing posts can expose their destination only in the creative's top-level call to action, and the ordinary ad listing can omit archived items still present in Insights. Meta also returns action rows with a 7-day click breakdown and no generic total. The current parser discards that comparison.

## What Changes

- Include the post button when inspecting links. Look up missing reported IDs in the same account's archives and label archived creatives in the existing list.
- Validate the requested website purchase field for each report independently. Preserve the original report and withhold any unverifiable window.
- Exercise the local admin against live read-only Meta, Shopify and OFFY data without changing ad or attribution settings.

## Capabilities

### Modified Capabilities

- meta-funnel

## Impact

Read-only admin reporting and tests. No new permissions, production deployment, storefront changes, order mutations or new persistence.
