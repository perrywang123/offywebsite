## ADDED Requirements

### Requirement: Shopify-sourced merchant listing enrichment

Merchant titles SHALL identify the OFFY design and product type, strip known launch and purchase boilerplate and align with the item's verified hierarchy. Descriptions SHALL use only Shopify product body content, without generated text, SEO fallbacks, duplicate paragraphs or recognized standalone shipping and release notices. The store product type SHALL include a parent path and the verified series for dolls without changing Google category IDs. No storefront metadata, purchase logic or Shopify data SHALL be modified.

#### Scenario: Matching evidence

- **WHEN** a Shopify product has color or material attributes
- **THEN** use readable English values in configured order, deduplicated and slash-separated, with up to three values for each field, ahead of descriptive or image-based evidence

#### Scenario: Missing attributes

- **WHEN** explicit attributes are absent
- **THEN** allow unambiguous material statements in the Shopify body or reviewed artwork still linked to the live product and matching the reviewed image version
- **AND** omit unsupported values rather than guessing based on a name, series or similar product

#### Scenario: Filtering commercial facts

- **WHEN** a feed is requested
- **THEN** preserve live identity, market, pricing, availability, image and link safeguards without extra per-item calls or writes
