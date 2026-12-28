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
- **WHEN** a purchasable product is marked restocking or redstocking
- **THEN** use backorder with a valid future availability_date within a year or omit that delayed offer
- **WHEN** the only status is preorder or pre-order
- **THEN** apply normal availability without identifying a first release in the storefront, feed or structured data

### Requirement: Market-specific offer safeguards

Merchant feeds SHALL require USD for US, GBP for GB and SGD for SG. The other supported destinations SHALL follow the validated live Shopify currency. A product on hold SHALL be excluded whether the merchant used a space or a hyphen.

#### Scenario: Consistent but wrong currency

- **WHEN** the country is GB or SG but both localization and variants resolve to USD
- **THEN** reject the entire response with 503 and no-store without publishing an empty feed or converting the amounts

#### Scenario: Hyphenated hold

- **WHEN** the product status is on-hold
- **THEN** exclude it from the feed and apply existing on-hold purchase restrictions

### Requirement: Shopify-sourced merchant listing enrichment

Merchant titles SHALL identify the OFFY design and product type, strip known launch and purchase boilerplate and align with the item's verified hierarchy. Descriptions SHALL use only Shopify product body content, without generated text, SEO fallbacks, duplicate paragraphs or recognized standalone shipping and release notices. The store product type SHALL include a parent path and the verified series for dolls without changing Google category IDs. No storefront metadata, purchase logic or Shopify data SHALL be modified.

#### Scenario: Matching evidence

- **WHEN** a Shopify product has color or material attributes
- **THEN** use readable English values in configured order, deduplicated and slash-separated, with up to three values for each field, ahead of descriptive or image-based evidence

#### Scenario: Missing attributes

- **WHEN** explicit attributes are absent
- **THEN** allow unambiguous material statements in the Shopify body or reviewed artwork still linked to the live product and matching the reviewed image version
- **AND** omit unsupported values rather than guessing based on a name, series or similar product

#### Scenario: Filtering commercial facts

- **WHEN** a feed is requested
- **THEN** preserve live identity, market, pricing, availability, image and link safeguards without extra per-item calls or writes

### Requirement: US brand-first title pilot

The feed SHALL limit the brand-first title format to five Shopify product IDs corresponding to Mint Breeze, Pink Mallow, Petite Bunny, Burger Doll and Slowday. The experiment SHALL change only the US `g:title` for these eligible bag charms. All other fields, offer ordering, eligibility, storefront output and non-US feeds SHALL retain their existing behavior.

#### Scenario: Selected US offer

- **WHEN** the default feed or a request resolving to US includes a selected charm
- **THEN** its title follows `is.offy <design> Plush Bag Charm – OFFY <series>` using the cleaned live design and verified series, with the existing XML escaping and length limit

#### Scenario: Controls and identity

- **WHEN** a product shares a name or reuses a handle, or a selected product becomes ineligible
- **THEN** no other product joins the pilot and the existing eligibility checks still apply
- **AND** a renamed selected product keeps its selection by ID and uses its current name

#### Scenario: Other markets

- **WHEN** any supported non-US market includes a selected item
- **THEN** its normal title and all other offer fields remain unchanged
