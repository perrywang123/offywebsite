## 1. Spec & TDD Red Tests

- [x] Author and validate OpenSpec change `2026-12-20-product-detail-config`.
- [x] Add failing unit tests for `src/lib/product-detail-content.ts` (defaults, strict validation of custom guide images, safe destinations, duplicate IDs, tri-state display).
- [x] Add failing node DB/API tests for `src/server/product-detail-content/store.ts` & `media.ts` (WebP conversion with width/height, unpublished vs published media responses, atomic publish, revision conflict 409, missing image 400, audit entry, migration fallback).
- [x] Add failing storefront tests for `ProductDetailPhotos.tsx` (hidden guides skip Shopify fetch, custom guides render on ordinary dolls and omit on merch/upcoming, Shopify source preserves existing behavior) and `src/app/[locale]/products/[code]/page.test.tsx` (hidden, collapsed, expanded `<details open>`, custom heading/items/links).
- [x] Add failing admin tests for `AdminWorkspace.test.tsx` (`/admin/product-detail`), admin API route handling, and `ProductDetailEditor.test.tsx`.

## 2. Implementation (Green & Refactor)

- [x] Implement `src/lib/product-detail-content.ts`.
- [x] Update `src/server/db/schema.ts`, add `db/migrations/0021_product_detail_content.sql`, and update `db/migrations/meta/_journal.json`.
- [x] Implement `src/server/product-detail-content/media.ts`, `src/server/product-detail-content/store.ts`, and `src/app/api/product-detail-media/[id]/route.ts`.
- [x] Wire `/api/admin/kol/product-detail` and `/api/admin/kol/product-detail/media` in `src/app/api/admin/kol/[[...path]]/route.ts`.
- [x] Update `src/components/product/ProductDetailPhotos.tsx` and `src/app/[locale]/products/[code]/page.tsx` (and align fallback strings in `messages/{en,zh}.json`).
- [x] Implement `src/components/kol/ProductDetailEditor.tsx` and wire `/admin/product-detail` into `src/app/admin/[[...section]]/page.tsx`, `src/components/kol/AdminWorkspace.tsx`, `src/components/kol/AdminConsole.tsx`, and `src/app/admin/admin.css`.

## 3. Verification & Archive

- [x] Run `pnpm db:migrate`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, Prettier check on touched files, and `pnpm build`.
- [x] Verify end-to-end on local standalone production build (admin UI + storefront PDP across hidden/collapsed/expanded specs and hidden/Shopify/custom guide images, plus visual screenshots).
- [x] Archive OpenSpec change and validate specs strictly.
