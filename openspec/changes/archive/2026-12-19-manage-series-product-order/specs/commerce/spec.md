## MODIFIED Requirements

### Requirement: Complete same-series recommendations

The product detail More from this series section SHALL render every other product from the complete successful current-market Shopify series query in the same display order as that series, excluding the current product and keeping the responsive grid. A validated source series MAY disambiguate overlapping memberships. Unassigned merchandise without an applicable series SHALL keep its own group. Product facts, gallery and purchase controls SHALL remain Shopify-authoritative.

#### Scenario: Series exceeds six other products

- **WHEN** Shopify returns more than six other products
- **THEN** all appear once in collection display order including items beyond the sixth position

#### Scenario: Current product or no other products

- **WHEN** the collection includes the current product
- **THEN** exclude it and omit the section if no others remain

#### Scenario: Recommendation read fails

- **WHEN** the Shopify collection read fails
- **THEN** keep the verified main product and omit unverified recommendations without local product substitutes

#### Scenario: Overlapping series

- **WHEN** a visitor follows a collection link to a member of multiple series
- **THEN** use that verified series for the recommendations while keeping the canonical product, commercial classification and purchase controls unchanged
