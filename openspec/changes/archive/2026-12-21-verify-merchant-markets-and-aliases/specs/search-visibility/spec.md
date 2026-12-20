## MODIFIED Requirements

### Requirement: Approved search heading and safe handle correction

The storefront SHALL use the hidden homepage H1 “is.offy — Designer Plush Bag Charms & Collectible Art Toys” and preserve the visible ALL LOOKS heading, current visible series, indexed gift pages, and verified social profiles. Permanent product redirects SHALL require an explicitly approved mapping following a verified Shopify rename and preserve market and attribution parameters.

#### Scenario: Pending handle correction

- **WHEN** the legacy gurardian-angel handle has no approved alias
- **THEN** resolve it normally without scheduling a redirect, probing a guessed replacement, or interpreting a service outage as a rename

#### Scenario: Confirmed correction

- **WHEN** the merchant has verified the replacement in Shopify and the explicit old-to-new mapping is released
- **THEN** return a permanent 308 to the replacement path with the original query string values
