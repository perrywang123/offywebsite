## ADDED Requirements

### Requirement: Order-led advertising workspace

Authenticated operators opening the advertising route SHALL see ad performance first, with navigable order attribution, on-site analytics and tracking health. Performance and orders MUST share one applied Shanghai date range and read-only comparison, distinguish Meta website purchases, verified OFFY matches and Shopify money, and preserve the existing import and evidence tools. The approved interface MUST NOT bundle sample records or treat an unavailable source as zero.

#### Scenario: Ad to order and back

- **WHEN** a verified paid SiteLink checkout with consistent ad ID and a conflicting first and last visit order are reviewed
- **THEN** only the eligible order contributes to the matching ad, both remain searchable, and the order detail explains source, linkage, payment, conflict and time-window limits with currencies and refunds separate

#### Scenario: Missing inputs and quiet periods

- **WHEN** a source fails, an operator changes dates, or a valid report has no spend
- **THEN** show only current evidence, preserve independent sources and distinguish unavailable metrics, partial click reporting and known zero spend without changing dates silently

### Requirement: Separate tracking and advertising facts

A protected health view SHALL separate sender receipts, sync, reported Meta coverage and Shopify purchase ownership from ad matches. Meta quality reads MUST require existing read-only scope and configured pixel, accept only allowlisted aggregate fields via GET and fail independently. No diagnostics may resend events or interpret aggregate counts as per-order deduplication.

#### Scenario: Meta quality is unavailable

- **WHEN** the grant, pixel or aggregate response cannot be verified
- **THEN** leave the affected indicators unknown without substituting sample numbers or breaking existing sender and receipt drilldowns

### Requirement: Task-grouped admin navigation

The shared admin navigation SHALL group available sections by task, keep the current page apparent on mobile and desktop, and omit internal ordinal numbers and footer accounting prose.

#### Scenario: Different accounting modes

- **WHEN** an operator opens an admin route in either supported accounting mode
- **THEN** the appropriate routes remain reachable without exposing disabled sections, and the account and sign-out controls remain accessible
