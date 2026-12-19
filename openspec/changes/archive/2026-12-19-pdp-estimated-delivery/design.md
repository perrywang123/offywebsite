## Design Decisions

1. **Shopify-authoritative sourcing**:
   - Query optional `custom.estimated_delivery` (`single_line_text_field`) inside `fetchProductData` (`src/server/shopify/products.ts`) using `.nullish().catch(undefined)` so missing or unsupported metafields never degrade catalog reads.
   - Pure helper `extractEstimatedDelivery(blocks, metafieldValue)` (`src/lib/catalog/product-delivery.ts`):
     - Normalizes explicit metafield values (extracting the window if a full delivery sentence was pasted, or keeping a concise window like `10–15 calendar days`).
     - Scans description blocks for unambiguous standalone delivery notes (`* Estimated delivery within 10–15 calendar days of placing your order.`, optional bullet/space, `within`, `of`/`after`, hyphen/en-dash/em-dash, `calendar`/`business`/`working` days).
     - Removes matched standalone delivery paragraphs from the description body when unambiguously represented (or superseded by the metafield), while preserving all mixed or conflicting paragraphs intact.

2. **Plan A1 visual presentation**:
   - Single rendered `ProductDeliveryNotice` placed in the PDP decision zone right beneath the product title/price (above `Gifts with purchase` on mobile; directly above `Add to Bag` / `Buy Now` on desktop), without duplicating into `StickyBuyBar`.
   - Uses a soft sage-green tonal badge (`bg-[#e6f1e3] text-[#2c5e2b]` with `#4c8a4a` dot) matching the pill geometry of `Pre-order` (`#f1e7db`) and `Sold out` (`bg-cream-deep`), paired with generous spacing (`gap-x-2.5 gap-y-1.5`) and calm typography (`Est. delivery` on `<768px`, `Estimated delivery` on `>=768px`, `tabular-nums` window).
   - Strictly gated to ordinary purchasable in-stock products (`isAvailable && shopifyVariantId && !isUpcoming && !purchaseStatus && !isQuoteOnly`). Gift routes (`offy-illustrated-tote-bag`, `swan-princess`) early-return `OrderGiftDetail` and never render it.

3. **Gift footnote cleanup**:
   - `ProductGiftOffers` renders the terms paragraph only when Shopify's `gift_campaign` Metaobject provides explicit `terms`; the hardcoded English/Chinese fallback `"All eligible gifts are automatically included."` is removed.
