## ADDED Requirements

### Requirement: Collection discovery and language links

Indexable canonical pages and their sitemap alternates SHALL include x-default alongside English. The collection overview SHALL render the first visible cover without a reveal delay and emit CollectionPage with an ordered ItemList matching published cards.

#### Scenario: Navigation changes

- **WHEN** an operator hides or reorders a series
- **THEN** the first remaining cover loads eagerly and the structured list follows actual visible links

### Requirement: Approved search heading and safe handle correction

The storefront SHALL use the hidden homepage H1 “is.offy — Designer Plush Bag Charms & Collectible Art Toys” and preserve the visible ALL LOOKS heading, current visible series, indexed gift pages, and verified social profiles. It SHALL avoid premature product redirects.

#### Scenario: Pending handle correction

- **WHEN** the legacy gurardian-angel handle resolves to a product
- **THEN** keep the URL working and do not activate a redirect

#### Scenario: Confirmed correction

- **WHEN** the old handle no longer resolves and guardian-angel returns the original Shopify product ID
- **THEN** return a permanent redirect to the corrected path, keeping the request's market selection
- **AND** never redirect to a missing or different product or interpret a service failure as a missing product
