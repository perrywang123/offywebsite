## ADDED Requirements

### Requirement: Optional gift recovery in the shopping bag

The cart page and drawer SHALL reconcile the tote and SWAN QUEEN independently. They SHALL remove confirmed invalid gifts from saved lines, totals and checkout and explain how to reclaim them. A temporarily unverifiable selection SHALL be preserved for retry but excluded from checkout with explicit labeling. The storefront SHALL NOT substitute a style, submit a gift alone, weaken any paid line check, or retry checkout automatically. It SHALL check the zero final line amount in the matching currency for each selected gift before redirecting.

#### Scenario: A gift becomes invalid
- **WHEN** a saved style is missing or conflicting, unavailable in this market, sold out, over the gift cap, or no longer qualifies
- **THEN** remove just that reward and offer a route to reselect, reclaim or continue shopping
- **AND** preserve every paid item and other valid gift and show an empty bag when no purchases remain

#### Scenario: A gift lookup temporarily fails or checkout rejects a gift
- **WHEN** gift lookup or rule verification fails independently of the paid catalog, or a gift fails final checks
- **THEN** provide an explicit way to proceed without the affected gift and allow a retry
- **AND** block unavailable, held, mixed-currency or over-limit purchases as before and continue server validation of submitted gifts

## MODIFIED Requirements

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
- **AND** the bag gives an actionable message and excludes the gift with a reselection or retry option
- **AND** an older gift line without a variant requires an explicit style selection

#### Scenario: The shopper submits repeated gifts or tries a legacy payment route

- **WHEN** a checkout request exceeds one tote across styles or sends the tote through a non-Shopify checkout route
- **THEN** the request fails before creating a payment session or Shopify cart

### Requirement: Shopify SWAN QUEEN gift claim

The `swan-princess` route SHALL present SWAN QUEEN as a gift with a gallery and a bag-qualified claim action. The advertised minimum and eligibility SHALL come from the active Shopify buy-X-get-Y reward rule and current market product data. The gift and tote reward lines, unavailable items, and zero-priced purchases SHALL be excluded from qualifying unit counts. Each order in Offy SHALL allow at most one SWAN QUEEN. The claim action SHALL use the verified Shopify reward variant. The bag and storefront checkout API SHALL require the same verified rule and qualification. A hosted checkout redirect SHALL require Shopify to confirm the requested quantities and a zero final line total for SWAN QUEEN. Normal purchase and legacy payment actions SHALL be unavailable for this gift.

#### Scenario: The bag has fewer qualifying units than the rule requires

- **WHEN** the Shopify rule requires six units and the bag contains five eligible units
- **THEN** the gift detail shows the bag's progress and provides a link to continue shopping
- **AND** a request that includes the gift fails before creating a Shopify cart

#### Scenario: The bag qualifies and the reward is available

- **WHEN** the bag satisfies the live Shopify minimum and the shopper claims the gift
- **THEN** the bag contains one gift line and repeated claims keep one
- **AND** Shopify checkout opens only after the selected reward and eligible lines are confirmed and the reward total is zero

#### Scenario: The bag drops below the threshold or the reward is unavailable

- **WHEN** an existing gift loses eligibility, is sold out, or rules cannot be verified
- **THEN** the bag explains how to continue and excludes the affected gift with a reclaim or retry option
- **AND** the paid items remain available for checkout after resolving the gift

#### Scenario: Shopify reports a charge for a gift

- **WHEN** Shopify returns a cart containing the reward with a nonzero or unverified final line total
- **THEN** the shopper receives an actionable checkout error and stays in the bag
