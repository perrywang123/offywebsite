## MODIFIED Requirements

### Requirement: Shopify restocking shipping notice

Published products SHALL derive their temporary purchase status from the `custom.product_status` single-line text metafield. The storefront SHALL ignore letter case and surrounding whitespace and recognize both `restocking` and `redstocking`. The English storefront SHALL label a purchasable restocking product **Pre-order** on the surfaces specified below and show its expected shipping date from a valid Shopify `custom.expected_ship_date` date metafield. The date SHALL retain its calendar day in every time zone. Detail and bag views SHALL use **May take longer to ship** when no valid date is available. Product cards SHALL retain their links. The status SHALL leave price, quantity and eligibility subject to existing purchase rules.

#### Scenario: A product is purchasable during restocking

- **WHEN** Shopify returns a published, purchasable product with the restocking flag and an expected shipping date
- **THEN** homepage product cards, product and series lists, detail purchase areas, related products and the verified bag display the Pre-order badge and date
- **AND** Add to Bag, Buy Now and checkout follow the existing purchase rules

#### Scenario: A restocking product appears in the homepage roster

- **WHEN** a restocking product appears in the homepage's circular All Products roster
- **THEN** its thumbnail and name link to its product detail, with both the Pre-order badge and shipping estimate omitted

#### Scenario: A product is restocking without a valid shipping date

- **WHEN** a purchasable restocking product has an empty, malformed or unsupported expected date
- **THEN** the product remains purchasable and its detail and bag views show the Pre-order badge and general shipping notice

#### Scenario: A product has no applicable notice

- **WHEN** the status is absent, unrecognized or has an unsupported type, or a restocking product is in preview or unavailable to purchase in the visitor's market
- **THEN** the storefront follows existing availability and preview rules without a restocking estimate

#### Scenario: A restocking product is in draft

- **WHEN** Shopify no longer returns the product in the Storefront
- **THEN** the public product route and bag detail lookup treat it as absent and the live catalog omits it

### Requirement: Shopify temporary purchase hold

A product published to the Shopify Storefront whose `custom.product_status` is `on hold` after normalization SHALL remain browsable. The English storefront SHALL display **Sold out** in product displays and at purchase entry points. The hold SHALL take precedence over preview and inventory state. The storefront SHALL neither offer Add to Bag or Buy Now for the held product nor offer a gift claim if it is a reward. The Shopify checkout provider SHALL re-read the state and refuse the held line before cart creation. This includes the normal bag path, direct purchase, and the legacy checkout entry. Held products SHALL be excluded from paid units that qualify the bag for a gift.

#### Scenario: A Shopify product still has inventory but is on hold

- **WHEN** Shopify reports the product as available for sale and its status is on hold
- **THEN** its link and description remain available and the purchase area displays **Sold out** with **No restock planned at this time.**
- **AND** the storefront does not accept purchases or gift claims for that product

#### Scenario: A product in the shopper's bag is put on hold

- **WHEN** verification of an existing bag finds an on-hold product
- **THEN** the affected line remains visible and removable with a Sold out label
- **AND** the bag prevents an increase in quantity or checkout with the item and asks the shopper to remove the sold-out items to continue

#### Scenario: A checkout request arrives with stale product facts

- **WHEN** the server reads an on-hold status for a submitted item
- **THEN** it returns a failure that identifies the affected item before creating a cart or redirecting
- **AND** the storefront describes the affected item as sold out

#### Scenario: A hold is removed

- **WHEN** a fresh read no longer finds a hold
- **THEN** the storefront follows the product's current Shopify stock, launch schedule and other purchase rules
