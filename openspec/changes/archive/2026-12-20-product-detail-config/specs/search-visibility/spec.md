## MODIFIED Requirements

### Requirement: Search intent and entity evidence

The purchasable bag charm entry SHALL use the existing live `/products` listing. The `/bag-charm` teaser SHALL remain explicitly upcoming, render properly spaced heading copy (`FASHIONABLE BAG CHARM COLLECTION`), and link shoppers to `/products` for currently available plush bag charms. Product structured data SHALL use the same live price, currency, and availability (`InStock`, `PreOrder` with `availabilityStarts` for purchasable restocking products, or `OutOfStock`) as the visible page, link stable brand, seller and website entities including published organization legal name and support contact, and attach verified worldwide shipping (`$15.00 USD` flat rate plus delivery window when verified) and truthful return policy metadata (`MerchantReturnNotPermitted` linking to `/policies/returns`) for paid ordinary products without fabricating reviews or unsupported claims. Catalog (`/products`) and series (`/collections/[series]`) pages SHALL emit `CollectionPage` + `ItemList` structured data, gift detail routes SHALL emit `BreadcrumbList` structured data, and ordinary doll PDPs SHALL support admin-configurable crawlable native HTML specifications (hidden, collapsed by default, or expanded by default) with shipping and policy links.

#### Scenario: Visitor shops in a non-US market

- **WHEN** a product page shows a Shopify GBP or HKD price
- **THEN** its structured Offer uses that same amount and currency, not a forced USD amount

#### Scenario: Prospective collection

- **WHEN** `/bag-charm` is crawled
- **THEN** the title and description identify an upcoming collection and do not claim the teaser items can be purchased
- **AND** the visible heading renders with proper word spacing and links shoppers to `/products`

#### Scenario: Purchasable Pre-order product structured data

- **WHEN** a purchasable product has `purchaseStatus.kind === "restocking"` with an expected ship date
- **THEN** its `Product` JSON-LD `offers.availability` is `https://schema.org/PreOrder` with `availabilityStarts` set to that calendar date
