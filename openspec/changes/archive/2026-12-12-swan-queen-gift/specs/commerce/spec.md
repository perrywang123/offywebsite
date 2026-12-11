## ADDED Requirements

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
- **THEN** the bag explains how to continue and retains the affected line for removal
- **AND** the paid items remain available for checkout after resolving the gift

#### Scenario: Shopify reports a charge for a gift

- **WHEN** Shopify returns a cart containing the reward with a nonzero or unverified final line total
- **THEN** the shopper receives an actionable checkout error and stays in the bag
