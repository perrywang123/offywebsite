# product-detail-config Specification

## Purpose

TBD - created by archiving change 2026-12-20-product-detail-config. Update Purpose after archive.

## Requirements

### Requirement: Configurable product detail guide images

The storefront SHALL read published product detail guide-image configuration from the shared SQLite database via React request caching, falling back to default Shopify-backed guides if unconfigured or before migrations run. Operators SHALL be able to toggle guide images on or off independently of the text specification block, choose between per-product Shopify guide media (`shopify`) and admin-managed uniform guide images (`custom`), and upload or specify safe Shopify CDN/uploaded media URLs with alt text, natural dimensions, ordering, and per-image visibility toggles. When `guides.enabled` is `false`, the storefront SHALL omit the specification guide-image section and SHALL NOT call Shopify product detail media queries. When `guides.source` is `custom`, uniform custom guide images SHALL render only on ordinary doll PDPs (excluding `merch` and upcoming preview products).

#### Scenario: Operator hides specification guide images

- **WHEN** an operator publishes `guides.enabled = false`
- **THEN** product detail pages omit the specification guide-image section and skip querying Shopify detail media

#### Scenario: Operator publishes custom uploaded guide images

- **WHEN** an operator uploads a guide image through `/api/admin/kol/product-detail/media`, selects `guides.source = "custom"`, and publishes
- **THEN** the uploaded WebP image is marked published, served via `/api/product-detail-media/[id]`, and rendered in the guide photo section and lightbox on ordinary doll PDPs while remaining omitted on `merch` and upcoming preview pages

### Requirement: Configurable PDP specification disclosure block

The storefront SHALL render the `Details, sizing & shipping` specification block on ordinary doll PDPs according to the published admin configuration: `hidden` omits the block completely, `collapsed` renders a closed native `<details>` element, and `expanded` renders an open native `<details open>` element. Operators SHALL be able to edit the summary heading, add/edit/reorder/delete/toggle individual specification entries and optional safe links, and reset entries to verified official defaults without editing code or writing to Shopify.

#### Scenario: Operator hides specification text block while keeping guide images

- **WHEN** an operator publishes `specs.display = "hidden"` and `guides.enabled = true`
- **THEN** ordinary doll PDPs still render specification guide images and omit the `<details data-product-specs>` block

#### Scenario: Operator sets specification text block to expanded by default

- **WHEN** an operator publishes `specs.display = "expanded"` with custom specification entries
- **THEN** ordinary doll PDPs render `<details data-product-specs open>` showing the configured heading, enabled entries, and safe links

### Requirement: Guarded atomic admin publication for product detail configuration

Admin endpoints under `/api/admin/kol/product-detail` SHALL enforce normal admin ingress, authenticated session, origin, and CSRF controls, validate image uploads (raster format, byte limit, WebP conversion with recorded width/height), reject stale revisions with HTTP `409` (`product_detail_changed`) and missing uploaded images with HTTP `400` (`product_detail_image_missing`), atomically persist the next revision and publish referenced images, and record an audit log entry without modifying Shopify.

#### Scenario: Concurrent admin publication conflict

- **WHEN** an operator submits a product detail configuration with an outdated `revision`
- **THEN** the server rejects the write with HTTP `409` and leaves the newer published configuration intact

#### Scenario: Unpublished draft image protection

- **WHEN** an image is uploaded in the admin editor but not yet published
- **THEN** the public `/api/product-detail-media/[id]` route returns HTTP `404` while the authenticated admin preview endpoint `/api/admin/kol/product-detail/media/[id]` returns the WebP image with `no-store, private` caching
