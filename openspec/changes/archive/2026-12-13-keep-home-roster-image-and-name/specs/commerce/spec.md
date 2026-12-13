## MODIFIED Requirements

### Requirement: Shopify temporary purchase hold

A product published to the Shopify Storefront whose `custom.product_status` is `on hold` after normalization SHALL remain browsable. The English storefront SHALL display **Sold out** in product displays and at purchase entry points outside the homepage's circular All Products roster. The hold SHALL take precedence over preview and inventory state. The storefront SHALL neither offer Add to Bag or Buy Now for the held product nor offer a gift claim if it is a reward. The Shopify checkout provider SHALL re-read the state and refuse the held line before cart creation. This includes the normal bag path, direct purchase, and the legacy checkout entry. Held products SHALL be excluded from paid units that qualify the bag for a gift.

#### Scenario: A Shopify product still has inventory but is on hold

- **WHEN** Shopify reports the product as available for sale and its status is on hold
- **THEN** its link and description remain available and the purchase area displays **Sold out** with **No restock planned at this time.**
- **AND** the storefront does not accept purchases or gift claims for that product

#### Scenario: A held product appears in the homepage roster

- **WHEN** the circular All Products roster lists a held product
- **THEN** the thumbnail and name link to the product detail without a Sold out badge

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
