# Proposal: SERP Presentation, Merchant Listing Data, Index Hygiene & Storefront TTFB

## Why

Live production audits of `https://isoffy.com` and Shopify Storefront API (2026-12-19) show that while baseline SEO compliance (self-canonicals, favicon, `www` 301, GSC verification, basic JSON-LD) is in place, four high-impact conversion bottlenecks still limit organic traffic and click-through conversion:

1. **SERP CTR & category discovery**: 33 of 35 Shopify products lack custom `seo.title` / `seo.description`. Ordinary doll PDPs display bare character titles (e.g. `MINT BREEZE | is.offy`) with no category keyword, and 17 in-stock PDPs lead both `<meta name="description">` and `Product` JSON-LD `description` with `* Estimated delivery within 10–15 calendar days of placing your order.` instead of product story copy.
2. **Incomplete Merchant Listing structured data**: `Product` JSON-LD marks `Pre-order` (`restocking`) products as `InStock` instead of `PreOrder`, omits verified shipping (`$15 USD` worldwide flat rate) and truthful return policy links, omits `CollectionPage`/`ItemList` on catalog/series pages, and omits `BreadcrumbList` on gift detail pages. Meanwhile 207/207 Shopify product images have no `altText` and PDP size/material/shipping facts exist only inside images.
3. **Index hygiene & crawl signals**: Draft creator gift handle `untitled-nov-22-at-12-31-am` appears in `sitemap.xml`, `/en/*` returns temporary `307` instead of permanent `308`, `/r/` and `/discount/` are not disallowed in `robots.txt`, `sitemap.xml` omits `<image:image>` and only inspects the US market (risking future UK/HK/SG exclusives), and `/bag-charm` renders `FASHIONABLEBAG` without a space and offers no link to purchasable bag charms.
4. **TTFB & LCP latency**: Production TTFB measures 1.16s–5.72s (14s–26s under 6 concurrent crawlers) because every homepage request fires 31 uncached country probes in `regional.ts`, every route queries uncached market countries/collections in the root layout, `fetchShopifyProductsOutsideCollections` uses an expensive `collections(first: 250)` nested query, `ProductGrid` hides above-the-fold cards behind `<Reveal opacity: 0>`, and `collab-ips.png` loads as a raw 1.8 MB `<img>`.

## What Changes

- **SERP metadata & snippet cleanup**: Automatically append `Plush Bag Charm` to fallback English `<title>` for ordinary doll-series products (never merch/totes/stickers/gifts, never overriding explicit Shopify `seo.title`); strip standalone delivery and attachment boilerplate notes from fallback meta descriptions and `Product` JSON-LD descriptions when story copy exists.
- **Structured data & image search**: Emit `PreOrder` (+ `availabilityStarts`) for restocking products, verified `OfferShippingDetails` and truthful `MerchantReturnPolicy` (`MerchantReturnNotPermitted` + `/policies/returns`) for paid products, enriched `Organization` entity facts, `CollectionPage` + `ItemList` JSON-LD on `/products` and `/collections/[series]`, and `BreadcrumbList` on gift detail routes. Fetch Shopify `altText` with descriptive category-aware fallback alts and add a crawlable native `<details>` specs/shipping summary on ordinary doll PDPs.
- **Index hygiene & routing**: Permanently redirect `/en` and `/en/*` via `308`; disallow `/r/`, `/discount/`, `/__shopify/` in `robots.txt`; upgrade `sitemap.xml` to aggregate target markets (`US/GB/SG/HK`), emit `<image:image>` + real `updatedAt` `<lastmod>`, and exclude `untitled-*` drafts (also marked `noindex, follow` on PDP); fix `/bag-charm` heading spacing and add a link to `/products`; sharpen the homepage `sr-only` H1.
- **TTFB & LCP optimization (live Shopify authoritative, fail-closed)**: Add short-TTL in-flight coalescing (strictly expiring, never serving stale fallback on error) for the cross-country regional visibility handle index, `getMarketCountries()`, and `fetchShopifyCollections()`; trim over-wide nested `collections(first: 250)` complexity; remove `<Reveal>` wrapper from the first 4 cards in `ProductGrid` with `priority` on the first 2; convert `collab-ips.png` to `next/image`.

## Capabilities

- `search-visibility`: Modified product metadata, structured data, image alt, sitemap, crawler directives, and performance/LCP behavior.

## Impact

- Pure storefront/SEO code change — zero Shopify Admin writes, zero database migrations, zero checkout/pricing behavior changes.
- Preserves fail-closed Shopify outage handling (`noindex` + branded retry; never falls back to stale prices or local snapshots).
