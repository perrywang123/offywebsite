## MODIFIED Requirements

### Requirement: Homepage renders brand content

The homepage SHALL render the enabled Hero → NEWS → Shop by Category (FEATURED, separate applicable REGIONAL EXCLUSIVE, then All Products circular thumbnails) → bag-charm teaser → collaboration → newsletter → upcoming IPs. The All Products roster SHALL enumerate the verified current-market non-merch catalog, independently of the six-item recommendation limit. Each roster entry SHALL consist only of its circular thumbnail and product name, linked to the product detail. Each roster thumbnail SHALL use the current Shopify product photo whenever available, including for upcoming products. The removed homepage Marquee SHALL NOT render; the shared Header promo bar SHALL display the enabled announcements. Collaboration SHALL link to /policies/contact, and active copy SHALL not use the retired playcoretoys.com contact. The original three series memberships, routes and ordering SHALL remain independent of homepage curation.

#### Scenario: Product and brand sections

- **WHEN** the homepage loads normally
- **THEN** the stated sections render in order, with the All Products thumbnail roster after regionals and no replacement three-series link strip or homepage Marquee

#### Scenario: Independent roster availability

- **WHEN** recommendations are unavailable but the current-market full catalog is verified
- **THEN** the All Products roster remains available; if its own read fails it is withheld without fabricated or stale products

#### Scenario: Incoming product has a published photo

- **WHEN** the verified catalog contains an upcoming product with a Shopify photo
- **THEN** its roster entry shows that photo in the existing circular thumbnail and links to the public product preview
- **AND** an upcoming product whose Shopify photo is absent retains the question-mark placeholder

#### Scenario: A roster product has a purchase status

- **WHEN** an entry represents a restocking, held, unavailable or upcoming product
- **THEN** the roster uses the same thumbnail and name layout and provides its detail link without additional purchase copy
