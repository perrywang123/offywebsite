## Context

Offy already stores operator-managed storefront presentation config and uploaded images in the shared SQLite database (`homepage_content` + `homepage_images`, `product_priority`, `series_navigation`), published via `/api/admin/kol/*` with ingress + session + CSRF checks, optimistic locking (`revision`), and `kol_audit` entries. Product detail specification guides and editorial specs text are non-commercial presentation content and belong to the same pattern.

## Decisions

1. **Dedicated tables and media route (`product_detail_content`, `product_detail_images`, `/api/product-detail-media/[id]`)**
   - Keeps product detail configuration isolated from homepage publication transactions and image publication tracking.
   - Stores exact WebP output `width` and `height` on `product_detail_images` during upload so `ProductPhotoImage` and `ProductPhotoLightbox` render exact aspect ratios with zero CLS.
   - Public route serves only `published = true` rows (`Cache-Control: public, max-age=31536000, immutable`, `X-Content-Type-Options: nosniff`); admin preview route serves drafts behind `requireIngress` + `requireAdmin` with `no-store, private`.

2. **Guide images dual-mode with safe merch guard**
   - `guides.enabled = false` hides the guide photo section completely and avoids unnecessary Shopify `ProductDetailMedia` queries.
   - `guides.source = "shopify"` (default) preserves current per-product Shopify metafield/fallback reading with zero storefront regression.
   - `guides.source = "custom"` renders admin-configured enabled guide images only on ordinary doll PDPs (`product.series !== "merch" && !product.isUpcoming`) so doll size/material charts are never shown on totes, stickers, or unreleased previews.

3. **Tri-state specifications disclosure (`hidden` | `collapsed` | `expanded`)**
   - Directly models the operator controls: omit the `<details>` section (`hidden`), render collapsed (`collapsed`, default), or render open by default (`expanded`, `<details open>`).
   - Default 4 rows strictly match the verified site sources (`product-detail-media.ts` and `src/lib/faq.ts`) with no paraphrased discrepancies.

4. **Storefront read resilience**
   - `getPublishedProductDetailContent()` uses React `cache()` and falls back to `defaultProductDetailContent()` if the database table is not yet migrated (matching `getPublishedHomeContent()`). It never stores or substitutes commercial Shopify facts (prices, stock, SKU, variants).
