## ADDED Requirements

### Requirement: Bounded recovery for bag catalog reads

The bag product list SHALL allow at most one additional Shopify query per inbound request for a transient transport or server failure. It SHALL repeat only the failed read in the same destination, never a mutation, never cached commercial data and never outside the request budget. All final failures SHALL remain uncached 503 responses with sanitized diagnostic categories.

#### Scenario: Single transient failure

- **WHEN** one collection read fails temporarily and the fresh retry succeeds
- **THEN** use the verified fresh response once, without re-fetching healthy pages or changing destination

#### Scenario: Unverified data or exhausted budget

- **WHEN** a failure is permanent, throttled, carries Retry-After, has GraphQL or data validation errors, or the retry fails
- **THEN** preserve the failure state and do not use stale or partial product data
- **AND** never log tokens, payloads, raw URLs, client identifiers or credentials

#### Scenario: Other flows

- **WHEN** the expected market differs, or the caller is checkout, a product detail page or a feed
- **THEN** keep the existing destination and retry behavior unchanged
