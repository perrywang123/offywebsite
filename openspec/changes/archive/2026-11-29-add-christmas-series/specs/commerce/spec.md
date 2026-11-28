## MODIFIED Requirements

### Requirement: Product catalog

Commercial product facts SHALL come exclusively from successful Shopify responses in the selected market. Site configuration SHALL define the route-to-collection mappings, including the three original series and the seasonal `limited-christmas-edition` series, and merch ordering. Local product snapshots, local translated names and local commercial overrides SHALL NOT substitute for missing or failed Shopify data. A failed fetch SHALL NOT be represented as a successful empty catalog, a zero price or a sold-out product. Cache revalidation failures SHALL NOT expose stale product facts as current ones.

#### Scenario: Catalog reflects the current Shopify market

- **WHEN** the catalog renders successfully
- **THEN** its members and commercial fields come from Shopify in that market, without a hardcoded product count, using the same first-variant price and availability as detail and checkout

#### Scenario: Shopify cannot be reached

- **WHEN** transport, authentication, GraphQL validation or required-field validation fails
- **THEN** the affected commercial surface shows an unavailable state without local products or prices

#### Scenario: Seasonal membership and release gate

- **WHEN** Shopify reports a product belongs to the seasonal collection
- **THEN** it is classified through registered series membership and is excluded from merchandise grouping
- **AND** its Coming Soon state and purchase eligibility continue to use the Shopify release and availability fields

### Requirement: Complete same-series recommendations

The product detail More from this series section SHALL render every other product returned by the successful complete Shopify series query for the selected visitor market, without a six-product display cap. It SHALL exclude the current product, preserve Shopify response order and the existing responsive grid, and keep merch recommendations separate from registered doll series. Product facts SHALL remain Shopify-authoritative; the existing gallery and purchase controls SHALL remain unchanged.

#### Scenario: Series exceeds six other products

- **WHEN** Shopify returns more than six other products in the current series and market
- **THEN** all of them appear once in the recommendation grid, in response order, including those beyond the former sixth position

#### Scenario: Current product or no other products

- **WHEN** the series response includes the current product
- **THEN** it is excluded from the recommendation cards; if no other products remain, the recommendation section is omitted

#### Scenario: Recommendation read fails

- **WHEN** the corresponding Shopify series read fails
- **THEN** the page keeps the verified main product and omits unverified recommendations without a local product fallback
