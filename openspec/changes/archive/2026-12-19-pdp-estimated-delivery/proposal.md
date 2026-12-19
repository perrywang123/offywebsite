## Why

In-stock product descriptions currently carry a standalone Shopify delivery note (e.g. `* Estimated delivery within 10–15 calendar days of placing your order.`) mixed into the story copy. Shoppers cannot spot arrival timing quickly before adding to bag, and the gift section also repeats a default footnote (`All eligible gifts are automatically included.`) that adds visual clutter.

## What Changes

- Read optional `custom.estimated_delivery` (`single_line_text_field`) from Shopify Storefront on product detail queries, falling back to extracting an unambiguous standalone delivery note from the Shopify product description and removing that duplicate paragraph from the description body.
- Present the approved **Plan A1** in-stock delivery notice in the product detail decision zone (below the title and price on mobile, directly above `Add to Bag` / `Buy Now` on desktop) using a soft sage-green `In stock` badge paired with the delivery window, matching the visual family of the existing `Pre-order` and `Sold out` notices.
- Suppress the in-stock delivery notice for `Pre-order`, `Sold out` / `on hold`, `Coming Soon`, unavailable, quote-only, and order-gift pages so status messaging never conflicts.
- Remove the default `"All eligible gifts are automatically included."` fallback footnote from `Gifts with purchase` on the product detail page while still rendering explicit custom campaign terms when configured in Shopify Metaobjects.

## Capabilities

- Added `commerce` product detail estimated delivery presentation and Shopify extraction/deduplication.
- Modified `commerce` verified product gift offers default disclosure behavior.

## Impact

- Storefront product detail queries, pure description parsing, PDP decision-zone UI, gift offer presentation, i18n dictionaries, and `DESIGN.md`.
- No Shopify writes, no checkout/pricing/inventory rule changes, and no database migrations.
