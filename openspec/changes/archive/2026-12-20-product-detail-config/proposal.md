# Change: Configurable Product Detail Specifications & Guide Images

## Why

The storefront product detail page currently splits product specifications across two static or Shopify-only paths: the two guide images (`SIZE & MEASUREMENTS` and `MATERIALS & CRAFT`) are read per-product from Shopify metafields/fallback image IDs with no hide switch, while the new crawlable `Details, sizing & shipping` block reads static strings from `messages/en.json` with no admin editing or visibility controls. Giving operators a unified admin workspace (`详情页配置`) lets them edit, upload, reorder, hide, or default-expand these non-commercial specification modules without code changes or deployments.

## What Changes

- Add shared `product_detail_content` and `product_detail_images` SQLite tables (Drizzle schema + migration `0021_product_detail_content.sql`).
- Add strict Zod model & defaults (`src/lib/product-detail-content.ts`) covering:
  - Guide images (`guides`): master `enabled` toggle, `source` (`"shopify"` | `"custom"`), and editable/uploadable guide image list (image URL/upload, alt text, natural dimensions, per-item `enabled`).
  - Specification disclosure block (`specs`): tri-state `display` (`"hidden"` | `"collapsed"` | `"expanded"`), editable `heading`, and editable/reorderable/toggleable specification rows with optional safe links, using verified official default copy.
- Add admin-guarded API endpoints under `/api/admin/kol/product-detail` (read, atomic optimistic-lock publish with audit log, WebP image upload with dimension extraction, draft media preview) and public immutable image route `/api/product-detail-media/[id]` (published images only).
- Add admin console tab `10 详情页配置` (`/admin/product-detail`) via `ProductDetailEditor` with two sub-tabs (`规格图模块` / `规格与运费段落`), live preview, image upload, and restore-defaults controls.
- Wire storefront PDP (`ProductDetailPhotos` and `/products/[code]`) to read published `product_detail_content` from SQLite via React `cache()` with safe fallback to defaults before migration, skipping Shopify detail-media queries when guides are hidden or set to custom global guides.

## Capabilities

### New Capabilities
- `product-detail-config`: Operator-managed configuration for PDP specification guide images and the `Details, sizing & shipping` block, including independent visibility controls and default-expanded state.

### Modified Capabilities
- `search-visibility`: Clarify that the crawlable native HTML specifications block on ordinary doll PDPs is admin-configurable (hidden, collapsed, or expanded by default) while shipping/returns structured data remains intact.

## Impact

- Database: new migration `db/migrations/0021_product_detail_content.sql` and schema tables `product_detail_content`, `product_detail_images`.
- Admin: new route `/admin/product-detail`, API endpoints under `/api/admin/kol/product-detail`, public media route `/api/product-detail-media/[id]`.
- Storefront: `ProductDetailPhotos` and `/products/[code]` dynamically honor published visibility, source mode, custom guide photos, and spec disclosure state without touching Shopify writes, prices, inventory, or checkout.
