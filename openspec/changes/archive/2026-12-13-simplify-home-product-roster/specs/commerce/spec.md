## MODIFIED Requirements

### Requirement: Shopify restocking shipping notice

Published products SHALL derive their temporary purchase status from the `custom.product_status` single-line text metafield. The storefront SHALL ignore letter case and surrounding whitespace and recognize both `restocking` and `redstocking`. A purchasable restocking product SHALL show **Restocking** and its expected shipping date from a valid Shopify `custom.expected_ship_date` date metafield on the surfaces specified below. The date SHALL retain its calendar day in every time zone. Detail and bag views SHALL use **May take longer to ship** when no valid date is available. Product cards SHALL retain their links. The status SHALL leave price, quantity and eligibility subject to existing purchase rules.

#### Scenario: A product is purchasable during restocking

- **WHEN** Shopify returns a published, purchasable product with the restocking flag and an expected shipping date
- **THEN** homepage product cards, product and series lists, detail purchase areas, related products and the verified bag display the badge and date
- **AND** Add to Bag, Buy Now and checkout follow the existing purchase rules

#### Scenario: A restocking product appears in the homepage roster

- **WHEN** a restocking product appears in the homepage's circular All Products roster
- **THEN** its thumbnail and name link to its product detail, with both restocking badge and shipping estimate omitted

#### Scenario: A product is restocking without a valid shipping date

- **WHEN** a purchasable restocking product has an empty, malformed or unsupported expected date
- **THEN** the product remains purchasable and its detail and bag views show the general shipping notice

#### Scenario: A product has no applicable notice

- **WHEN** the status is absent, unrecognized or has an unsupported type, or a restocking product is in preview or unavailable to purchase in the visitor's market
- **THEN** the storefront follows existing availability and preview rules without a restocking estimate

#### Scenario: A restocking product is in draft

- **WHEN** Shopify no longer returns the product in the Storefront
- **THEN** the public product route and bag detail lookup treat it as absent and the live catalog omits it
