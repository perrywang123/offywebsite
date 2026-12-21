# search-visibility Specification

## Purpose

TBD - created by archiving change search-visibility-batches-1-2. Update Purpose after archive.

## Requirements

### Requirement: Approved brand search icon

The storefront SHALL serve a square 96 by 96 PNG favicon using the owner-supplied monochrome OFFY artwork with its aspect ratio preserved, without changing the Header logo.

#### Scenario: Search crawler requests favicon

- **WHEN** the advertised icon URL is requested
- **THEN** a valid 96 by 96 PNG containing the approved artwork is returned without authentication.

### Requirement: Page-specific search metadata

Public marketing and catalog pages SHALL declare approved, page-specific titles, descriptions, self canonical URLs and matching Open Graph metadata. Hreflang SHALL reference only actually routed languages at the same page path.

#### Scenario: English catalog page

- **WHEN** /products is rendered
- **THEN** it describes purchasable OFFY plush bag charms and its canonical, Open Graph URL and English alternate refer to /products rather than the homepage.

#### Scenario: Upstream catalog is unavailable

- **WHEN** Shopify facts cannot be obtained
- **THEN** the existing noindex/retry behavior remains and no unverified Product/Offer is published.

### Requirement: Shopify SEO is authoritative for products

Product and collection reads SHALL request Shopify SEO title, SEO description, product `updatedAt`, and image `altText`. Metadata SHALL prefer nonblank Shopify SEO values independently for each field. When an ordinary doll-series product (excluding merch, totes, stickers, and gifts) has no Shopify SEO title, English metadata SHALL include the `Plush Bag Charm` category descriptor when concise and not already present, without changing visible product names, JSON-LD product names, or non-doll product titles. Fallback product meta descriptions and `Product` JSON-LD descriptions SHALL strip recognized standalone operational notes (estimated delivery and outfit/glasses attachment notices) whenever product story copy remains. Product gallery and sharing images SHALL prefer Shopify `altText` and fall back to descriptive category-aware alt text. Missing or blank fields SHALL use the current Shopify product content or approved series editorial copy. SEO values SHALL NOT change visible product facts, SKU, market price, availability or checkout variant.

#### Scenario: SEO is partially populated

- **WHEN** Shopify returns an SEO title and a blank description
- **THEN** the title is used without a repeated brand suffix and the description uses current live product content with standalone operational notes stripped when story copy remains

#### Scenario: No SEO values

- **WHEN** Shopify SEO values are null, missing or whitespace
- **THEN** metadata remains valid, ordinary doll products receive a concise category-aware English title while merch and gift products do not invent a product type, and commercial data remains unchanged

#### Scenario: Product description begins with standalone delivery note

- **WHEN** a product description starts with `* Estimated delivery within 10–15 calendar days of placing your order.` followed by story copy
- **THEN** both fallback meta description and `Product` JSON-LD `description` lead with the story copy instead of the delivery disclaimer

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

### Requirement: Merchant offer parity

Merchant links SHALL keep the canonical and language links free of market parameters.

#### Scenario: Campaign link across regions

- **WHEN** a visitor follows a supported market link
- **THEN** HTML, hydrated price and JSON-LD match its current offer including currency, status and applicable date, without bot-specific behavior or substitution of another market

### Requirement: Collection discovery and language links

Indexable canonical pages and their sitemap alternates SHALL include x-default alongside English. The collection overview SHALL render the first visible cover without a reveal delay and emit CollectionPage with an ordered ItemList matching published cards.

#### Scenario: Navigation changes

- **WHEN** an operator hides or reorders a series
- **THEN** the first remaining cover loads eagerly and the structured list follows actual visible links

### Requirement: Approved search heading and safe handle correction

The storefront SHALL use the hidden homepage H1 “is.offy — Designer Plush Bag Charms & Collectible Art Toys” and preserve the visible ALL LOOKS heading, current visible series, indexed gift pages, and verified social profiles. Explicit aliases and verified conditional product redirects SHALL preserve query values, including repeated campaign and market parameters.

#### Scenario: Pending handle correction

- **WHEN** the legacy gurardian-angel handle still resolves
- **THEN** serve that product without probing the replacement or redirecting

#### Scenario: Confirmed correction

- **WHEN** the old handle no longer resolves and guardian-angel returns the original Shopify product ID in the selected market
- **THEN** return a permanent redirect to the corrected path preserving query values
- **AND** do not redirect on service failure, a missing replacement or a different product ID

#### Scenario: Explicit alias

- **WHEN** a registered historical product URL includes market or attribution parameters
- **THEN** redirect permanently to its mapped product and retain every query value

### Requirement: Asset integrity and measured optimization

Public asset cleanup SHALL require evidence of no remaining dependencies including published and saved homepage configurations. Optimized artwork SHALL preserve intended detail, layout and transparency.

#### Scenario: An image cannot be proven unused

- **WHEN** the reference audit is incomplete, a configuration references the file or external use remains unresolved
- **THEN** retain the original path and record the blocker

### Requirement: Refresh valid collection metadata without serving expired data

Only structural collection metadata SHALL opt into refresh ahead. Prices, inventory and purchasability SHALL never enter this cache. Background failures SHALL NOT extend the original deadline.

#### Scenario: A request arrives in the refresh window

- **WHEN** multiple requests hit a still-valid key near its deadline
- **THEN** serve the valid value immediately and start at most one refresh per key

#### Scenario: Expired key with a failed refresh

- **WHEN** a caller arrives at or after the deadline and the shared load fails
- **THEN** propagate failure without returning stale content and allow a later retry

#### Scenario: Eviction during refresh

- **WHEN** a background load finishes after a clear operation
- **THEN** its pre-clear result cannot repopulate the cleared key
