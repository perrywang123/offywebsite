## MODIFIED Requirements

### Requirement: Verified purchase destination for merchant links

Product pages SHALL use the live Shopify offer in its returned currency independently of merchant feed currency requirements. Both checkout intents SHALL continue using the confirmed destination and enforce stale-destination protection before creating a cart.

#### Scenario: Mismatched offer

- **WHEN** Shopify returns a valid offer in another currency for a tagged product page
- **THEN** render the live price and currency in the page and structured offer without withholding the product or marking it unindexable due to this difference

#### Scenario: First-time visitor confirms the offer

- **WHEN** a shopper confirms a GB or SG offer despite a different detected region
- **THEN** the confirmed preference drives the catalog and Shopify buyer identity for bag and immediate checkout

#### Scenario: Conflicting checkout response

- **WHEN** the returned Shopify cart explicitly contradicts the confirmed US, GB or SG country or expected currency
- **THEN** record a best-effort market mismatch diagnostic with only expected and returned market codes
- **AND** continue all existing gift and purchase checks and return the checkout link on success even if diagnostic recording fails

#### Scenario: No evidence of a conflict

- **WHEN** neither returned field explicitly conflicts or the destination is outside these three markets
- **THEN** do not record a mismatch or alter checkout
