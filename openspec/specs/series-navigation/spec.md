# series-navigation Specification

## Purpose
Let OFFY operators control which Shopify collections appear in storefront navigation and in what order. Keep existing links, product availability and product priority independent of those settings.

## Requirements

### Requirement: Series entry management
The authenticated admin SHALL offer drag, keyboard, rank and menu ordering, visibility, activation, undo, a per-account local draft, market preview, published comparison and confirmation. New Shopify collections SHALL be pending until selected. The four registered series SHALL keep their original routes, cover rules and initial order.
#### Scenario: Operator adjusts a draft
- **WHEN** an operator enables a pending collection, moves it first and hides a series
- **THEN** phone and desktop preview reflect the draft while the public site remains unchanged until publication
- **AND** the operator can show the hidden series in its retained place, return an added collection to pending or restore defaults

### Requirement: Versioned publication
The site SHALL store only IDs, visibility and order for the current and previous versions in shared SQLite. Publication SHALL validate input against the current Shopify collections, require existing ingress, session and CSRF protection, and atomically check revision, save and audit. Shopify SHALL only be queried.
#### Scenario: Conflict, invalid input or failed read
- **WHEN** a stale revision, forged or duplicate ID, missing registered series or unavailable Shopify read is submitted
- **THEN** the published version stays unchanged
#### Scenario: Restore
- **WHEN** a previous version is loaded
- **THEN** it remains a draft until the operator confirms a new publication

### Requirement: Visible navigation and reachable routes
The storefront SHALL order visible entries consistently in Shop, mobile, footer, category tabs, series overview, sitemap and series numbering. All SHALL stay first. The site SHALL keep direct links for hidden series, omit their navigation and PDP breadcrumb, and not alter catalog membership, product priority, recommendations, editorial links or purchasing. Unpublished Shopify data SHALL NOT be recreated locally.
#### Scenario: Hidden series
- **WHEN** a series is hidden
- **THEN** its current Shopify page remains accessible directly without a public rank and its products remain in All
- **AND** if every entry is hidden visitors can still browse All
#### Scenario: Newly activated collection
- **WHEN** a pending collection becomes visible
- **THEN** its current market products and live collection data appear on its own route, and its otherwise unassigned products can link back to it
- **AND** a collection withdrawn from Shopify has no public entry or local product fallback
