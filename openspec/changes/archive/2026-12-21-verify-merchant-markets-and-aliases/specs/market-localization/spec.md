## ADDED Requirements

### Requirement: Verified purchase destination for merchant links

A tagged core-market PDP SHALL withhold conflicting currency offers. Once the destination is confirmed, both bag checkout and Buy Now SHALL carry the confirmed country to the Shopify cart request and keep the existing stale-destination guard.

#### Scenario: First-time visitor confirms the offer

- **WHEN** a shopper confirms a GB or SG offer despite a different detected region
- **THEN** the confirmed preference wins on reload, bag requests and checkout use that same country, and both Shopify context and buyer identity agree

#### Scenario: Mismatched offer

- **WHEN** the primary offer currency disagrees with the requested US, GB or SG market
- **THEN** use the existing retry state and do not publish a conflicting offer or purchase action

#### Scenario: Conflicting checkout response

- **WHEN** the returned cart explicitly contradicts the confirmed core-market destination or currency
- **THEN** the storefront must withhold the checkout URL and return the existing checkout error
