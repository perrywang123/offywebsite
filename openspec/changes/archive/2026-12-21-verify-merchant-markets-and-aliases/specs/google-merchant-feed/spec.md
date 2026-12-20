## ADDED Requirements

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
