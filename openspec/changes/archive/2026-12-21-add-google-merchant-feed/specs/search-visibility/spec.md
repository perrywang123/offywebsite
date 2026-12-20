## ADDED Requirements

### Requirement: Merchant offer parity

Merchant links SHALL keep the canonical and language links free of market parameters.

#### Scenario: Campaign link across regions

- **WHEN** a visitor follows a supported market link
- **THEN** HTML, hydrated price and JSON-LD match its current offer including currency, status and applicable date, without bot-specific behavior or substitution of another market

## MODIFIED Requirements

### Requirement: Search intent and entity evidence

The purchasable bag charm entry SHALL use the existing live `/products` listing. The `/bag-charm` teaser SHALL remain explicitly upcoming, render properly spaced heading copy (`FASHIONABLE BAG CHARM COLLECTION`), and link shoppers to `/products` for currently available plush bag charms. Product structured data SHALL use the same live price, currency, and availability (`InStock`, `BackOrder` with `availabilityStarts` for purchasable restocking products, or `OutOfStock`) as the visible page, link stable brand, seller and website entities including published organization legal name and support contact, and attach verified flat shipping for applicable non-US destinations only (US shipping uses order-value tiers in Merchant Center) and truthful return policy metadata (`MerchantReturnNotPermitted` linking to `/policies/returns`) for paid ordinary products without fabricating reviews or unsupported claims. Catalog (`/products`) and series (`/collections/[series]`) pages SHALL emit `CollectionPage` + `ItemList` structured data, gift detail routes SHALL emit `BreadcrumbList` structured data, and ordinary doll PDPs SHALL support admin-configurable crawlable native HTML specifications (hidden, collapsed by default, or expanded by default) with shipping and policy links.

#### Scenario: Visitor shops in a non-US market

- **WHEN** a product page shows a Shopify GBP or HKD price
- **THEN** its structured Offer uses that same amount and currency, not a forced USD amount

#### Scenario: Prospective collection

- **WHEN** `/bag-charm` is crawled
- **THEN** the title and description identify an upcoming collection and do not claim the teaser items can be purchased
- **AND** the visible heading renders with proper word spacing and links shoppers to `/products`

#### Scenario: Purchasable Pre-order product structured data

- **WHEN** a purchasable product has `purchaseStatus.kind === "restocking"` with an expected ship date
- **THEN** its `Product` JSON-LD `offers.availability` is `https://schema.org/BackOrder` with `availabilityStarts` set to that calendar date

### Requirement: Index hygiene, crawler routing, and storefront latency

The storefront SHALL issue permanent `308` redirects from `/en` and `/en/*` to their unprefixed canonical English paths while preserving query parameters. `robots.txt` SHALL disallow internal marketing/proxy routes (`/r/`, `/discount/`, `/__shopify/`) in addition to `/api/` (except for the exact Merchant XML endpoint and its query strings), `/checkout`, and `/cart`. `sitemap.xml` SHALL aggregate products across configured target markets without duplicates, exclude `untitled-*` draft handles, and emit `<image:image>` entries (and `<lastmod>` when Shopify `updatedAt` is available); `untitled-*` product routes SHALL emit `noindex, follow` while remaining accessible via direct URL. Structural non-price lookups (regional handle visibility index, Shopify localization country list, and collection metadata) SHALL coalesce concurrent requests with strict short TTL expiry and zero stale outage fallback, and above-the-fold catalog cards and homepage editorial artwork SHALL avoid LCP-blocking hidden reveal states or unoptimized multi-megabyte raw `<img>` tags.

#### Scenario: Legacy /en prefix request

- **WHEN** a crawler or visitor requests `/en/products?ref=test`
- **THEN** the middleware responds with HTTP `308` to `/products?ref=test`

#### Scenario: Draft creator gift URL

- **WHEN** Shopify exposes a product handle starting with `untitled-`
- **THEN** `sitemap.xml` omits that handle and its PDP metadata sets `robots` to `noindex, follow`

#### Scenario: Sitemap includes product image and multi-market products

- **WHEN** products exist across configured target markets with images and `updatedAt`
- **THEN** `sitemap.xml` deduplicates product URLs across target markets and emits `<image:image>` and `<lastmod>` entries

#### Scenario: Scheduled feed fetch

- **WHEN** the merchant crawler requests the feed with or without its country query
- **THEN** allow the feed only, leaving all other API paths disallowed
