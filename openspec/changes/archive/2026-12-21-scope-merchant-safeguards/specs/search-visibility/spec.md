## MODIFIED Requirements

### Requirement: Approved search heading and safe handle correction

The storefront SHALL use the hidden homepage H1 “is.offy — Designer Plush Bag Charms & Collectible Art Toys” and preserve the visible ALL LOOKS heading, current visible series, indexed gift pages, and verified social profiles. Explicit aliases and verified conditional product redirects SHALL preserve query values, including repeated campaign and market parameters.

#### Scenario: Pending handle correction

- **WHEN** the legacy gurardian-angel handle still resolves
- **THEN** serve that product without probing the replacement or redirecting

#### Scenario: Confirmed correction

- **WHEN** the old handle no longer resolves and guardian-angel returns the original Shopify product ID in the selected market
- **THEN** return a permanent redirect to the corrected path preserving query values
- **AND** do not redirect on service failure, a missing replacement or a different product ID

#### Scenario: Explicit alias

- **WHEN** a registered historical product URL includes market or attribution parameters
- **THEN** redirect permanently to its mapped product and retain every query value
