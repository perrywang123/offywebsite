## ADDED Requirements

### Requirement: Three-source advertising comparison

The authenticated administrator SHALL be able to explicitly read a bounded Shanghai calendar period of OFFY events and independent Shopify orders created in that period, alongside Meta account reporting. The report SHALL disclose time basis, account scope, partial retention, and failures. It SHALL exclude tests, unpaid and cancelled orders, keep refunds and currencies separate, and never infer Meta order identities from aggregate counts.

#### Scenario: Attribution evidence is incomplete

- **WHEN** an eligible paid order has no signed checkout, lacks a credible paid Meta source, has conflicting ad identifiers, or is absent from the supplied ad report
- **THEN** the reason remains visible with the order number, separate from unambiguous matches. No proportional allocation or personal details are included.

#### Scenario: One source is unavailable

- **WHEN** a platform is unconfigured, fails, or returns an incomplete page sequence
- **THEN** that source is marked unavailable without representing a partial total as zero. The remaining independent evidence stays usable.

### Requirement: Read-only Meta inputs and boundaries

The service SHALL use only the configured ad account and a dedicated credential for bounded Insights GET requests. An operator MAY supply an ad-level CSV locally in the browser with explicit period, currency and attribution context. Advertising identifiers SHALL remain strings. Overlapping totals, unknown metric types and incompatible time scopes SHALL NOT silently contribute to the same comparison. Only the website purchase metric can form a website comparison.

#### Scenario: Operator compares a platform report

- **WHEN** a valid website report matches the selected period and reporting time zone
- **THEN** spend, impressions, link clicks, website purchases and the signed-order comparison are displayed without combining channels or claiming the difference is lost orders.

#### Scenario: Isolation

- **WHEN** the ordinary dashboard loads or checkout is used
- **THEN** comparison requests do not run. The CSV never leaves the browser and credentials, raw URLs, customer details and checkout references never appear in the response.
