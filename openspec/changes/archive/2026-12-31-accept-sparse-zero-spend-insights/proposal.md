## Why

Meta can omit impressions on ads with an explicit zero spend. One such row currently discards the entire date range, including valid conversion counts and creative checks.

## What Changes

- Accept an omitted impression count only on an otherwise valid zero-spend API row. Keep the impression count unknown and preserve any separately reported purchases.
- Identify unknown counts and partial subtotals in the existing comparison table. Keep the primary and seven-day click reports independent.
- Keep strict validation for positive spend, malformed fields, incomplete pages, credentials and manual imports.

## Capabilities

### Modified Capabilities

- meta-funnel

## Impact

Read-only Meta Insights parser, admin comparison totals and display. No changes to attribution rules, delivery, checkout, credentials, external configuration or production services.
