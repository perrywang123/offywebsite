## ADDED Requirements

### Requirement: Shopify restocking shipping notice

A product published to the Shopify Storefront and currently purchasable in the visitor's market SHALL show a restocking shipping notice when its `custom.product_status` single-line text value is `restocking` after trimming and case normalization. In English the copy SHALL read **Restocking** and **May take longer to ship**. The site SHALL show the notice above the purchase actions on desktop and in the existing sticky purchase bar on mobile, and below the affected item's price in the verified shopping bag drawer and page. The notice SHALL leave price, quantity and checkout eligibility to their existing rules. The storefront SHALL render the general notice regardless of any `custom.expected_ship_date` value.

#### Scenario: A product is purchasable during restocking

- **WHEN** Shopify returns a published product with the restocking flag and the product is available for purchase in the visitor's market
- **THEN** the detail page and affected bag line show the compact notice
- **AND** Add to Bag, Buy Now and bag checkout use the existing purchase flow for the product

#### Scenario: A product has no applicable notice

- **WHEN** the metafield is absent, unsupported or no longer restocking, or the product is a preview or unavailable to purchase in the visitor's market
- **THEN** the item uses its existing availability presentation without a restocking notice

#### Scenario: A restocking product is in draft

- **WHEN** Shopify no longer returns the product in the Storefront
- **THEN** the public product route and bag detail lookup treat it as absent and the live catalog omits it
