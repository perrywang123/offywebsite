## 1. Spec & TDD Red Tests

- [x] Author and validate OpenSpec change `2026-12-20-serp-and-crawl-performance`.
- [x] Add failing tests for `productSearchCopy` (doll-series auto `Plush Bag Charm` fallback, non-doll guard, operational boilerplate stripping) and `productImageAlt`.
- [x] Add failing tests for `productJsonLd` (`PreOrder` + `availabilityStarts`, `shippingDetails`, `hasMerchantReturnPolicy`, boilerplate-stripped description), `organizationJsonLd`, and `collectionPageJsonLd`.
- [x] Add failing tests for `middleware.ts` (`/en` 308 permanent redirect), `robots.ts` (`/r/`, `/discount/`, `/__shopify/`), `sitemap.ts` + `sitemap.xml/route.ts` (multi-market aggregation, draft exclusion, `<image:image>` + `<lastmod>`), and `ttl-cache.ts` (coalescing, strict TTL expiry, fail-closed on error).
- [x] Add failing component/page tests for `ProductGrid` above-the-fold non-Reveal + `priority`, PDP `untitled-*` `noindex`, PDP `<details>` specs block, `OrderGiftDetail` breadcrumb JSON-LD, `/products` & `/collections/[series]` `CollectionPage` JSON-LD, and `/bag-charm` heading spacing + `/products` link.

## 2. Implementation (Green & Refactor)

- [x] Implement `src/server/shopify/ttl-cache.ts` and optimize `regional.ts`, `localization.ts`, `catalog.ts`, and `products.ts` (`altText`, `updatedAt`, lower nested collection cost).
- [x] Update `src/lib/catalog/types.ts` and `src/server/catalog/live.ts` to carry `imageAlts` and `updatedAt`.
- [x] Update `src/lib/seo/metadata.ts` and `src/lib/seo/jsonld.ts`.
- [x] Update `src/middleware.ts`, `src/app/robots.ts`, `src/server/catalog/sitemap.ts`, and `src/app/sitemap.xml/route.ts`.
- [x] Update `ProductGallery.tsx`, `ProductCard.tsx`, `ProductGrid.tsx`, `src/lib/catalog/brand.ts`, `src/app/[locale]/page.tsx`, `src/app/[locale]/products/page.tsx`, `src/app/[locale]/collections/[series]/page.tsx`, `src/app/[locale]/products/[code]/page.tsx`, and `src/app/[locale]/bag-charm/page.tsx`.
- [x] Update `docs/seo-plan.md` and `DESIGN.md` with the new baseline.

## 3. Verification & Archive

- [x] Run `pnpm typecheck`, `pnpm lint`, `pnpm test`, Prettier check on touched files, and `pnpm build`.
- [x] Verify real live Shopify HTML, JSON-LD, sitemap.xml, robots.txt, 308 redirect, TTFB, and mobile/desktop visual rendering on a local production build.
- [x] Archive OpenSpec change and verify `openspec validate search-visibility --type spec --strict`.
