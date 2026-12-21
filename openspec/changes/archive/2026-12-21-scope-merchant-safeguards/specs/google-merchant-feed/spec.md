## MODIFIED Requirements

### Requirement: Verifiable offers

Each item SHALL use a stable numeric variant ID, XML-safe cleaned English title up to 150 characters and description, market link, HTTPS main image, up to nine additional images, live price and currency, is.offy brand, new condition, verified category, product type and series slug as custom_label_0. GTIN, MPN, identifier_exists and shipping overrides SHALL be evidence-based. Only approved doll and paid tote lines without assigned codes SHALL use identifier_exists=no. Real Shopify barcodes and manufacturer numbers take precedence over this default. SKU and title SHALL NOT be used as invented identifiers. Account-level shipping SHALL govern US orders without a flat item override.

#### Scenario: Unsupported offer

- **WHEN** a product is untitled, a gift, display-only, quote-only, zero-priced, upcoming, on hold or missing required ID, content or image
- **THEN** exclude that product and record the reason

#### Scenario: Availability

- **WHEN** an ordinary item is in stock or unavailable
- **THEN** use in_stock or out_of_stock respectively without availability_date
- **WHEN** a purchasable product is marked restocking or redstocking
- **THEN** use backorder with a valid future availability_date within a year or omit that delayed offer
- **WHEN** the only status is preorder or pre-order
- **THEN** apply normal availability without identifying a first release in the storefront, feed or structured data

## REMOVED Requirements

### Requirement: Separate first releases and replenishment

**Reason**: The owner deferred first-release recognition.
**Migration**: Continue using the existing replenishment and Coming Soon settings. No Shopify changes are required.
