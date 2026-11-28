## MODIFIED Requirements

### Requirement: Series and catalog presentation

Catalog and series pages SHALL render current Shopify names and product facts with sticky category navigation when those data are available. The site SHALL register explicit route-to-collection mappings. The existing overview cards SHALL retain their whole-series editorial photos. The `limited-christmas-edition` series SHALL use the Shopify collection title and current cover in the standard responsive series card and detail hero regardless of the source image ratio. Local series titles SHALL NOT replace failed or removed Shopify collections. Unavailable data SHALL show the approved recovery presentation.

#### Scenario: Series identity

- **WHEN** outdoor-sporty or playful-life successfully renders
- **THEN** its image shows the streetwear/sport or dress-up group respectively, with the Shopify collection title

#### Scenario: Seasonal series is published in Shopify

- **WHEN** Shopify returns the registered `limited-christmas-edition` collection
- **THEN** its current title and series link appear in the desktop Shop menu, mobile navigation, footer, series overview, catalog category tabs and sitemap
- **AND** its overview card and detail hero use the current Shopify collection cover with the same responsive sizing, image fit, title overlay, series number and product count as the original series
- **AND** the series page lists the current Shopify products, with available product previews linked to their canonical detail routes
- **AND** existing homepage banner configuration and Featured selection remain unchanged

#### Scenario: Seasonal series is withdrawn

- **WHEN** Shopify confirms the seasonal collection is absent
- **THEN** its navigation and overview entries are omitted, its direct route is not found and the remaining catalog can still render
