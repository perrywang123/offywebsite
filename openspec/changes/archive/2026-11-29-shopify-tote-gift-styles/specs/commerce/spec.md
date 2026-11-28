## ADDED Requirements

### Requirement: Shopify illustrated tote gift styles

The `offy-illustrated-tote-bag` product route SHALL present the responsive illustrated Style selector with two columns below 768px and four columns where desktop space allows. The Shopify Storefront option and its variants, order, images and availability SHALL be the sources for styles in the current market. The approved gift heading and eligibility copy SHALL identify the product as a gift. The page SHALL open on the product gallery until a shopper selects a style or visits a valid variant link. Browsing the gallery SHALL NOT change the selected variant. The gift SHALL have no standalone Buy Now action.

#### Scenario: The shopper selects a style

- **WHEN** the shopper selects a Shopify style using touch, mouse or keyboard
- **THEN** its image becomes the active gallery image, and the selected option and mobile action display the same style
- **AND** a saved or linked style is restored only when its variant still exists for the product

#### Scenario: A qualifying bag claims or replaces the gift

- **WHEN** the shopper selects an available reward variant and the bag contains at least three eligible paid pieces under the active Shopify rule
- **THEN** one gift row can be added or replaced, keeping only the product code, quantity and Shopify variant ID in saved bag data
- **AND** the bag displays the selected style and its market-verified image
- **AND** successful checkout preparation sends the selected variant as the Shopify cart line merchandise ID
- **AND** the storefront checks that Shopify preserved the chosen gift and requested paid quantities before redirecting

#### Scenario: Qualification or chosen style is invalid

- **WHEN** the active rule, three-piece threshold, one-use cap, reward variant or market availability cannot be verified, or the bag no longer meets the rule
- **THEN** the gift remains unclaimable and checkout with the gift is refused before Shopify cart creation
- **AND** the bag gives an actionable message and retains the item for replacement or removal
- **AND** an older gift line without a variant requires an explicit style selection

#### Scenario: The shopper submits repeated gifts or tries a legacy payment route

- **WHEN** a checkout request exceeds one tote across styles or sends the tote through a non-Shopify checkout route
- **THEN** the request fails before creating a payment session or Shopify cart

## MODIFIED Requirements

### Requirement: Product catalog

Commercial product facts SHALL come exclusively from successful Shopify responses in the selected market. Site configuration SHALL define the route-to-collection mappings, including the three original series and the seasonal `limited-christmas-edition` series, and merch ordering. Local product snapshots, local translated names and local commercial overrides SHALL NOT substitute for missing or failed Shopify data. A failed fetch SHALL NOT be represented as a successful empty catalog, a zero price or a sold-out product. Cache revalidation failures SHALL NOT expose stale product facts as current ones.

#### Scenario: Catalog reflects the current Shopify market

- **WHEN** the catalog renders successfully
- **THEN** its members and commercial fields come from Shopify in that market, without a hardcoded product count
- **AND** ordinary products use the same first-variant price and availability as detail and checkout, while the illustrated tote gift uses the shopper's verified selection for bag and checkout

#### Scenario: Shopify cannot be reached

- **WHEN** transport, authentication, GraphQL validation or required-field validation fails
- **THEN** the affected commercial surface shows an unavailable state without local products or prices

#### Scenario: Seasonal membership and release gate

- **WHEN** Shopify reports a product belongs to the seasonal collection
- **THEN** it is classified through registered series membership and is excluded from merchandise grouping
- **AND** its Coming Soon state and purchase eligibility continue to use the Shopify release and availability fields
