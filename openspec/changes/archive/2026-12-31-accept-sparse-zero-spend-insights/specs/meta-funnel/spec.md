## ADDED Requirements

### Requirement: Preserve valid zero-spend insights with omitted impressions

For an otherwise valid Meta API report the comparison SHALL accept an omitted impressions field only when the row has explicit valid zero spend. The panel SHALL distinguish missing impressions from an explicit zero and label any partial subtotal with coverage. Independently validated spend, clicks, website purchases and link diagnostics SHALL remain available. The system MUST NOT infer a missing seven-day click breakdown or assign credit to an order from spend alone.

#### Scenario: Inactive ads and later conversions

- **WHEN** zero-spend rows omit impressions, including rows with valid conversion actions
- **THEN** retain the rows and independent metrics, show missing impressions as unknown and show a known subtotal only for the rows that reported impressions

#### Scenario: Invalid data stays unavailable

- **WHEN** impressions are missing on a positive-spend row, explicitly malformed, or the primary report is incomplete
- **THEN** keep that report unavailable without substituting zeros, cached rows or historical orders
