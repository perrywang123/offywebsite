# google-merchant-feed Specification

## Purpose

Publish market-specific Google Merchant Center offers from live Shopify data, with consistent landing prices, accurate availability and fail-closed handling of incomplete catalog reads.

## Requirements

### Requirement: Live market feed

GET /api/feeds/google-merchant.xml SHALL default to US and accept a single country from US, CA, GB, AU, NZ, SG, MY, TH and HK. It SHALL return UTF-8 application/xml RSS 2.0 with xmlns:g="http://base.google.com/ns/1.0", no-store and X-Robots-Tag noindex, nofollow using current Shopify data only.

#### Scenario: Invalid country

- **WHEN** a country is empty, repeated or unsupported
- **THEN** respond 400 before querying Shopify

#### Scenario: Incomplete catalog

- **WHEN** any upstream request fails, pagination is incomplete or the market cannot be verified
- **THEN** return 503 no-store without empty, partial or stale fallback data

### Requirement: Verifiable offers

Each item SHALL use a stable numeric variant ID, XML-safe cleaned English title up to 150 characters and description, market link, HTTPS main image, up to nine additional images, live price and currency, is.offy brand, new condition, verified category, product type and series slug as custom_label_0. GTIN, MPN, identifier_exists and shipping overrides SHALL be evidence-based. Only approved doll and paid tote lines without assigned codes SHALL use identifier_exists=no. Real Shopify barcodes and manufacturer numbers take precedence over this default. SKU and title SHALL NOT be used as invented identifiers. Account-level shipping SHALL govern US orders without a flat item override.

#### Scenario: Unsupported offer

- **WHEN** a product is untitled, a gift, display-only, quote-only, zero-priced, upcoming, on hold or missing required ID, content or image
- **THEN** exclude that product and record the reason

#### Scenario: Availability

- **WHEN** an ordinary item is in stock or unavailable
- **THEN** use in_stock or out_of_stock respectively without availability_date
- **WHEN** an unreleased product accepts preorders or an existing product accepts restock orders
- **THEN** distinguish preorder and backorder and require an ISO availability_date matching the expected ship date within the next year or omit the item

### Requirement: Market-specific offer safeguards

Merchant feeds SHALL require USD for US, GBP for GB and SGD for SG. The other supported destinations SHALL follow the validated live Shopify currency. A product on hold SHALL be excluded whether the merchant used a space or a hyphen.

#### Scenario: Consistent but wrong currency

- **WHEN** the country is GB or SG but both localization and variants resolve to USD
- **THEN** reject the entire response with 503 and no-store without publishing an empty feed or converting the amounts

#### Scenario: Hyphenated hold

- **WHEN** the product status is on-hold
- **THEN** exclude it from the feed and apply existing on-hold purchase restrictions

### Requirement: Separate first releases and replenishment

The storefront SHALL identify purchasable first releases only from explicit Shopify product_status preorder or pre-order values. The existing Pre-order display and estimated ship date SHALL be reused without a replenishment claim. Already released restocking items SHALL stay backorders. Never infer a first release from a future date alone.

#### Scenario: A dated first release accepts orders

- **WHEN** a purchasable first release is explicitly marked as a preorder with a valid future ship date within a year
- **THEN** use preorder with availability_date in the feed and PreOrder with availabilityStarts in structured data
- **AND** still exclude Coming Soon items and offers without a valid date from the feed
