# Design: SERP Presentation, Structured Data, Index Hygiene & Storefront TTFB

## 1. Metadata & Description Boilerplate Stripping

- `src/lib/seo/metadata.ts`:
  - `productSearchCopy(product, locale)` accepts optional `series` and `code` (backward compatible with existing partial shapes).
  - Ordinary doll classification: `series` is one of `["princess-lady", "outdoor-sporty", "playful-life", "limited-christmas-edition"]`, `code` is not an order gift (`offy-illustrated-tote-bag`, `swan-princess`) and not `untitled-*`, and `name` does not already mention `plush`, `bag charm`, `tote`, `sticker`, `glasses`, or `gift`.
  - When `locale !== "zh"`, `product.seo?.title` is blank, and the product is an ordinary doll: if `${name} Plush Bag Charm | is.offy` is `<= 65` chars, use `${name} Plush Bag Charm | is.offy`; otherwise fall back to `branded(name)`.
  - `cleanProductDescriptionText(product, locale)`: runs `extractProductStyling` and `extractEstimatedDelivery` on `descriptionBlocks` (or strips recognized standalone operational lines from plain `description`) and returns remaining story text; if stripping leaves nothing, returns the original text safely. Used by both `productSearchCopy` (when `seo.description` is blank) and `productJsonLd` (`Product.description`).

## 2. Merchant Listing Structured Data (`src/lib/seo/jsonld.ts`)

- `productJsonLd`:
  - `availability`: `!product.isAvailable` → `OutOfStock`; `product.purchaseStatus?.kind === "restocking"` → `PreOrder` (plus `availabilityStarts: expectedShipDate` when set); else `InStock`.
  - For paid ordinary products (`product.priceCents > 0 && !product.isQuoteOnly`), attach:
    - `shippingDetails`: `OfferShippingDetails` with `$15.00 USD` `shippingRate`, `DefinedRegion` covering Offy's published shipping markets (`US, CA, GB, AU, NZ, SG, MY, TH, HK`), and `ShippingDeliveryTime` (`handlingTime` 1–3 days per FAQ 72h processing + `transitTime` derived strictly when a verified numeric `estimatedDelivery` day range exists on an in-stock product).
    - `hasMerchantReturnPolicy`: `MerchantReturnPolicy` with `applicableCountry` matching the shipping region, `returnPolicyCategory: "https://schema.org/MerchantReturnNotPermitted"`, and `merchantReturnLink: absoluteUrl(siteUrl, "/policies/returns")`, accurately reflecting Section 1.2 of the published Returns & Refunds Policy (collectibles do not offer change-of-mind returns; defects/damage covered by free replacement within 14 days).
- `organizationJsonLd`: adds `legalName: "Whimcore Cultural Creative Co., Limited"`, `description`, and `contactPoint` (`contact@whimcoreofficial.com`, `customer support`).
- `collectionPageJsonLd`: emits `CollectionPage` with `mainEntity: ItemList` listing rendered products (`position`, `url`, `name`, `image`) for `/products` and `/collections/[series]`. Placed after the primary content on `/collections/[series]` so existing first-script `BreadcrumbList` DOM position remains intact.

## 3. Image Alt Text & Crawlable PDP Specs

- `src/server/shopify/products.ts` & `src/server/shopify/catalog.ts`: query `altText` on `images(first:10)` and `featuredImage`, exposing optional `imageAlts?: (string | null)[]` on `Product`.
- `productImageAlt(product, index, locale)`: prefers non-blank Shopify `imageAlts[index]`, falls back to `${name} – OFFY plush bag charm` (index 0) / `${name} – OFFY plush bag charm view ${index + 1}` (index > 0) for ordinary doll series, and `${name} – is.offy` for non-doll items.
- Ordinary doll PDPs render a collapsed native `<details>` block below `<ProductDetailPhotos>` (`Details, sizing & shipping`) exposing verified dimensions, materials/care, worldwide flat-rate shipping, and links to `/faq` and `/policies/returns`.

## 4. Index Hygiene & Crawler Directives

- `src/middleware.ts`: add `redirectEnPrefix` issuing HTTP `308` from `/en` and `/en/*` to `/` and `/*` (preserving query string), ahead of `next-intl` (which previously returned `307`).
- `src/app/robots.ts`: disallow `["/api/", "/checkout", "/cart", "/r/", "/discount/", "/__shopify/"]`.
- `src/server/catalog/sitemap.ts` + `src/app/sitemap.xml/route.ts`:
  - Aggregate products across `targetMarkets()` (`US, GB, SG, HK`), deduplicated by `code` (primary market failure still fails closed with 503; secondary market failures degrade gracefully without breaking the sitemap).
  - Exclude draft `untitled-*` handles (`isDraftGiftHandle(code)`).
  - Emit `<lastmod>` when Shopify `updatedAt` is present and `<image:image>` for products with images (`xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"`).
- `src/app/[locale]/products/[code]/page.tsx`: emit `robots: { index: false, follow: true }` for `untitled-*` handles; emit `BreadcrumbList` JSON-LD on `OrderGiftDetail` views.
- `src/lib/catalog/brand.ts` & `src/app/[locale]/bag-charm/page.tsx`: fix `FASHIONABLE BAG CHARM COLLECTION` spacing and add a clean link to `/products`.

## 5. Storefront TTFB & LCP Optimization (Fail-Closed, Zero Stale Fallback)

- Create a tiny reusable `src/server/shopify/ttl-cache.ts` (`createShortTtlCache(ttlMs)`):
  - Disabled automatically in Vitest (`process.env.VITEST`) so unit tests always exercise direct upstream behavior.
  - Coalesces concurrent in-flight promises (stampede protection when Googlebot crawls multiple pages simultaneously).
  - Expires strictly at `now >= expiresAt` and deletes rejected promises immediately — NEVER returns stale data on outage.
- Apply `createShortTtlCache` ONLY to non-price structural metadata:
  1. `regional.ts`: cache `getVisibilityIndex(scope)` handle membership sets for `120_000` ms (never caches prices/stock — `getHomeLooks` still merges live `priceCents`/`isAvailable` from `getLiveProductsBySeries`), and reuse `scope`'s current-country result instead of fetching `cc` twice!
  2. `localization.ts`: cache `getMarketCountries()` for `300_000` ms (shipping country list rarely changes).
  3. `catalog.ts`: coalesce/cache `fetchShopifyCollections()` metadata for `60_000` ms and lower nested `collections(first: 250)` → `collections(first: 25)` in `fetchShopifyProductsOutsideCollections` & `products.ts` (10× lower Shopify GraphQL query cost while retaining `pageInfo.hasNextPage` guard).
- `ProductGrid.tsx` + `ProductCard.tsx`: render first 4 cards (`i < 4`) without `<Reveal>` wrapper so above-the-fold images paint immediately at `opacity: 1`, and set `priority={i < 2}` on first 2 cards.
- `src/app/[locale]/page.tsx`: replace raw `<img>` for `collab-ips.png` (1.8 MB) with `next/image` (`width={2858} height={1060} sizes="100vw"`).
