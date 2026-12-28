## ADDED Requirements

### Requirement: US brand-first title pilot

The feed SHALL limit the brand-first title format to five Shopify product IDs corresponding to Mint Breeze, Pink Mallow, Petite Bunny, Burger Doll and Slowday. The experiment SHALL change only the US `g:title` for these eligible bag charms. All other fields, offer ordering, eligibility, storefront output and non-US feeds SHALL retain their existing behavior.

#### Scenario: Selected US offer

- **WHEN** the default feed or a request resolving to US includes a selected charm
- **THEN** its title follows `is.offy <design> Plush Bag Charm – OFFY <series>` using the cleaned live design and verified series, with the existing XML escaping and length limit

#### Scenario: Controls and identity

- **WHEN** a product shares a name or reuses a handle, or a selected product becomes ineligible
- **THEN** no other product joins the pilot and the existing eligibility checks still apply
- **AND** a renamed selected product keeps its selection by ID and uses its current name

#### Scenario: Other markets

- **WHEN** any supported non-US market includes a selected item
- **THEN** its normal title and all other offer fields remain unchanged
